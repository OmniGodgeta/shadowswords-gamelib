#!/usr/bin/env python3
"""Snapshots of streamed consoles' native saves (RV-05).

    python3 -I stream-saves.py backup <sys|all>   # snapshot (skipped if unchanged)
    python3 -I stream-saves.py list [sys]          # JSON: snapshots per system
    python3 -I stream-saves.py restore <sys> <id> [--yes]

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
    "bigscreen": dict(container=None, hostproc="retroverse-bigscreen-session", paths=[(str(HOME / ".local/share/ssw-arcade/bigscreen/home/.local/share/retroarch/saves"), "saves")], guard="selkies-esde"),
}
# Big Screen shares selkies-esde with PC games; PC games keep their own saves.
CONTAINER_OF = {c.get("container") or c.get("guard"): s for s, c in SYSTEMS.items() if c.get("container") or c.get("guard")}


def sh(*cmd, **kw):
    return subprocess.run(cmd, capture_output=True, **kw)


def container_running(name):
    r = sh("docker", "inspect", "-f", "{{.State.Running}}", name, text=True)
    return r.returncode == 0 and r.stdout.strip() == "true"


def desktop_running(name):
    return sh("pgrep", "-if", name).returncode == 0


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


def main(argv):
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
