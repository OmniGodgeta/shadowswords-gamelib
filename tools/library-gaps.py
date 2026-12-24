#!/usr/bin/env python3
"""Compare the owner's ROM folders with RetroArch's game databases (No-Intro /
Redump based, /usr/share/libretro/database/rdb) and write what is missing.

  python3 -I tools/library-gaps.py [OUT_DIR]

A title counts as owned when any version of it (any region, revision or
disc) is in the folder. Betas, prototypes, demos, hacks, pirate copies and
BIOS files are not counted. Each missing title gets one suggested release
(USA > World > Europe > Japan > other). Consoles from the PS3 / Xbox era on
are out of scope (owner, 2026-12-24); arcade boards have their own audit.
"""
import os, re, sys, json, unicodedata
from collections import defaultdict
import msgpack

RDB = "/usr/share/libretro/database/rdb"
ROMS = os.path.expanduser("~/Games/roms")
OUT = sys.argv[1] if len(sys.argv) > 1 else "library-gaps"

# folder(s) -> (database, display name, group)
SYSTEMS = [
    (["nes"], "Nintendo - Nintendo Entertainment System", "NES", "Nintendo"),
    (["fds"], "Nintendo - Family Computer Disk System", "Famicom Disk System", "Nintendo"),
    (["snes"], "Nintendo - Super Nintendo Entertainment System", "Super Nintendo", "Nintendo"),
    (["satellaview"], "Nintendo - Satellaview", "Satellaview", "Nintendo"),
    (["sufami"], "Nintendo - Sufami Turbo", "Sufami Turbo", "Nintendo"),
    (["n64"], "Nintendo - Nintendo 64", "Nintendo 64", "Nintendo"),
    (["n64dd"], "Nintendo - Nintendo 64DD", "Nintendo 64DD", "Nintendo"),
    (["gc"], "Nintendo - GameCube", "GameCube", "Nintendo"),
    (["gb"], "Nintendo - Game Boy", "Game Boy", "Nintendo handhelds"),
    (["gbc"], "Nintendo - Game Boy Color", "Game Boy Color", "Nintendo handhelds"),
    (["gba"], "Nintendo - Game Boy Advance", "Game Boy Advance", "Nintendo handhelds"),
    (["nds"], "Nintendo - Nintendo DS", "Nintendo DS", "Nintendo handhelds"),
    (["virtualboy"], "Nintendo - Virtual Boy", "Virtual Boy", "Nintendo handhelds"),
    (["pokemini"], "Nintendo - Pokemon Mini", "Pokémon Mini", "Nintendo handhelds"),
    (["sg-1000"], "Sega - SG-1000", "SG-1000", "Sega"),
    (["mastersystem"], "Sega - Master System - Mark III", "Master System", "Sega"),
    (["megadrive", "genesis", "megadrivejp"], "Sega - Mega Drive - Genesis", "Mega Drive / Genesis", "Sega"),
    (["sega32x"], "Sega - 32X", "32X", "Sega"),
    (["segacd"], "Sega - Mega-CD - Sega CD", "Mega-CD / Sega CD", "Sega"),
    (["saturn"], "Sega - Saturn", "Saturn", "Sega"),
    (["dreamcast"], "Sega - Dreamcast", "Dreamcast", "Sega"),
    (["gamegear"], "Sega - Game Gear", "Game Gear", "Sega"),
    (["pico"], "Sega - PICO", "Sega Pico", "Sega"),
    (["psx"], "Sony - PlayStation", "PlayStation", "Sony"),
    (["ps2"], "Sony - PlayStation 2", "PlayStation 2", "Sony"),
    (["psp"], "Sony - PlayStation Portable", "PSP", "Sony"),
    (["pcengine"], "NEC - PC Engine - TurboGrafx 16", "PC Engine / TurboGrafx-16", "NEC"),
    (["pcecd", "tg-cd"], "NEC - PC Engine CD - TurboGrafx-CD", "PC Engine CD / TurboGrafx-CD", "NEC"),
    (["supergrafx"], "NEC - PC Engine SuperGrafx", "SuperGrafx", "NEC"),
    (["pcfx"], "NEC - PC-FX", "PC-FX", "NEC"),
    (["neogeocd"], "SNK - Neo Geo CD", "Neo Geo CD", "SNK"),
    (["ngp"], "SNK - Neo Geo Pocket", "Neo Geo Pocket", "SNK"),
    (["ngpc"], "SNK - Neo Geo Pocket Color", "Neo Geo Pocket Color", "SNK"),
    (["wonderswan"], "Bandai - WonderSwan", "WonderSwan", "Other handhelds"),
    (["wonderswancolor"], "Bandai - WonderSwan Color", "WonderSwan Color", "Other handhelds"),
    (["atarilynx"], "Atari - Lynx", "Atari Lynx", "Atari"),
    (["atari2600"], "Atari - 2600", "Atari 2600", "Atari"),
    (["atari5200"], "Atari - 5200", "Atari 5200", "Atari"),
    (["atari7800"], "Atari - 7800", "Atari 7800", "Atari"),
    (["atarijaguar"], "Atari - Jaguar", "Atari Jaguar", "Atari"),
    (["3do"], "The 3DO Company - 3DO", "3DO", "Other consoles"),
    (["cdi"], "Philips - CD-i", "CD-i", "Other consoles"),
    (["colecovision"], "Coleco - ColecoVision", "ColecoVision", "Other consoles"),
    (["intellivision"], "Mattel - Intellivision", "Intellivision", "Other consoles"),
    (["odyssey2", "videopac"], "Magnavox - Odyssey2", "Odyssey² / Videopac", "Other consoles"),
    (["vectrex"], "GCE - Vectrex", "Vectrex", "Other consoles"),
    (["channelf"], "Fairchild - Channel F", "Channel F", "Other consoles"),
    (["arcadia"], "Emerson - Arcadia 2001", "Arcadia 2001", "Other consoles"),
    (["scv"], "Epoch - Super Cassette Vision", "Super Cassette Vision", "Other consoles"),
    (["crvision"], "VTech - CreatiVision", "CreatiVision", "Other consoles"),
    (["vsmile"], "VTech - V.Smile", "V.Smile", "Other consoles"),
    (["casloopy"], "Casio - Loopy", "Casio Loopy", "Other consoles"),
    (["pv1000"], "Casio - PV-1000", "PV-1000", "Other consoles"),
    (["studio2"], "RCA - Studio II", "Studio II", "Other consoles"),
    (["advision"], "Entex - Adventure Vision", "Adventure Vision", "Other consoles"),
    (["supracan"], "Funtech - Super Acan", "Super A'Can", "Other consoles"),
    (["supervision"], "Watara - Supervision", "Supervision", "Other handhelds"),
    (["gamecom"], "Tiger - Game.com", "Game.com", "Other handhelds"),
    (["gmaster"], "Hartung - Game Master", "Game Master", "Other handhelds"),
    (["leapster"], "LeapFrog - Leapster Learning Game System", "Leapster", "Other handhelds"),
    (["cdtv"], "Commodore - CDTV", "CDTV", "Computers"),
    (["cd32"], "Commodore - CD32", "CD32", "Other consoles"),
    (["amstradcpc"], "Amstrad - CPC", "Amstrad CPC", "Computers"),
    (["atari800"], "Atari - 8-bit Family", "Atari 8-bit", "Computers"),
    (["atarist"], "Atari - ST", "Atari ST", "Computers"),
    (["amiga", "amiga500"], "Commodore - Amiga", "Amiga", "Computers"),
    (["c64"], "Commodore - 64", "Commodore 64", "Computers"),
    (["vic20"], "Commodore - VIC-20", "VIC-20", "Computers"),
    (["plus4"], "Commodore - Plus-4", "Plus/4", "Computers"),
    (["apple2"], "Apple - II", "Apple II", "Computers"),
    (["msx", "msx1"], "Microsoft - MSX", "MSX", "Computers"),
    (["msx2"], "Microsoft - MSX2", "MSX2", "Computers"),
    (["x68000"], "Sharp - X68000", "X68000", "Computers"),
    (["zxspectrum"], "Sinclair - ZX Spectrum", "ZX Spectrum", "Computers"),
    (["moto"], "Thomson - MOTO", "Thomson MO/TO", "Computers"),
    (["dos"], "DOS", "DOS", "Computers"),
]
# In the library but no reference list to compare with.
NO_REFERENCE = ["bbcmicro", "electron", "oric", "archimedes", "samcoupe", "coco", "megaduck",
                "myvision", "atarijaguarcd", "ngage",
                "gx4000"]  # GX4000: the database lists homebrew, not the retail carts

SKIP_TAGS = re.compile(r"\((?:[^)]*\b(?:Beta|Proto|Prototype|Demo|Sample|Pirate|Hack|Kiosk|Debug|Test Program|"
                       r"Program|Promo|Trial|Preview|Alpha|Taikenban)\b[^)]*)\)|\[BIOS\]|\[b\]|\(BIOS\)", re.I)
UNOFFICIAL = re.compile(r"\((?:Unl|Aftermarket|Homebrew)\)", re.I)
# Pirate / hacked / trained dumps, multicarts and re-release wrappers.
JUNK = re.compile(r"^_|\[T[-+]|\[tr\b|\((?:Evercade|Retro-Bit|Limited Run|Piko Interactive|Columbus Circle|Super Fighter Team)[^)]*\)|\[[phtfb]\d*(?:\]|[ +])|\[h[^\]]*\]|\(-\)|\b\d+[- ]?in[- ]?1\b|\((?:FamicomBox|Virtual Console|"
                  r"Switch Online|Arcade|Pirate|Bootleg|NP|Wii|GameCube|Collection|Classic Mini)\)", re.I)
REGION_ORDER = ["USA", "World", "Europe", "Japan"]
WESTERN = {"USA", "World", "Europe", "UK", "Germany", "France", "Spain", "Italy", "Australia", "Canada",
           "Netherlands", "Sweden", "Scandinavia", "Brazil", "Portugal", "Denmark", "Finland", "Norway", "Greece", "Belgium", "Austria", "Switzerland", "Poland", "Russia"}
JAPAN = {"Japan", "Korea"}
BOOTLEG_ONLY = {"China", "Taiwan", "Asia", "Hong Kong"}


def rdb_rows(path):
    with open(path, "rb") as f:
        if f.read(8) != b"RARCHDB\0":
            return
        f.read(8)
        for o in msgpack.Unpacker(f, raw=False, strict_map_key=False):
            if not isinstance(o, dict):
                break
            yield o


FILLER = re.compile(r"^(?:\d+|[ivx]+|the|a|an|of|disc|disk|cd|side|ntsc|pal|usa|us|eu|jp|ver|v\d.*)$")


def words(name):
    s = unicodedata.normalize("NFKD", name)
    s = os.path.splitext(s)[0] if re.search(r"\.[A-Za-z0-9]{2,4}$", s) else s
    s = re.sub(r"\([^)]*\)|\[[^\]]*\]", " ", s).lower().replace("&", " and ")
    s = re.sub(r"\brev ?[0-9a-z]+\b|\bv\d+(?:\.\d+)*\b", " ", s)
    return frozenset(re.findall(r"[a-z0-9]+", s))


def base(name):
    s = unicodedata.normalize("NFKD", name)
    s = os.path.splitext(s)[0] if re.search(r"\.[A-Za-z0-9]{2,4}$", s) else s
    s = re.sub(r"\([^)]*\)|\[[^\]]*\]", " ", s)
    s = s.lower().replace("&", " and ")
    s = re.sub(r"^(.*), (the|a|an)\b", r"\2 \1", s)
    s = re.sub(r"\brev ?[0-9a-z]+\b|\bv\d+(?:\.\d+)*\b", " ", s)           # "Legend, The" -> "the legend"
    s = re.sub(r"\b(disc|disk|cd|side) ?[0-9a-d]\b.*$", " ", s)  # "Disc 1", "Side A"
    s = re.sub(r"[^a-z0-9]+", "", s)
    s = re.sub(r"(dis[ck]|cd)[0-9]$", "", s)   # "ArcTheLad3Disk1"
    return s


def regions(name):
    out = []
    for g in re.findall(r"\(([^)]*)\)", name):
        out += [r.strip() for r in g.split(",")]
    return out


def suffixes(s, n=8):
    return {s[i:] for i in range(0, len(s) - n + 1)}


def owned_titles(folders, wordsets=None):
    have, files = set(), 0
    for folder in folders:
        root = os.path.join(ROMS, folder)
        if not os.path.isdir(root):
            continue
        for dirpath, dirs, names in os.walk(root, followlinks=True):
            if dirpath.count(os.sep) - root.count(os.sep) > 3:
                dirs[:] = []
            for d in dirs:
                have.add(base(d))
                if wordsets is not None: wordsets.append(words(d))
            for n in names:
                if n.lower().endswith((".txt", ".xml", ".png", ".jpg", ".jpeg", ".nfo", ".sfv", ".md5", ".dat", ".ini", ".cfg", ".srm", ".sav", ".state")):
                    continue
                files += 1
                have.add(base(n))
                if wordsets is not None: wordsets.append(words(n))
    have.discard("")
    return have, files


def pick(names):
    def score(n):
        r = regions(n)
        for i, reg in enumerate(REGION_ORDER):
            if reg in r:
                return (i, "(Rev" in n, len(n))
        return (len(REGION_ORDER), "(Rev" in n, len(n))
    return sorted(names, key=score)[0]


def main():
    os.makedirs(OUT, exist_ok=True)
    report = []
    for folders, db, label, group in SYSTEMS:
        path = os.path.join(RDB, db + ".rdb")
        if not os.path.exists(path):
            continue
        titles, unofficial = defaultdict(list), set()
        for row in rdb_rows(path):
            n = row.get("name") or row.get("description") or ""
            if not n or SKIP_TAGS.search(n) or JUNK.search(n):
                continue
            reg = set(regions(n))
            if group != "Other consoles" and reg & BOOTLEG_ONLY and not reg & (WESTERN | JAPAN):
                continue
            b = base(n)
            if not b:
                continue
            if UNOFFICIAL.search(n):
                unofficial.add(b)
                continue
            titles[b].append(n)
        user_words = []
        have, files = owned_titles(folders, user_words)
        by_word = defaultdict(list)
        for w in user_words:
            for x in w:
                by_word[x].append(w)
        def owned_by_words(names):
            for n in names:
                D = words(n)
                if len(D) < 2 or sum(map(len, D)) < 8:
                    continue
                rare = min(D, key=lambda x: len(by_word.get(x, ())))
                for U in by_word.get(rare, ()):
                    if D <= U and all(FILLER.match(x) for x in U - D):
                        return True
            return False
        present = any(os.path.isdir(os.path.join(ROMS, f)) for f in folders)
        # Free-form file names ("Abe's Oddysee.img", "ArcTheLad1.bin"): a name of
        # 8+ letters that is the end of the database title, or the reverse.
        have_suf = set()
        for u in have:
            have_suf |= suffixes(u)
        def owned(b):
            if b in have or b + "1" in have or (len(b) >= 8 and b in have_suf):
                return True
            if any(x in have for x in suffixes(b) if len(x) >= 8 and x != b):
                return True
            return owned_by_words(titles[b])
        missing = sorted((b for b in titles if not owned(b)), key=lambda b: pick(titles[b]).lower())
        owned = len(titles) - len(missing)
        jp_only = [b for b in missing if any(set(regions(n)) & JAPAN for n in titles[b])
                   and not any(set(regions(n)) & WESTERN for n in titles[b])]
        english = [b for b in missing if b not in jp_only]
        slug = folders[0]
        with open(os.path.join(OUT, f"{slug}.txt"), "w") as f:
            f.write(f"# {label}: {len(missing)} missing of {len(titles)} official titles "
                    f"(reference: RetroArch database '{db}')\n")
            f.write(f"# Suggested release per missing title. {len(english)} with a Western release, {len(jp_only)} Japan-only.\n\n")
            f.write("## Western release or no region (USA / World / Europe)\n")
            for b in english:
                f.write(pick(titles[b]) + "\n")
            f.write("\n## Japan-only\n")
            for b in jp_only:
                f.write(pick(titles[b]) + "\n")
        report.append({"system": label, "group": group, "folders": folders, "present": present, "files": files,
                       "official": len(titles), "owned": owned, "missing": len(missing),
                       "missing_western": len(english), "missing_japan_only": len(jp_only), "list": f"{slug}.txt"})
    no_ref = [{"folder": f, "files": owned_titles([f])[1]} for f in NO_REFERENCE if os.path.isdir(os.path.join(ROMS, f))]
    json.dump({"systems": report, "no_reference": no_ref}, open(os.path.join(OUT, "summary.json"), "w"), indent=1)
    for r in report:
        print(f"{r['group']:18} {r['system']:30} owned {r['owned']:5}/{r['official']:5}  missing {r['missing']:5} "
              f"(west {r['missing_western']}, jp {r['missing_japan_only']}){'' if r['present'] else '  [no folder]'}")


if __name__ == "__main__":
    main()
