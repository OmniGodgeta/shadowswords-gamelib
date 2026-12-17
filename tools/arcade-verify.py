"""Check candidate arcade zips with the exact rules the library uses.

usage: python3 -I tools/arcade-verify.py <mame|cps1|cps2|neogeo> <folder> [name ...]

Each zip in <folder> (or only the given set names) is checked against the
emulators RetroVerse runs for that system, in the same order and with the same
code as tools/arcade-meta.py (CPS2 = FB Alpha 2012's own driver source, not
FBNeo's DAT). Parents and BIOS zips are looked up in <folder>, then
~/Games/bios. Prints one line per set: OK <emulator> / MISSING ... / UNKNOWN.
Exit code 0 only if every set checked is OK.
"""
import importlib.util
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("arcade_meta", HERE / "arcade-meta.py")
am = importlib.util.module_from_spec(spec)
spec.loader.exec_module(am)

if len(sys.argv) < 3 or sys.argv[1] not in am.SYSTEMS:
    sys.exit(__doc__)
system, folder = sys.argv[1], Path(sys.argv[2])
names = sys.argv[3:] or sorted(p.stem for p in folder.glob("*.zip"))
emus = [(emu, am.load_dat(dat), skip) for emu, dat, skip in am.SYSTEMS[system]]
cache = {}
ok = bad = 0
for n in names:
    n = n.removesuffix(".zip")
    best = None
    for emu, dat, skip in emus:
        miss = am.missing_files(dat, folder, cache, n, skip)
        if miss == []:
            best = ("OK", emu, [])
            break
        if miss is not None and (best is None or len(miss) < len(best[2])):
            best = ("MISSING", emu, miss)
    if best is None:
        print(f"UNKNOWN  {n}  (not a set these emulators know)")
        bad += 1
    elif best[0] == "OK":
        print(f"OK       {n}  {am.EMU_NAMES.get(best[1], best[1])}")
        ok += 1
    else:
        print(f"MISSING  {n}  {am.EMU_NAMES.get(best[1], best[1])}: {', '.join(best[2][:8])}")
        bad += 1
print(f"{ok} ok, {bad} not ok", file=sys.stderr)
sys.exit(0 if bad == 0 else 1)
