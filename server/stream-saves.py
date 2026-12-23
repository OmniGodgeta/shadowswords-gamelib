#!/usr/bin/env python3
"""Snapshots of streamed consoles' native saves (RV-05).

    python3 -I stream-saves.py backup <sys|all>   # snapshot (skipped if unchanged)
    python3 -I stream-saves.py list [sys]          # JSON: snapshots per system
    python3 -I stream-saves.py restore <sys> <id> [--yes]
    python3 -I stream-saves.py profile <sys> <account> [--owner <id>]   # RV-20, before a launch

Snapshots live in ~/.local/share/ssw-arcade/stream-saves/<sys>/<id>/ as
saves.tar.gz + manifest.json (path, size, sha256 per file). Container saves are
read with `docker cp`, which also works while a container is stopped. Key
material (3DS sysdata, Wii U keys, BIOS/firmware) is never copied.

Restore puts the snapshot's files back (files that are not in the snapshot are
left alone). It refuses while the console's container is running, or, for
PCSX2 / Switch, while that emulator runs on the desktop. The current saves are
snapshotted first, so a restore can be undone. See SAVE-STORAGE.md.
"""
import fnmatch, hashlib, json, os, shutil, subprocess, sys, tarfile, tempfile, time
from pathlib import Path

HOME = Path.home()
# Inside arcade-server's ReadWritePaths (its unit has ProtectHome=read-only).
ROOT = HOME / ".local/share/ssw-arcade/stream-saves"
U = "/home/ubuntu"

# sys -> container (None = host paths), [(source path, name in snapshot)],
# include globs (relative to each source; None = everything), exclude globs, copies kept
SYSTEMS = {
    # proc: a pattern for the emulator's command line in the container. `--online` restores
    # into a running container while that process is absent (the site's
    # Restore button; a console needs a passed save/quit/load check first).
    "gc": dict(container="selkies-dolphin", proc="/bin/dolphin-emu", paths=[(f"{U}/.local/share/dolphin-emu/GC", "GC"),
                                                   (f"{U}/.local/share/dolphin-emu/Wii/title", "Wii-title")]),
    "wiiu": dict(container="selkies-cemu", proc="/opt/cemu-extracted/AppRun", paths=[(f"{U}/.local/share/Cemu/mlc01/usr/save", "save")]),
    # The container runs Azahar now (saves + extdata on its virtual SD card);
    # the Panda3DS (Alber) folder is kept for its older saves.
    "n3ds": dict(container="selkies-panda3ds", proc="/opt/azahar-extracted/AppRun", paths=[(f"{U}/.local/share/azahar-emu/sdmc", "azahar-sdmc"),
                                                     (f"{U}/.local/share/Alber", "Alber")],
                 exclude=["Alber/sysdata", "Alber/sysdata/*"]),
    "dreamcast": dict(container="selkies-flycast", proc="/usr/bin/flycast", paths=[(f"{U}/.local/share/flycast", "flycast")],
                      include=["flycast/*vmu_save*.bin", "flycast/*.eeprom", "flycast/*.nvmem", "flycast/dc_nvmem.bin"]),
    "xbox360": dict(container="selkies-xenia", proc="/opt/xenia-extracted/AppRun", paths=[(f"{U}/.local/share/Xenia", "Xenia")],
                    include=["Xenia/content/*", "Xenia/cache1/savegame*.bin"]),
    "ps3": dict(container="selkies-rpcs3", proc="/opt/AppDir/AppRun.wrapped", paths=[(f"{U}/.config/rpcs3/dev_hdd0/home/00000001/savedata", "savedata")]),
    "xbox": dict(container="selkies-xemu", proc="/opt/xemu-extracted/AppRun", paths=[(f"{U}/xbox-bios/xbox_hdd.qcow2", "xbox_hdd.qcow2")], keep=3),
    "ps2": dict(container=None, proc="/opt/pcsx2-extracted/AppRun", paths=[(str(HOME / ".config/PCSX2/memcards"), "memcards")], desktop="pcsx2", guard="selkies-ps2"),
    # Lichii runs as root in its container: files it made stay root-owned until
    # the next launch chowns them, so restore chowns first (chown=).
    "switch": dict(container=None, proc="/opt/lichii/AppRun", chown=f"{U}/.local/share/lichii/nand/user/save", paths=[(str(HOME / ".local/share/lichii/nand/user/save"), "save")], desktop="lichii", guard="selkies-citron"),
    "bigscreen": dict(container=None, hostproc="retroverse-bigscreen-session", paths=[(str(HOME / ".local/share/ssw-arcade/bigscreen/home/.local/share/retroarch/saves"), "saves")], profile_paths=[(str(HOME / ".local/share/ssw-arcade/bigscreen/home/.local/share/retroarch/states"), "states")], guard="selkies-esde"),
}
# RV-20: consoles where each account has its own saves. Only these files are
# swapped (relative to the snapshot layout); everything else stays shared.
# GameCube: one .gci per game in each region's GCI folder. Wii saves sit next
# to system titles, so they stay shared for now.
PROFILE_FILES = {
    "gc": ["GC/*/Card */*.gci"],
    # Flycast keeps one VMU per game (<id>_vmu_save_A1.bin). dc_nvmem.bin
    # (clock, language) and NAOMI/Atomiswave eeprom/nvmem stay shared.
    "dreamcast": ["flycast/*vmu_save*.bin"],
    # Whole 8 MB memory cards, shared with the desktop's PCSX2: the server
    # switches back to the owner's cards after every streamed session.
    "ps2": ["memcards/Mcd001.ps2", "memcards/Mcd002.ps2"],
    # Cemu: game titles only (00050000); system titles and act/ stay shared.
    "wiiu": ["save/00050000/*"],
    # Azahar game saves + extra data; Panda3DS (Alber) per-game SaveData.
    "n3ds": ["azahar-sdmc/Nintendo 3DS/*/*/title/*", "azahar-sdmc/Nintendo 3DS/*/*/extdata/*",
             "Alber/*/SaveData/*", "Alber/*/FormatInfo/*"],
    # RPCS3 user 00000001: every folder in savedata is one game's save.
    "ps3": ["savedata/*"],
    # Xenia: each game's folder under the signed-in profile. The profile
    # itself (FFFE07D1: gamertag, achievements) and 0000000000000000
    # (installed updates/DLC) stay shared.
    "xbox360": ["Xenia/content/*/*"],
    # Switch user saves (all Switch user ids). System saves stay shared.
    "switch": ["save/0000000000000000/*"],
    # Big Screen RetroArch saves. PPSSPP's system folders stay shared.
    # + RV-21 resume states (states/<core>/<game>.state.auto); swapped per
    # account but kept out of the save backups (profile_paths): large, and
    # they change every session.
    "bigscreen": ["saves/*", "states/*"],
}
PROFILE_SKIP = {
    "n3ds": ["Alber/SharedFiles/*"],
    "xbox360": ["Xenia/content/0000000000000000/*", "Xenia/content/*/FFFE07D1/*"],
    "bigscreen": ["saves/*/PSP/NAND/*", "saves/*/PSP/SYSTEM/*", "saves/*/PSP/FLASH0/*"],
}
# Files a console needs to exist: an account without one gets it blank
# (0xFF = an unformatted card; games offer to format it). Host paths only.
PROFILE_BLANK = {
    "ps2": {"memcards/Mcd001.ps2": 8650752, "memcards/Mcd002.ps2": 8650752},
}
# Big Screen shares selkies-esde with PC games; PC games keep their own saves.
CONTAINER_OF = {c.get("container") or c.get("guard"): s for s, c in SYSTEMS.items() if c.get("container") or c.get("guard")}


def sh(*cmd, **kw):
    return subprocess.run(cmd, capture_output=True, **kw)


def container_running(name):
    r = sh("docker", "inspect", "-f", "{{.State.Running}}", name, text=True)
    return r.returncode == 0 and r.stdout.strip() == "true"


def desktop_running(name):
    """The desktop emulator is open: a host process whose program (argv[0],
    which for an AppImage includes its mount dir) has the name. Not shells
    or helper loops that only mention it in their arguments, and not the
    streaming containers' own processes (their cgroup is docker's)."""
    name = name.lower()
    for d in Path("/proc").iterdir():
        if not d.name.isdigit() or int(d.name) == os.getpid():
            continue
        try:
            argv0 = (d / "cmdline").read_bytes().split(b"\0")[0].decode(errors="replace").lower()
            if name not in argv0:
                continue
            cg = (d / "cgroup").read_text()
        except OSError:
            continue
        if "docker" in cg or "containerd" in cg or "libpod" in cg:
            continue
        return True
    return False


def stage(sysid, cfg, dest):
    """Copy the save paths into dest/<name>; drop what the filters exclude."""
    for src, name in cfg["paths"]:
        target = dest / name
        if cfg["container"]:
            tmp = dest / ".cp"
            tmp.mkdir(exist_ok=True)
            r = sh("docker", "cp", f"{cfg['container']}:{src}", str(tmp))
            if r.returncode != 0:
                continue  # path not there yet (no save made)
            got = tmp / Path(src).name
            got.rename(target)
            shutil.rmtree(tmp, ignore_errors=True)
        elif Path(src).exists():
            (shutil.copytree if Path(src).is_dir() else shutil.copy2)(src, target)
    inc, exc = cfg.get("include"), cfg.get("exclude", [])
    files = []
    for p in sorted(dest.rglob("*")):
        if p.is_dir() or p.is_symlink():
            if p.is_symlink():
                p.unlink()
            continue
        rel = p.relative_to(dest).as_posix()
        if (inc and not any(fnmatch.fnmatch(rel, g) for g in inc)) or any(fnmatch.fnmatch(rel, g) for g in exc):
            p.unlink()
            continue
        h = hashlib.sha256()
        with open(p, "rb") as f:
            for chunk in iter(lambda: f.read(1 << 20), b""):
                h.update(chunk)
        files.append({"path": rel, "size": p.stat().st_size, "sha256": h.hexdigest()})
    return files


def snapshots(sysid):
    d = ROOT / sysid
    out = []
    for s in sorted(d.iterdir(), reverse=True) if d.is_dir() else []:
        try:
            m = json.loads((s / "manifest.json").read_text())
        except (OSError, ValueError):
            continue  # incomplete snapshot
        out.append({"id": s.name, "at": m["at"], "files": len(m["files"]), "bytes": sum(f["size"] for f in m["files"]),
                    "reason": m.get("reason", "")})
    return out


def backup(sysid, reason="manual"):
    cfg = SYSTEMS[sysid]
    ROOT.joinpath(sysid).mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=ROOT / sysid, prefix=".tmp-") as t:
        t = Path(t)
        staged = t / "data"
        staged.mkdir()
        files = stage(sysid, cfg, staged)
        if not files:
            return {"sys": sysid, "status": "empty"}
        digest = hashlib.sha256(json.dumps([(f["path"], f["sha256"]) for f in files]).encode()).hexdigest()
        prev = snapshots(sysid)
        if prev:
            pm = json.loads((ROOT / sysid / prev[0]["id"] / "manifest.json").read_text())
            if pm.get("digest") == digest:
                return {"sys": sysid, "status": "unchanged", "id": prev[0]["id"]}
        sid = time.strftime("%Y%m%d-%H%M%S")
        out = t / sid
        out.mkdir()
        with tarfile.open(out / "saves.tar.gz", "w:gz", compresslevel=6) as tar:
            for f in files:
                tar.add(staged / f["path"], arcname=f["path"])
        manifest = {"sys": sysid, "at": int(time.time() * 1000), "digest": digest, "reason": reason,
                    "container": cfg["container"], "paths": [p for p, _ in cfg["paths"]], "files": files}
        (out / "manifest.json").write_text(json.dumps(manifest, indent=1))
        final = ROOT / sysid / sid
        if final.exists():
            return {"sys": sysid, "status": "unchanged", "id": sid}
        out.rename(final)  # publish only a complete snapshot
    for old in snapshots(sysid)[cfg.get("keep", 10):]:
        shutil.rmtree(ROOT / sysid / old["id"], ignore_errors=True)
    return {"sys": sysid, "status": "saved", "id": sid, "files": len(files)}


def host_running(pattern):
    return sh("pgrep", "-f", pattern).returncode != 1


def emulator_running(container, proc):
    r = sh("docker", "exec", container, "pgrep", "-f", proc, text=True)
    return r.returncode != 1  # 0 = running; anything but "no match" counts as unsafe


def restore(sysid, sid, yes=False, online=False):
    cfg = SYSTEMS[sysid]
    if not (len(sid) == 15 and sid[8] == "-" and (sid[:8] + sid[9:]).isdigit()):
        return {"sys": sysid, "status": "refused", "error": "unknown backup"}
    snap = ROOT / sysid / sid
    if not (snap / "manifest.json").is_file():
        return {"sys": sysid, "status": "refused", "error": "unknown backup"}
    manifest = json.loads((snap / "manifest.json").read_text())
    if online:
        # Host-path consoles (Switch) run their emulator in the guard container.
        # Big Screen runs on the host (bwrap session), so it has hostproc.
        where = cfg["container"] or cfg.get("guard")
        if cfg.get("hostproc"):
            if host_running(cfg["hostproc"]):
                return {"sys": sysid, "status": "refused", "error": "the Big Screen session is still running; exit it first"}
        elif not (where and cfg.get("proc")):
            return {"sys": sysid, "status": "refused", "error": "online restore is not enabled for this console"}
        elif emulator_running(where, cfg["proc"]):
            return {"sys": sysid, "status": "refused", "error": "the game is still running; exit it first"}
    elif cfg["container"] and container_running(cfg["container"]):
        return {"sys": sysid, "status": "refused", "error": f"{cfg['container']} is running; stop it first"}
    if cfg.get("guard") and not online and container_running(cfg["guard"]):
        return {"sys": sysid, "status": "refused", "error": f"{cfg['guard']} is running; stop it first"}
    if cfg.get("desktop") and desktop_running(cfg["desktop"]):
        return {"sys": sysid, "status": "refused", "error": f"{cfg['desktop']} is running on the desktop"}
    if not yes:
        return {"sys": sysid, "status": "dry-run", "files": [f["path"] for f in manifest["files"]]}
    if cfg.get("chown") and cfg.get("guard") and container_running(cfg["guard"]):
        sh("docker", "exec", cfg["guard"], "chown", "-R", "1000:1000", cfg["chown"])
    safety = backup(sysid, reason=f"before restoring {sid}")
    with tempfile.TemporaryDirectory(prefix="ssw-restore-") as t:
        t = Path(t)
        with tarfile.open(snap / "saves.tar.gz") as tar:
            tar.extractall(t, filter="data")
        for f in manifest["files"]:  # verify before touching anything
            h = hashlib.sha256((t / f["path"]).read_bytes()).hexdigest()
            if h != f["sha256"]:
                return {"sys": sysid, "status": "failed", "error": f"checksum mismatch: {f['path']}"}
        names = {name: src for src, name in cfg["paths"]}
        for name, src in names.items():
            staged = t / name
            if not staged.exists():
                continue
            if cfg["container"]:
                # `docker cp dir/. c:dest` merges into dest; a single file copies onto it.
                arg = f"{staged}/." if staged.is_dir() else str(staged)
                r = sh("docker", "cp", arg, f"{cfg['container']}:{src}", text=True)
                if r.returncode != 0:
                    return {"sys": sysid, "status": "failed", "error": r.stderr.strip()[:200], "safety": safety}
            elif staged.is_dir():
                shutil.copytree(staged, src, dirs_exist_ok=True)
            else:
                shutil.copy2(staged, src)
    return {"sys": sysid, "status": "restored", "id": sid, "safety": safety}


def _profile_files(sysid, files):
    skip = PROFILE_SKIP.get(sysid, [])
    return [f for f in files if any(fnmatch.fnmatch(f["path"], g) for g in PROFILE_FILES[sysid])
            and not any(fnmatch.fnmatch(f["path"], g) for g in skip)]


def _empty_dirs(cfg, rels):
    """Folders the cleared files leave behind, deepest first, never a root
    path itself: an empty save folder can read as a broken save (RPCS3, Xenia)."""
    out = set()
    for rel in rels:
        parts = rel.split("/")[:-1]
        while len(parts) > 1:
            out.add(_live_path(cfg, "/".join(parts)))
            parts.pop()
    return sorted(out, key=lambda d: -d.count("/"))


def _live_path(cfg, rel):
    name, _, rest = rel.partition("/")
    src = {n: p for p, n in cfg["paths"]}[name]
    return f"{src}/{rest}" if rest else src


def profile_switch(sysid, account, owner=None):
    """RV-20: make the live saves `account`'s before a game starts.

    profile.json says whose saves are live (missing: the owner's, since the
    owner was the only player before profiles). The live set is filed under
    users/<that account>/, the live files are cleared, then `account`'s own
    set is copied in (none yet: a blank card, never someone else's save).
    The emulator must not be running. Nothing is marked switched unless all
    of it worked; the previous set is already filed by then.
    """
    import re
    cfg = SYSTEMS[sysid]
    cfg = dict(cfg, paths=cfg["paths"] + cfg.get("profile_paths", []))
    if sysid not in PROFILE_FILES:
        return {"sys": sysid, "status": "refused", "error": "per-account saves are not enabled for this console"}
    if not re.fullmatch(r"[A-Za-z0-9_-]{1,64}", account or "") or (owner and not re.fullmatch(r"[A-Za-z0-9_-]{1,64}", owner)):
        return {"sys": sysid, "status": "refused", "error": "bad account id"}
    where = cfg["container"] or cfg.get("guard")
    if not (where and container_running(where)):
        return {"sys": sysid, "status": "refused", "error": "the console container is not running"}
    if cfg.get("proc") and emulator_running(where, cfg["proc"]):
        return {"sys": sysid, "status": "refused", "error": "the game is still running"}
    if cfg.get("desktop") and desktop_running(cfg["desktop"]):
        return {"sys": sysid, "status": "refused", "error": f"{cfg['desktop']} is running on the desktop"}
    base = ROOT / sysid
    base.mkdir(parents=True, exist_ok=True)
    state_f = base / "profile.json"
    try:
        live = json.loads(state_f.read_text()).get("live")
    except (OSError, ValueError):
        live = None
    live = live or owner or "owner"
    if live == account:
        return {"sys": sysid, "status": "same", "account": account}
    users = base / "users"
    users.mkdir(exist_ok=True)
    safety = backup(sysid, reason=f"before switching saves: {live} -> {account}")
    with tempfile.TemporaryDirectory(dir=base, prefix=".tmp-profile-") as t:
        t = Path(t)
        data = t / "data"
        data.mkdir()
        mine = _profile_files(sysid, stage(sysid, cfg, data))
        # 1. file the live set under its owner (replace that owner's last set)
        new = t / "set"
        new.mkdir()
        with tarfile.open(new / "saves.tar.gz", "w:gz") as tar:
            for f in mine:
                tar.add(data / f["path"], arcname=f["path"])
        (new / "manifest.json").write_text(json.dumps({"sys": sysid, "account": live, "at": int(time.time() * 1000), "files": mine}, indent=1))
        dest, old = users / live, t / "old"
        if dest.exists():
            dest.rename(old)
        new.rename(dest)
        # 2. clear the live files
        paths = [_live_path(cfg, f["path"]) for f in mine]
        if paths:
            if cfg["container"]:
                r = sh("docker", "exec", cfg["container"], "rm", "-f", "--", *paths, text=True)
                if r.returncode != 0:
                    return {"sys": sysid, "status": "failed", "error": "could not clear the live saves: " + r.stderr.strip()[:160], "safety": safety}
            else:
                for p in paths:
                    Path(p).unlink(missing_ok=True)
            dirs = _empty_dirs(cfg, [f["path"] for f in mine])
            if cfg["container"] and dirs:
                sh("docker", "exec", cfg["container"], "rmdir", "--ignore-fail-on-non-empty", "--", *dirs, text=True)
            elif dirs:
                for d in dirs:
                    try:
                        os.rmdir(d)
                    except OSError:
                        pass
        # 3. load the account's own set
        loaded = 0
        theirs = users / account
        if (theirs / "manifest.json").is_file():
            m = json.loads((theirs / "manifest.json").read_text())
            got = t / "load"
            got.mkdir()
            with tarfile.open(theirs / "saves.tar.gz") as tar:
                tar.extractall(got, filter="data")
            for f in m["files"]:
                if hashlib.sha256((got / f["path"]).read_bytes()).hexdigest() != f["sha256"]:
                    return {"sys": sysid, "status": "failed", "error": f"checksum mismatch: {f['path']}", "safety": safety}
            for f in m["files"]:
                target = _live_path(cfg, f["path"])
                if cfg["container"]:
                    sh("docker", "exec", cfg["container"], "mkdir", "-p", "--", str(Path(target).parent))
                    r = sh("docker", "cp", str(got / f["path"]), f"{cfg['container']}:{target}", text=True)
                    if r.returncode != 0:
                        return {"sys": sysid, "status": "failed", "error": r.stderr.strip()[:200], "safety": safety}
                else:
                    Path(target).parent.mkdir(parents=True, exist_ok=True)
                    shutil.copy2(got / f["path"], target)
                loaded += 1
            if cfg["container"]:
                sh("docker", "exec", cfg["container"], "chown", "-R", "1000:1000", "--", *sorted({str(Path(_live_path(cfg, f["path"])).parent) for f in m["files"]}))
        for rel, size in PROFILE_BLANK.get(sysid, {}).items():
            target = Path(_live_path(cfg, rel))
            if not cfg["container"] and not target.exists():
                target.parent.mkdir(parents=True, exist_ok=True)
                with open(target, "wb") as f:
                    f.write(b"\xff" * size)
    state_f.write_text(json.dumps({"live": account, "since": int(time.time() * 1000), "from": live}))
    return {"sys": sysid, "status": "switched", "from": live, "to": account, "filed": len(mine), "loaded": loaded, "safety": safety}


def main(argv):
    if len(argv) > 3 and argv[1] == "profile" and argv[2] in SYSTEMS:
        owner = argv[argv.index("--owner") + 1] if "--owner" in argv[:-1] else None
        print(json.dumps(profile_switch(argv[2], argv[3], owner)))
        return 0
    if len(argv) < 2 or argv[1] not in ("backup", "list", "restore"):
        print(__doc__)
        return 2
    cmd = argv[1]
    if cmd == "list":
        ids = [CONTAINER_OF.get(argv[2], argv[2])] if len(argv) > 2 else list(SYSTEMS)
        print(json.dumps({s: snapshots(s) for s in ids if s in SYSTEMS}))
        return 0
    if cmd == "backup":
        target = argv[2] if len(argv) > 2 else "all"
        target = CONTAINER_OF.get(target, target)
        ids = list(SYSTEMS) if target == "all" else [target]
        reason = argv[3] if len(argv) > 3 else "manual"
        print(json.dumps([backup(s, reason) for s in ids if s in SYSTEMS]))
        return 0
    if len(argv) < 4 or argv[2] not in SYSTEMS:
        print(__doc__)
        return 2
    print(json.dumps(restore(argv[2], argv[3], "--yes" in argv, "--online" in argv)))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
