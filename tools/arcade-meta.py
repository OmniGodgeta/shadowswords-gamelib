"""Build data/arcade-meta.json: real titles, best browser emulator, and one
entry per game family for the arcade systems (RV-16).

usage: python3 -I tools/arcade-meta.py [--dats DIR]

For every zip in the MAME / CPS1 / CPS2 / Neo Geo folders it checks each
emulator's official list (DAT) by CRC, like tools/arcade-audit.py, then:
- title/year/maker/players come from the DAT ("1944: The Loop Master");
- core = the first emulator (in the system's preference order) that finds
  every file; null = no browser emulator can run it (hidden);
- clones are grouped under their parent: the best playable set is shown and
  the other playable sets become its "versions" (label = region/revision).
build.py reads the file; rerun this after the romsets change.
DATs are cached in ~/.cache/ssw-arcade/dats (downloaded when missing).
"""
import json, os, re, sys, urllib.request, zipfile, xml.etree.ElementTree as ET
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
ROMS = Path.home() / "Games" / "roms"
BIOSDIR = Path.home() / "Games" / "bios"
DATDIR = Path(sys.argv[sys.argv.index("--dats") + 1]) if "--dats" in sys.argv else Path.home() / ".cache" / "ssw-arcade" / "dats"
DATS = {
    "fbneo": "https://raw.githubusercontent.com/libretro/FBNeo/master/dats/FinalBurn%20Neo%20(ClrMame%20Pro%20XML%2C%20Arcade%20only).dat",
    "mame2003_plus": "https://raw.githubusercontent.com/libretro/mame2003-plus-libretro/master/metadata/mame2003-plus.xml",
    "mame2003": "https://raw.githubusercontent.com/libretro/mame2003-libretro/master/metadata/mame2003.xml",
    # FB Alpha 2012 CPS-2 has no DAT; its driver source lists every set's files.
    "fbalpha2012_cps2": "https://raw.githubusercontent.com/libretro/fbalpha2012_cps2/master/src/burn/drv/capcom/d_cps2.c",
}
# Emulator preference per system; the first is the system's default core
# (EMU_CORE in build.py), so a game on it needs no per-game override.
# fbalpha2012_cps2 has no DAT: FBNeo's list without the .key files stands in.
# mame2003 (0.78) is NOT offered: the EmulatorJS build aborts at boot
# (tested 2026-12-16: Galaga, Dig Dug, Alien vs. Predator, 1944). CPS2 is
# checked against fbalpha2012_cps2's own driver source: FBNeo's and MAME
# 2003's lists both disagreed with what it really loads (avsp, ssf2t).
SYSTEMS = {
    "mame":   [("mame2003_plus", "mame2003_plus", None), ("fbneo", "fbneo", None)],
    "cps1":   [("fbneo", "fbneo", None), ("mame2003_plus", "mame2003_plus", None)],
    "cps2":   [("fbalpha2012_cps2", "fbalpha2012_cps2", None)],
    "neogeo": [("fbneo", "fbneo", None)],
}


def load_fba_source(p):
    """Parse an FB Alpha driver source (d_cps2.c) into the same shape as a DAT."""
    src = p.read_text(errors="ignore")
    descs = {}
    for m in re.finditer(r"static struct BurnRomInfo (\w+?)RomDesc\[\] = \{(.*?)\};", src, re.S):
        roms = []
        for r in re.finditer(r'\{\s*"([^"]*)"\s*,\s*(0x[0-9a-fA-F]+|\d+)\s*,\s*(0x[0-9a-fA-F]+)\s*,\s*([^}]*)\}', m.group(2)):
            name, size, crc, flags = r.groups()
            if not name or int(size, 0) == 0 or "BRF_OPT" in flags or "BRF_NODUMP" in flags:
                continue
            roms.append((name, format(int(crc, 16), "08x")))
        descs[m.group(1)] = roms
    games = {}
    for m in re.finditer(r'struct BurnDriver BurnDrv\w+ = \{(.*?)\};', src, re.S):
        body = m.group(1)
        strs = re.findall(r'(NULL|"(?:[^"\\]|\\.)*")', body)
        if len(strs) < 6:
            continue
        val = lambda x: None if x == "NULL" else x[1:-1]
        setname, parent, year = val(strs[0]), val(strs[1]), val(strs[4]) or ""
        desc = (val(strs[5]) or "").replace("\\0", "").strip()
        ri = re.search(r"(\w+?)RomInfo\s*,", body)
        if not setname or not ri:
            continue
        games[setname] = {"desc": desc, "year": year, "maker": "", "players": None,
                          "parent": parent, "romof": parent, "bios": False,
                          "roms": descs.get(ri.group(1), [])}
    return games


def load_dat(name):
    DATDIR.mkdir(parents=True, exist_ok=True)
    if DATS[name].endswith(".c"):
        p = DATDIR / f"{name}-source.c"
        if not p.exists():
            print(f"downloading {name} driver source", file=sys.stderr)
            urllib.request.urlretrieve(DATS[name], p)
        return load_fba_source(p)
    p = DATDIR / f"{name}.xml"
    if not p.exists() or p.stat().st_size < 1_000_000:
        print(f"downloading {name} DAT", file=sys.stderr)
        urllib.request.urlretrieve(DATS[name], p)
    games = {}
    try:
        for _, el in ET.iterparse(p):
            if el.tag not in ("game", "machine"):
                continue
            roms = [(r.get("name"), r.get("crc").lower()) for r in el.findall("rom")
                    if r.get("status") != "nodump" and r.get("crc")]
            inp = el.find("input")
            games[el.get("name")] = {
                "desc": (el.findtext("description") or "").strip(),
                "year": (el.findtext("year") or "").strip(),
                "maker": (el.findtext("manufacturer") or "").strip(),
                "players": inp.get("players") if inp is not None else None,
                "parent": el.get("cloneof"), "romof": el.get("romof"),
                "bios": el.get("isbios") == "yes", "roms": roms,
            }
            el.clear()
    except ET.ParseError:
        pass  # mame2003-plus.xml upstream lacks its closing tag
    return games


def zip_crcs(folder, cache, name):
    if name not in cache:
        p = folder / f"{name}.zip"
        if not p.exists() and (BIOSDIR / f"{name}.zip").exists():
            p = BIOSDIR / f"{name}.zip"
        try:
            with zipfile.ZipFile(p) as z:
                cache[name] = {format(i.CRC, "08x") for i in z.infolist()}
        except (OSError, zipfile.BadZipFile):
            cache[name] = None
    return cache[name]


def complete(dat, folder, cache, name, skip_ext):
    return missing_files(dat, folder, cache, name, skip_ext) == []   # None = unknown set


def missing_files(dat, folder, cache, name, skip_ext):
    """Files this set still needs for one emulator ([] = complete, None = unknown set)."""
    g = dat.get(name)
    if not g or g["bios"]:
        return None
    have = set(zip_crcs(folder, cache, name) or ())
    bios, seen, x = set(), set(), g["romof"]
    while x and x not in seen:
        seen.add(x)
        have |= zip_crcs(folder, cache, x) or set()
        if dat.get(x, {}).get("bios"):
            bios |= {c for _, c in dat[x]["roms"]}
        x = dat.get(x, {}).get("romof")
    miss = [rname for rname, crc in g["roms"]
            if not (skip_ext and rname.endswith("." + skip_ext)) and crc not in have and crc not in bios]
    if bios and not (bios & have):
        miss.append("BIOS zip")
    missing_absent = [z + ".zip" for z in seen if zip_crcs(folder, cache, z) is None and not dat.get(z, {}).get("bios")]
    return miss + [f"(needs parent {z})" for z in missing_absent if miss]


DATE = re.compile(r"\b\d{6}\b")
def split_desc(desc):
    """'1944: The Loop Master (Europe 000620)' -> ('1944: The Loop Master', 'Europe')."""
    parts = re.findall(r"\(([^)]*)\)", desc)
    title = re.sub(r"\s*\([^)]*\)", "", desc).strip()
    title = title.split(" / ")[0].strip() or desc
    clean = (re.sub(r"\s+", " ", re.sub(r"\s*,\s*", ", ", DATE.sub("", x))).strip(" ,") for x in parts)
    label = ", ".join(p for p in clean if p)
    return title, label


def score(name, info, label):
    s = 0
    if not info.get("parent"):
        s += 3
    lw = label.lower()
    if re.search(r"\b(world|usa|us)\b", lw):
        s += 2
    if "japan" in lw:
        s -= 1
    if re.search(r"bootleg|hack|prototype|pirate|unlicensed|homebrew", lw):
        s -= 6
    return s


def main():
    dats = {}
    out = {}
    for sid, prefs in SYSTEMS.items():
        folder = (ROMS / sid).resolve()
        if not folder.is_dir():
            print(f"skip {sid}: {folder} missing (ROM drive mounted?)", file=sys.stderr)
            continue
        for datname in [d for _, d, _ in prefs] + ["fbneo", "mame2003_plus"]:
            if datname not in dats:
                dats[datname] = load_dat(datname)
        cache = {}
        stems = sorted(f[:-4] for f in os.listdir(folder) if f.lower().endswith(".zip"))
        entries = {}
        for n in stems:
            core = None
            for corename, datname, skip in prefs:
                if complete(dats[datname], folder, cache, n, skip):
                    core = corename
                    break
            # Titles/years/makers: FBNeo's or MAME 2003-Plus's list first (proper
            # capitalisation), else the list that decided playability.
            info = next((dats[d][n] for d in ("fbneo", "mame2003_plus") if n in dats.get(d, {})), None) \
                or next((dats[d][n] for _, d, _ in prefs if n in dats[d]), None)
            if info is None or info["bios"]:
                entries[n] = {"show": False, "core": None, "why": "bios" if info else "unknown set"}
                continue
            title, label = split_desc(info["desc"])
            e = {"title": title, "label": label, "core": core,
                 "family": info["parent"] or n, "show": False}
            if core is None:
                cands = [(m, c) for c, d, sk in prefs
                         if (m := missing_files(dats[d], folder, cache, n, sk))]
                if cands:
                    m, c = min(cands, key=lambda x: len(x[0]))
                    e["missing"], e["closest"] = m, c
            if info["year"][:4].isdigit():
                e["year"] = int(info["year"][:4])
            if info["maker"]:
                e["maker"] = info["maker"]
            if info.get("players") and info["players"].isdigit():
                e["players"] = info["players"]
            e["_score"] = score(n, info, label)
            entries[n] = e
        # one shown entry per family: the best-scoring playable set
        fams = {}
        for n, e in entries.items():
            if e.get("core"):
                fams.setdefault(e["family"], []).append(n)
        for fam, names in fams.items():
            names.sort(key=lambda n: (-entries[n]["_score"], n))
            rep = entries[names[0]]
            rep["show"] = True
            labels = [entries[v]["label"] or v for v in names[1:]]
            rep["versions"] = [{"file": f"{v}.zip",
                                "label": f"{lab} ({v})" if labels.count(lab) > 1 else lab,
                                "core": entries[v]["core"]} for v, lab in zip(names[1:], labels)]
        default = prefs[0][0]
        for e in entries.values():
            e.pop("_score", None)
            if e.get("core") == default:
                e["core"] = ""          # system default; no override needed
            if not e.get("versions"):
                e.pop("versions", None)
        out[sid] = entries
        shown = sum(1 for e in entries.values() if e["show"])
        playable = sum(1 for e in entries.values() if e.get("core") is not None)
        print(f"{sid}: {len(stems)} zips, {playable} playable, {shown} shown (families)", file=sys.stderr)
    write_report(out)
    dest = REPO / "data" / "arcade-meta.json"
    dest.parent.mkdir(exist_ok=True)
    dest.write_text(json.dumps(out, ensure_ascii=False, indent=0, sort_keys=True))
    print(f"wrote {dest}", file=sys.stderr)


TITLES = {"mame": "Arcade (MAME)", "cps1": "Capcom CP System", "cps2": "Capcom CP System II", "neogeo": "Neo Geo"}
EMU_NAMES = {"mame2003_plus": "MAME 2003-Plus", "fbneo": "FBNeo", "fbalpha2012_cps2": "FB Alpha 2012 CPS-2"}


def write_report(out):
    """ARCADE-ROMSET-AUDIT.md: what is playable, and what each other set lacks."""
    L = ["# Arcade romset audit", "",
         "Generated by `python3 -I tools/arcade-meta.py` (it also writes `data/arcade-meta.json`).",
         "Each zip is checked file by file (CRC) against the lists of the browser emulators",
         "RetroVerse really uses: MAME 2003-Plus and FBNeo (DATs), and FB Alpha 2012 CPS-2",
         "(its driver source). MAME 2003 (0.78) is not used: its browser build aborts.",
         "Sets marked to replace are hidden from the library until fixed.", "",
         "| System | zips | playable | games shown | to replace |", "|---|---|---|---|---|"]
    body = []
    for sid, entries in out.items():
        play = sum(1 for e in entries.values() if e.get("core") is not None)
        shown = sum(1 for e in entries.values() if e.get("show"))
        bad = sorted(n for n, e in entries.items() if e.get("core") is None and e.get("why") != "bios")
        L.append(f"| {TITLES[sid]} | {len(entries)} | {play} | {shown} | {len(bad)} |")
        if not bad:
            continue
        body += ["", f"## {TITLES[sid]}: {len(bad)} to replace", "",
                 "| zip | game | missing (closest emulator) |", "|---|---|---|"]
        for n in bad:
            e = entries[n]
            game = " ".join(x for x in (e.get("title", ""), f"({e['label']})" if e.get("label") else "") if x)
            if e.get("missing"):
                m = e["missing"]
                note = f"{len(m)} file(s), {EMU_NAMES.get(e['closest'], e['closest'])}: " + ", ".join(m[:6]) + (f" … +{len(m) - 6}" if len(m) > 6 else "")
            else:
                note = "not a set these emulators know (renamed, or from a newer MAME)"
            body.append(f"| {n}.zip | {game} | {note} |")
    (REPO / "ARCADE-ROMSET-AUDIT.md").write_text("\n".join(L + body) + "\n")


if __name__ == "__main__":
    main()
