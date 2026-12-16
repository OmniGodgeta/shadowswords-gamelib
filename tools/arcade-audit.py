"""Audit arcade zips against a ClrMamePro/MAME XML DAT.
usage: python3 -I audit.py <dat> <rom dir> <out.json> [--ignore-ext key]
A game is OK if every non-nodump ROM's CRC is found in its own zip, its
parent/BIOS chain zips (split or merged sets), else lists what is missing."""
import sys, os, json, zipfile, xml.etree.ElementTree as ET

dat, romdir, out = sys.argv[1:4]
ignore_ext = sys.argv[sys.argv.index("--ignore-ext") + 1] if "--ignore-ext" in sys.argv else None

games = {}
def _events():
    try:
        yield from ET.iterparse(dat)
    except ET.ParseError:
        pass  # mame2003-plus.xml upstream lacks its closing tag
for ev, el in _events():
    if el.tag in ("game", "machine"):
        roms = []
        for r in el.findall("rom"):
            if r.get("status") == "nodump" or not r.get("crc"):
                continue
            if ignore_ext and r.get("name", "").endswith("." + ignore_ext):
                continue
            roms.append((r.get("name"), r.get("crc").lower(), int(r.get("size") or 0)))
        games[el.get("name")] = {
            "desc": (el.findtext("description") or "").strip(),
            "year": el.findtext("year"), "maker": el.findtext("manufacturer"),
            "parent": el.get("cloneof"), "romof": el.get("romof"),
            "bios": el.get("isbios") == "yes", "roms": roms,
        }
        el.clear()

BIOSDIR = os.path.expanduser("~/Games/bios")
cache = {}
def crcs(name):
    if name not in cache:
        p = os.path.join(romdir, name + ".zip")
        if not os.path.exists(p) and os.path.exists(os.path.join(BIOSDIR, name + ".zip")):
            p = os.path.join(BIOSDIR, name + ".zip")
        s = set()
        try:
            with zipfile.ZipFile(p) as z:
                for i in z.infolist():
                    s.add(format(i.CRC, "08x"))
        except FileNotFoundError:
            s = None
        except zipfile.BadZipFile:
            s = "bad"
        cache[name] = s
    return cache[name]

res = {}
for f in sorted(os.listdir(romdir)):
    if not f.lower().endswith(".zip"):
        continue
    n = f[:-4]
    g = games.get(n)
    own = crcs(n)
    if own == "bad":
        res[n] = {"status": "corrupt zip"}; continue
    if not g:
        res[n] = {"status": "unknown set (not in this DAT)"}; continue
    have = set(own)
    chain, seen, x = [], set(), g.get("romof")
    while x and x not in seen:
        seen.add(x); chain.append(x)
        c = crcs(x)
        if isinstance(c, set): have |= c
        x = games.get(x, {}).get("romof")
    # BIOS files: a set ships many BIOS versions and needs one, so they are
    # reported apart (bios_ok) instead of counting as missing game files.
    biosroms, x = set(), g.get("romof")
    while x and x in games:
        if games[x]["bios"]:
            biosroms |= {r[1] for r in games[x]["roms"]}
        x = games[x].get("romof")
    missing = [r[0] for r in g["roms"] if r[1] not in have and r[1] not in biosroms]
    bios_ok = not biosroms or bool(biosroms & have)
    absent_chain = [c for c in chain if crcs(c) is None]
    res[n] = {"status": "ok" if not missing else "missing", "desc": g["desc"],
              "year": g["year"], "maker": g["maker"], "parent": g["parent"],
              "bios": g["bios"], "missing": missing, "missing_zips": absent_chain, "bios_ok": bios_ok,
              "need": len(g["roms"])}
json.dump(res, open(out, "w"), indent=1)
from collections import Counter
print(romdir.split("/")[-1], len(res), dict(Counter(v["status"] for v in res.values())))
