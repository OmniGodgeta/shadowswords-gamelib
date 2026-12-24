#!/usr/bin/env python3
"""PS Vita in the owner's ES-DE (and so in Big Screen), 2026-12-24.

- installs tools/rv-vita as ~/.local/bin/rv-vita;
- writes ~/Games/vita-launch/<dump folder name>.psvita, one per NoNpDrm dump
  that has an app/ folder (the file holds the dump's path; the name matches
  the folder so scraped media keeps working);
- adds a `psvita` system to ~/ES-DE/custom_systems/es_systems.xml that runs
  rv-vita (backup es_systems.xml.bak-vita-20261224).
Vita3K's firmware must already be installed (vita3k --firmware PUP).
Run with python3 -I; re-running is safe.
"""
import os, shutil, sys
from pathlib import Path

HOME = Path.home()
DUMPS = Path("/run/media/shadowswords/Programs and OS/Emulators/Playstation Vita/Games")
LAUNCH = HOME / "Games/vita-launch"
SYSTEMS = HOME / "ES-DE/custom_systems/es_systems.xml"
HERE = Path(__file__).resolve().parent

bin_dst = HOME / ".local/bin/rv-vita"
shutil.copy2(HERE / "rv-vita", bin_dst)
bin_dst.chmod(0o755)

LAUNCH.mkdir(parents=True, exist_ok=True)
wanted = set()
for d in sorted(DUMPS.iterdir()):
    if not d.is_dir() or not (d / "app").is_dir():
        continue
    if not any(p.is_dir() for p in (d / "app").iterdir()):
        continue
    f = LAUNCH / f"{d.name}.psvita"
    wanted.add(f.name)
    if not f.exists() or f.read_text().strip() != str(d):
        f.write_text(f"{d}\n")
for old in LAUNCH.glob("*.psvita"):
    if old.name not in wanted:
        old.unlink()
print(f"{len(wanted)} Vita games in {LAUNCH}")

xml = SYSTEMS.read_text()
if "<name>psvita</name>" not in xml:
    bak = SYSTEMS.with_name("es_systems.xml.bak-vita-20261224")
    if not bak.exists():
        shutil.copy2(SYSTEMS, bak)
    block = f"""    <system>
        <name>psvita</name>
        <fullname>Sony PlayStation Vita</fullname>
        <path>{LAUNCH}</path>
        <extension>.psvita .PSVITA</extension>
        <command label="Vita3K (RetroVerse installer)">{bin_dst} %ROM%</command>
        <platform>psvita</platform>
        <theme>psvita</theme>
    </system>
</systemList>"""
    SYSTEMS.write_text(xml.replace("</systemList>", block, 1))
    print("psvita system added")
else:
    print("psvita system already present")
