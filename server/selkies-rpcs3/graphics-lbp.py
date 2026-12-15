#!/usr/bin/env python3
"""Per-game LittleBigPlanet graphics profile. The shared default stays put.

Resolution scale 150 and 16x anisotropic filtering apply only to BCES00141.
Delete that custom file, with RPCS3 stopped, to return the game to the
container default. Refuses to run while the emulator is open, and refuses to
replace a custom file it did not write.
"""
from pathlib import Path
import subprocess
import sys

SERIAL = "BCES00141"
MARKER = "retroverse-lbp-enhanced-2026-12-13"
REMOTE = f"/home/ubuntu/.config/rpcs3/config/custom_configs/config_{SERIAL}.yml"


def enhance(text):
    """Copy a full RPCS3 config and raise only this title's picture settings."""
    if MARKER in text:
        return text
    scale = anisotropic = False
    out = [f"# {MARKER}\n"]
    for line in text.splitlines(keepends=True):
        bare = line.strip()
        if bare.startswith("Resolution Scale:"):
            if bare != "Resolution Scale: 100":
                raise ValueError(f"unexpected resolution scale: {bare}")
            out.append("  Resolution Scale: 150\n")
            scale = True
        elif bare.startswith("Anisotropic Filter Override:"):
            if bare != "Anisotropic Filter Override: 0":
                raise ValueError(f"unexpected anisotropic override: {bare}")
            out.append("  Anisotropic Filter Override: 16\n")
            anisotropic = True
        else:
            out.append(line if line.endswith("\n") else line + "\n")
    if not scale or not anisotropic:
        raise ValueError("config is missing the video settings this profile changes")
    return "".join(out)


def main():
    container = "selkies-rpcs3"
    probe = subprocess.run(
        ["docker", "exec", container, "pgrep", "-f", "/opt/AppDir/AppRun.wrapped"],
        capture_output=True)
    if probe.returncode != 1:
        raise SystemExit("RPCS3 must be stopped before changing its graphics profile.")
    restore = "--restore" in sys.argv
    script = r'''
from pathlib import Path
import sys
remote, marker, restore = sys.argv[1:]
dest = Path(remote)
if restore == "yes":
    if not dest.exists():
        print("No LittleBigPlanet custom profile to remove.")
    elif marker not in dest.read_text(errors="replace"):
        raise SystemExit("Custom profile was not written by this installer; left it in place.")
    else:
        dest.unlink()
        print("Removed the LittleBigPlanet profile. The shared default applies again.")
    raise SystemExit
if dest.exists():
    text = dest.read_text(errors="replace")
    if marker not in text:
        raise SystemExit("A different custom profile already exists; left it in place.")
    print("LittleBigPlanet profile already installed.")
    raise SystemExit
source = Path("/home/ubuntu/.config/rpcs3/config.yml").read_text()
sys.stdout.write(source)
'''
    read = subprocess.run(
        ["docker", "exec", "-u", "ubuntu", container, "python3", "-c", script, REMOTE, MARKER, "yes" if restore else "no"],
        capture_output=True, text=True)
    if restore or "already" in read.stdout or "Removed" in read.stdout or "No LittleBigPlanet" in read.stdout:
        if read.returncode:
            raise SystemExit(read.stderr.strip() or read.stdout.strip())
        print(read.stdout.strip())
        return
    if read.returncode:
        raise SystemExit(read.stderr.strip() or "could not read the RPCS3 config")
    profile = enhance(read.stdout)
    write = r'''
from pathlib import Path
import sys
dest = Path(sys.argv[1])
dest.parent.mkdir(parents=True, exist_ok=True)
dest.write_text(sys.stdin.read())
print(dest)
'''
    subprocess.run(
        ["docker", "exec", "-i", "-u", "ubuntu", container, "python3", "-c", write, REMOTE],
        input=profile, text=True, check=True)
    print("Installed the LittleBigPlanet profile: Vulkan scale 150, anisotropic 16.")


if __name__ == "__main__":
    main()
