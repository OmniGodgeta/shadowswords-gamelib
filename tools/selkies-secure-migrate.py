#!/usr/bin/env python3
"""Move a stream container to Selkies secure mode (master token) or back.

    python3 tools/selkies-secure-migrate.py migrate selkies-ps2 [...]
    python3 tools/selkies-secure-migrate.py rollback selkies-ps2 [...]
    python3 tools/selkies-secure-migrate.py status
    python3 tools/selkies-secure-migrate.py bind selkies-flycast "/run/media/.../Arcade Flycast"
    python3 tools/selkies-secure-migrate.py remount selkies-citron --drop /opt/citron/user/nand --add HOST:CTR[:ro]

migrate, per container (it must be stopped):
  1. `docker commit` -> image `<name>:pre-secure` (keeps the writable layer:
     emulator settings, the installed RetroVerse overlay, caches).
  2. rename the container to `<name>-legacy` (kept, untouched).
  3. create `<name>` from that image with the SAME env, binds, ports, GPU,
     shm, user, hostname and restart policy, plus SELKIES_MASTER_TOKEN and
     SELKIES_ENABLE_BASIC_AUTH=false (the stream needs a session token; the
     password prompt would block secure links) and SELKIES_COMMAND_ENABLED=
     false (no shell commands from the stream). Ports bind to 127.0.0.1.
  4. record the token in ~/.local/share/ssw-arcade/selkies-master-tokens.json
     and the container in selkies-secure-systems.json (both 0600).
rollback removes the new container, renames `-legacy` back and drops it from
both files. Tokens and passwords are never printed. arcade-server reads the
token file once at startup: restart it after either command.
"""
import json, os, secrets, subprocess, sys, tempfile
from pathlib import Path

DATA = Path.home() / ".local/share/ssw-arcade"
MASTERS = DATA / "selkies-master-tokens.json"
SECURE = DATA / "selkies-secure-systems.json"


def sh(*args, capture=True):
    r = subprocess.run(args, capture_output=capture, text=True)
    if r.returncode:
        raise SystemExit(f"failed: {' '.join(args[:3])}… {r.stderr.strip()[:300]}")
    return r.stdout.strip() if capture else ""


def inspect(name):
    r = subprocess.run(["docker", "inspect", name], capture_output=True, text=True)
    return json.loads(r.stdout)[0] if r.returncode == 0 else None


def load(path, default):
    try:
        return json.loads(path.read_text())
    except FileNotFoundError:
        return default


def save(path, value):
    DATA.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w") as f:
        json.dump(value, f, indent=1)
    os.chmod(tmp, 0o600)
    os.replace(tmp, path)


def create_args(name, c):
    """docker create args reproducing container c (binds, ports, GPU, ...)."""
    h, cf = c["HostConfig"], c["Config"]
    args = ["docker", "create", "--name", name, "--hostname", cf["Hostname"],
            "--restart", h["RestartPolicy"]["Name"] or "no"]
    if cf.get("User"):
        args += ["--user", cf["User"]]
    if h.get("Runtime") and h["Runtime"] != "runc":
        args += ["--runtime", h["Runtime"]]
    for dr in h.get("DeviceRequests") or []:
        if ["gpu"] in (dr.get("Capabilities") or []) and dr.get("Count") == -1:
            args += ["--gpus", "all"]
        else:
            raise SystemExit(f"{name}: unexpected device request {dr}; refusing")
    if h.get("ShmSize"):
        args += ["--shm-size", str(h["ShmSize"])]
    if h.get("NetworkMode") not in (None, "", "default", "bridge"):
        args += ["--network", h["NetworkMode"]]
    for b in h.get("Binds") or []:
        args += ["-v", b]
    for cport, binds in (h.get("PortBindings") or {}).items():
        for b in binds:
            # Tailscale serve reaches every stream on 127.0.0.1; nothing
            # else should (several used to listen on all interfaces).
            args += ["-p", f"127.0.0.1:{b['HostPort']}:{cport}"]
    for k in ("Devices", "Tmpfs", "ExtraHosts", "CapAdd", "SecurityOpt", "GroupAdd", "Ulimits", "Sysctls"):
        if h.get(k):
            raise SystemExit(f"{name}: has {k}, not handled; refusing")
    if h.get("Privileged"):
        raise SystemExit(f"{name}: privileged, not handled; refusing")
    return args


def migrate(name):
    c = inspect(name)
    if not c:
        raise SystemExit(f"{name}: no such container")
    if c["State"]["Running"]:
        raise SystemExit(f"{name}: running; stop it first (RetroVerse off)")
    if inspect(name + "-legacy"):
        raise SystemExit(f"{name}: {name}-legacy already exists (already migrated?)")
    env = [e for e in c["Config"]["Env"]
           if not e.startswith(("SELKIES_MASTER_TOKEN=", "SELKIES_ENABLE_BASIC_AUTH=", "SELKIES_COMMAND_ENABLED="))]
    if not any(e.startswith("SELKIES_BASIC_AUTH_PASSWORD=") for e in env):
        raise SystemExit(f"{name}: no basic-auth password; refusing")
    h, cf = c["HostConfig"], c["Config"]
    image = f"{name}:pre-secure"
    print(f"{name}: snapshot -> {image}")
    sh("docker", "commit", "--pause=false", name, image)
    token = secrets.token_urlsafe(36)
    args = create_args(name, c)
    with tempfile.NamedTemporaryFile("w", delete=False, dir=DATA, prefix=".env-") as f:
        os.chmod(f.name, 0o600)
        # Secure mode gates the stream itself with server-issued session
        # tokens. Selkies' basic-auth prompt would sit in front of the page
        # (secure links carry no password), so it is turned off.
        f.write("\n".join(env + [f"SELKIES_MASTER_TOKEN={token}", "SELKIES_ENABLE_BASIC_AUTH=false",
                              # RetroVerse never uses Selkies' shell-command channel;
                              # a friend holding a turn must not get one.
                              "SELKIES_COMMAND_ENABLED=false"]) + "\n")
        envfile = f.name
    print(f"{name}: rename old -> {name}-legacy, create secure container")
    sh("docker", "rename", name, name + "-legacy")
    try:
        sh(*args, "--env-file", envfile, image)
    except SystemExit:
        sh("docker", "rename", name + "-legacy", name)
        raise
    finally:
        os.unlink(envfile)
    masters = load(MASTERS, {})
    masters[name] = token
    save(MASTERS, masters)
    sec = load(SECURE, [])
    if name not in sec:
        sec.append(name)
    save(SECURE, sec)
    print(f"{name}: secure (token stored in {MASTERS.name})")


def rollback(name):
    if not inspect(name + "-legacy"):
        raise SystemExit(f"{name}: no {name}-legacy to restore")
    cur = inspect(name)
    if cur and cur["State"]["Running"]:
        raise SystemExit(f"{name}: running; stop it first")
    if cur:
        sh("docker", "rm", name)
    sh("docker", "rename", name + "-legacy", name)
    masters = load(MASTERS, {})
    masters.pop(name, None)
    save(MASTERS, masters)
    save(SECURE, [x for x in load(SECURE, []) if x != name])
    print(f"{name}: restored legacy container (snapshot image {name}:pre-secure kept)")


def bind(name, host):
    """Recreate a secure container with one more read-only folder, mounted
    at the same path inside (so symlinks into it resolve)."""
    host = os.path.realpath(host)
    remount(name, add=[f"{host}:{host}:ro"])


def remount(name, add=(), drop=()):
    """Recreate a secure container with binds added (`host:ctr[:ro]`) and/or
    dropped (by container path). Same token, env, ports, GPU; the writable
    layer is kept via `<name>:pre-bind`, and the old container stays as
    `<name>-prebind` until removed by hand."""
    c = inspect(name)
    if not c:
        raise SystemExit(f"{name}: no such container")
    if c["State"]["Running"]:
        raise SystemExit(f"{name}: running; stop it first (RetroVerse off)")
    if inspect(name + "-prebind"):
        raise SystemExit(f"{name}: {name}-prebind exists; remove it after checking the last change")
    binds = c["HostConfig"].get("Binds") or []
    ctr_of = lambda b: b.split(":")[1]
    for d in drop:
        if not any(ctr_of(b) == d for b in binds):
            raise SystemExit(f"{name}: nothing mounted at {d}")
    for a in add:
        host, ctr = a.split(":")[:2]
        if not os.path.isdir(host):
            raise SystemExit(f"{host}: not a folder")
        if any(ctr_of(b) == ctr for b in binds) and ctr not in drop:
            raise SystemExit(f"{name}: {ctr} is already mounted")
    keep = dict(c, HostConfig=dict(c["HostConfig"], Binds=[b for b in binds if ctr_of(b) not in drop]))
    image = f"{name}:pre-bind"
    print(f"{name}: snapshot -> {image}")
    sh("docker", "commit", "--pause=false", name, image)
    args = create_args(name, keep)
    for a in add:
        args += ["-v", a]
    with tempfile.NamedTemporaryFile("w", delete=False, dir=DATA, prefix=".env-") as f:
        os.chmod(f.name, 0o600)
        f.write("\n".join(c["Config"]["Env"]) + "\n")
        envfile = f.name
    print(f"{name}: rename old -> {name}-prebind, create with +{len(add)} -{len(drop)} mounts")
    sh("docker", "rename", name, name + "-prebind")
    try:
        sh(*args, "--env-file", envfile, image)
    except SystemExit:
        sh("docker", "rename", name + "-prebind", name)
        raise
    finally:
        os.unlink(envfile)
    print(f"{name}: done (token unchanged)")


def status():
    masters, sec = load(MASTERS, {}), load(SECURE, [])
    for line in sh("docker", "ps", "-a", "--format", "{{.Names}}\t{{.Status}}").splitlines():
        n = line.split("\t")[0]
        if n.startswith("selkies-") and not n.endswith("-legacy") and "-before" not in n and not n.endswith("-prebind") and "-test" not in n:
            print(f"{n:22} {'SECURE' if n in masters and n in sec else 'legacy'}  {line.split(chr(9))[1]}")


if __name__ == "__main__":
    cmd, names = (sys.argv[1] if len(sys.argv) > 1 else "status"), sys.argv[2:]
    if cmd == "status":
        status()
    elif cmd == "bind" and len(names) == 2:
        bind(*names)
    elif cmd == "remount" and names:
        add = [v for f, v in zip(names[1::2], names[2::2]) if f == "--add"]
        drop = [v for f, v in zip(names[1::2], names[2::2]) if f == "--drop"]
        if len(add) + len(drop) != (len(names) - 1) // 2 or len(names) % 2 == 0:
            raise SystemExit(__doc__)
        remount(names[0], add, drop)
    elif cmd in ("migrate", "rollback") and names:
        for n in names:
            (migrate if cmd == "migrate" else rollback)(n)
    else:
        raise SystemExit(__doc__)
