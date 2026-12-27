#!/usr/bin/env python3
"""Build the RetroVerse browse data from the ES-DE library.

Operational notes for anyone working on this site: see ./AGENTS.md
(deploy targets, the version-bump ritual, frozen app contracts, data shapes).

Enumerates every system under ~/Games/roms (the ES-DE symlink farm — ~105
consoles), lists the ROM files in each, and merges in whatever metadata /
box-art the ES-DE gamelists have scraped for the systems that were scraped.

Writes into ./docs :
  data/systems.json          [{id,name,count,logo,withArt,genres,playable}]
  data/<system>.json         per-system [{id,name,year,genre,desc?,img?,...}]
  data/search.json           slim global index [[name,sys,id,year,hasImg]]
  media/logos/<id>.webp      console logo (from the cathode theme, resized)
  media/<system>/<id>.webp   box art (only for scraped systems)
"""
from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import sys
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import quote

import time
try:  # optional — used to knock the white background out of console photos
    from collections import deque
    from PIL import Image
    _PIL = True
except Exception:  # pragma: no cover
    _PIL = False
NOW = time.time()
HOME = Path.home()
ESDE = HOME / "ES-DE"
GAMELISTS = ESDE / "gamelists"
MEDIA_SRC = ESDE / "downloaded_media"
ROMS = HOME / "Games" / "roms"
# Systems whose games live outside the ES-DE farm folder, with the only file
# types that are games there. ES-DE's switch2 folder holds Eden NX2 test
# files; the owner's Switch 2 library (.nup, played with Lichii) is here.
ROOT_OVERRIDE = {
    "switch2": (Path("/run/media/shadowswords/Programs and OS/Emulators/Nintendo Switch 2"), {".nup"}),
}
LOGOS_SRC = ESDE / "themes" / "cathode-es-de" / "_inc" / "systems" / "logos"

OUT = Path(__file__).parent / "docs"
DATA_OUT = OUT / "data"
MEDIA_OUT = OUT / "media"

DL_SOURCES = ["covers", "miximages", "titlescreens", "screenshots", "marquees"]
GL_TAGS = ["image", "thumbnail", "marquee"]

IMG_W = 540
LOGO_W = 480
PHOTO_W = 560
WEBP_Q = 76

BIOS_SRC = HOME / "Games" / "bios"
PHOTO_CACHE = Path(__file__).parent / ".console-cache"

# ES-DE system id -> Wikipedia article title (for a photo of the actual hardware).
WIKI = {
    "3do": "3DO_Interactive_Multiplayer", "advision": "Entex_Adventure_Vision", "amiga": "Amiga_500", "amiga500": "Amiga_500",
    "amstradcpc": "Amstrad_CPC", "apple2": "Apple_II_(original)", "arcadia": "Arcadia_2001",
    "archimedes": "Acorn_Archimedes", "atari2600": "Atari_2600", "atari5200": "Atari_5200",
    "atari7800": "Atari_7800", "atari800": "Atari_8-bit_computers", "atarijaguar": "Atari_Jaguar",
    "atarijaguarcd": "Atari_Jaguar_CD", "atarilynx": "Atari_Lynx", "atarist": "Atari_ST",
    "atomiswave": "Sammy_Atomiswave", "bbcmicro": "BBC_Micro", "c64": "Commodore_64",
    "casloopy": "Casio_Loopy", "cdtv": "Commodore_CDTV", "channelf": "Fairchild_Channel_F", "coco": "TRS-80_Color_Computer",
    "colecovision": "ColecoVision", "cps1": "CP_System", "cps2": "CP_System_II",
    "crvision": "VTech_CreatiVision", "dos": "IBM_Personal_Computer", "dreamcast": "Dreamcast",
    "electron": "Acorn_Electron", "fds": "Family_Computer_Disk_System", "gamecom": "Game.com", "gamegear": "Game_Gear", "gmaster": "Game_Master_(console)",
    "gb": "Game_Boy", "gba": "Game_Boy_Advance", "gbc": "Game_Boy_Color", "gc": "GameCube",
    "genesis": "Sega_Genesis", "gx4000": "Amstrad_GX4000", "intellivision": "Intellivision",
    "mame": "Arcade_video_game", "mastersystem": "Master_System", "megadrive": "Sega_Genesis",
    "megadrivejp": "Sega_Genesis", "megaduck": "Mega_Duck", "model2": "Sega_Model_2",
    "model3": "Sega_Model_3", "moto": "Thomson_MO5", "msx": "MSX", "msx1": "MSX", "msx2": "MSX2", "n3ds": "Nintendo_3DS",
    "n64": "Nintendo_64", "n64dd": "Nintendo_64DD", "naomi": "Sega_NAOMI",
    "neogeo": "Neo_Geo_(system)", "neogeocd": "Neo_Geo_CD", "nes": "Nintendo_Entertainment_System",
    "ngage": "N-Gage_(device)", "ngp": "Neo_Geo_Pocket", "ngpc": "Neo_Geo_Pocket_Color",
    "odyssey2": "Magnavox_Odyssey_2", "oric": "Oric", "pcecd": "TurboGrafx-CD",
    "pcengine": "TurboGrafx-16", "pcfx": "PC-FX", "pico": "Sega_Pico", "plus4": "Commodore_Plus/4",
    "pokemini": "Pok%C3%A9mon_Mini", "ps2": "PlayStation_2", "ps3": "PlayStation_3",
    "ps4": "PlayStation_4", "ps5": "PlayStation_5", "psp": "PlayStation_Portable",
    "psvita": "PlayStation_Vita", "psx": "PlayStation_(console)", "pv1000": "PV-1000", "samcoupe": "SAM_Coup%C3%A9",
    "satellaview": "Satellaview", "scv": "Super_Cassette_Vision", "sega32x": "32X",
    "studio2": "RCA_Studio_II",
    "segacd": "Sega_CD", "sg-1000": "SG-1000", "snes": "Super_Nintendo_Entertainment_System",
    "sufami": "SuFami_Turbo", "supergrafx": "PC_Engine_SuperGrafx", "supracan": "Super_A'Can", "supervision": "Watara_Supervision",
    "switch": "Nintendo_Switch", "tg-cd": "TurboGrafx-CD", "vectrex": "Vectrex",
    "vic20": "Commodore_VIC-20", "videopac": "Magnavox_Odyssey_2", "virtualboy": "Virtual_Boy",
    "vsmile": "V.Smile", "wii": "Wii", "wiiu": "Wii_U", "wonderswan": "WonderSwan",
    "wonderswancolor": "WonderSwan_Color", "x68000": "X68000", "xbox": "Xbox_(console)",
    "xbox360": "Xbox_360", "zxspectrum": "ZX_Spectrum",
}

# ---- ROM scanning --------------------------------------------------------
JUNK_EXT = {
    ".txt", ".nfo", ".md", ".xml", ".dat", ".jpg", ".jpeg", ".png", ".webp",
    ".gif", ".bmp", ".pdf", ".sav", ".srm", ".state", ".cfg", ".ini", ".db",
    ".json", ".log", ".bak", ".md5", ".sha1", ".aux", ".doc", ".url", ".lnk",
    ".ips", ".bps", ".ups", ".xdelta", ".scr", ".pok", ".hlp", ".reu", ".sub",
    ".exe", ".dll", ".so", ".ico", ".part", ".!ut", ".torrent",
}
JUNK_DIR = {
    "media", "images", "videos", "manuals", "downloaded_media", "bezels",
    "overlays", "cheats", "saves", "states", "patches", "artwork", "snaps",
    "titles", "boxart", "box", "marquees", "wheels", "screenshots", "covers",
    "gamelists", "system", "bios", "__macosx",
}
# a .bin/.iso/.img next to a .cue/.gdi/.m3u of the same stem is a track, not a game
DISC_INDEX = {".cue", ".gdi", ".m3u", ".ccd"}
DISC_TRACK = {".bin", ".iso", ".img", ".raw"}
DISC_RE = re.compile(r"\s*[\(\[](disc|disk|side|track|cd)\s*\w+[\)\]]", re.I)


# Adult games (2026-12-24): kept in their console's list, but marked
# "adult": 1 and left out of everything picked for you at random or shown on
# shared pages (preview clips, Recently added, collections, spotlight, the
# box-art gallery, Surprise me). The owner's daughter uses the site. Title
# and genre only, so a game with an innocent title is not caught.
ADULT_RE = re.compile(
    r"strip[ _-]?(poker|blackjack|21|pok)|soft ?porn|\bporno?\b|hentai|erotic|\bsex(0?rs?)?\b|\bxxx\b|\bnude"
    r"|bachelor(ette)? party|leather goddesses|bubble bath babes|mission for adult|adult (one|two)\b|bishoujo sexy",
    re.I)
ADULT_GENRES = {"adult", "adults", "erotic", "hentai"}


def is_adult(name: str, genre: str = "") -> bool:
    return str(genre).strip().lower() in ADULT_GENRES or bool(ADULT_RE.search(name or ""))


# Systems whose games sit deeper than the default 3 folder levels. The ZX
# Spectrum set is collection/genre/letter/game/files: at depth 3 only the 12
# loose zips at the top were found, ~30,000 tape and snapshot games missed
# (2026-12-24). Not raised everywhere: deeper scans of PS3/Vita dump folders
# would key their data files as games.
SCAN_DEPTH = {"zxspectrum": 5}


def scan_system(root: Path, only_ext: set[str] | None = None) -> list[str]:
    """Return one representative rom path per distinct game under a system dir.

    Collapses format variants (game.tap / game.z80), regions/revisions, and
    multi-disc sets onto a single entry. A sub-folder holding just a few rom
    files is treated as one game (folder name); a folder holding many is a
    region/category bucket and its files are keyed individually.
    """
    by_dir: dict[str, list[str]] = {}      # dirpath -> [rel rom paths]
    disc_stems: set[str] = set()

    for dirpath, dirnames, filenames in os.walk(root, followlinks=True):
        parts = Path(dirpath).relative_to(root).parts
        if len(parts) >= SCAN_DEPTH.get(root.name, 3):
            dirnames[:] = []
        dirnames[:] = [d for d in dirnames if d.lower() not in JUNK_DIR and not d.startswith(".")]
        # Wii U "loadiine"-style extracted dumps are one game spread across
        # code/content/meta subfolders — content/ alone routinely holds a
        # dozen+ data files (.cpk etc.), which the generic "folder with many
        # files = key each individually" rule below was miscounting as that
        # many separate games (confirmed: wiiu showed 2070 "games" for a
        # ~30-title library). Collapse the whole bundle into one game keyed
        # by its own folder name, and don't descend into it at all.
        lower_dirs = {d.lower() for d in dirnames}
        if dirpath != str(root) and {"code", "content"} <= lower_dirs:
            code_dir = next(d for d in dirnames if d.lower() == "code")
            rpx = next((f for f in os.listdir(os.path.join(dirpath, code_dir))
                        if f.lower().endswith(".rpx")), None)
            rel = os.path.relpath(os.path.join(dirpath, code_dir, rpx), root) if rpx \
                else os.path.relpath(dirpath, root)
            by_dir.setdefault(dirpath, []).append(rel)
            dirnames[:] = []
            continue
        for fn in filenames:
            if fn.startswith("."):
                continue
            ext = os.path.splitext(fn)[1].lower()
            if not ext or ext in JUNK_EXT or (only_ext and ext not in only_ext):
                continue
            rel = os.path.relpath(os.path.join(dirpath, fn), root)
            by_dir.setdefault(dirpath, []).append(rel)
            if ext in DISC_INDEX:
                disc_stems.add(os.path.splitext(rel)[0])

    games: dict[str, str] = {}             # game key -> representative rel path

    def add(key: str, rel: str):
        ext = os.path.splitext(rel)[1].lower()
        cur = games.get(key)
        if cur is None or (
            os.path.splitext(cur)[1].lower() in DISC_TRACK and ext in DISC_INDEX
        ):
            games[key] = rel

    for dirpath, rels in by_dir.items():
        is_root = dirpath == str(root)
        rom_rels = [r for r in rels
                    if not (os.path.splitext(r)[1].lower() in DISC_TRACK
                            and os.path.splitext(r)[0] in disc_stems)]
        if not is_root and len(rom_rels) <= 4:
            # folder = one game
            gname = os.path.basename(dirpath)
            key = DISC_RE.sub("", strip_tags(gname)).strip().lower() or gname.lower()
            add(key, sorted(rom_rels or rels)[0])
        else:
            for rel in rom_rels:
                base = os.path.basename(os.path.splitext(rel)[0])
                key = DISC_RE.sub("", strip_tags(base)).strip().lower() or base.lower()
                add(key, rel)
    return sorted(games.values())


_TAGS_RE = re.compile(
    r"\s*[\(\[](U|E|J|JU|W|NA|EU|JP|USA|Europe|Japan|World|En|Fr|De|Es|It|Ja|"
    r"Rev [0-9A-F]|v[0-9][0-9.]*|!|b[0-9]*|a[0-9]*|f[0-9]*|h[0-9]*|o[0-9]*|p[0-9]*|"
    r"proto\w*|beta\w*|sample|demo|unl|unlicensed|aftermarket|hack|pirate|bad ?dump|"
    r"alt\w*|fix\w*|tr[ _-]?en|english|translat\w*|ntsc\w*|pal\w*|gc[0-9]*)[^\)\]]*[\)\]]",
    re.I,
)


def strip_tags(name: str) -> str:
    n = _TAGS_RE.sub(" ", name)
    n = re.sub(r"\s{2,}", " ", n).strip(" -_.")
    return n


def clean_name(rel: str) -> str:
    n = os.path.splitext(os.path.basename(rel.rstrip("/")))[0]
    return strip_tags(n) or os.path.basename(rel.rstrip("/"))


# ---- system names + logo aliases --------------------------------------
SYSTEM_NAMES = {
    "3do": "Panasonic 3DO", "aleck64": "Aleck64", "amiga": "Commodore Amiga",
    "amiga500": "Commodore Amiga 500", "amstradcpc": "Amstrad CPC", "apple2": "Apple II",
    "arcadia": "Emerson Arcadia 2001", "archimedes": "Acorn Archimedes",
    "atari2600": "Atari 2600", "atari5200": "Atari 5200", "atari7800": "Atari 7800",
    "atari800": "Atari 800", "atarijaguar": "Atari Jaguar", "atarijaguarcd": "Atari Jaguar CD",
    "atarilynx": "Atari Lynx", "atarist": "Atari ST", "atomiswave": "Sammy Atomiswave",
    "bbcmicro": "BBC Micro", "c64": "Commodore 64", "cdtv": "Commodore CDTV",
    "channelf": "Fairchild Channel F", "coco": "TRS-80 Color Computer",
    "colecovision": "ColecoVision", "cps1": "Capcom Play System", "cps2": "Capcom Play System 2",
    "crvision": "VTech CreatiVision", "dos": "MS-DOS", "dreamcast": "Sega Dreamcast",
    "electron": "Acorn Electron", "fds": "Famicom Disk System", "gamecom": "Tiger Game.com",
    "gamegear": "Sega Game Gear", "gb": "Nintendo Game Boy", "gba": "Game Boy Advance",
    "gbc": "Game Boy Color", "gc": "Nintendo GameCube", "genesis": "Sega Genesis",
    "gmaster": "Hartung Game Master", "gx4000": "Amstrad GX4000", "intellivision": "Mattel Intellivision",
    "mame": "Arcade (MAME)", "mastersystem": "Sega Master System", "megadrive": "Sega Mega Drive",
    "megadrivejp": "Sega Mega Drive (JP)", "megaduck": "Mega Duck", "model2": "Sega Model 2",
    "model3": "Sega Model 3", "moto": "Thomson MO/TO", "msx": "MSX", "msx1": "MSX",
    "msx2": "MSX2", "n3ds": "Nintendo 3DS", "n64": "Nintendo 64", "n64dd": "Nintendo 64DD",
    "naomi": "Sega NAOMI", "naomi2": "Sega NAOMI 2", "naomi_extra": "Sega NAOMI (Champion Collection)",
    "naomi-files": "Sega NAOMI (support)", "naomigd": "Sega NAOMI GD-ROM", "nds": "Nintendo DS",
    "neogeo": "SNK Neo Geo", "neogeocd": "SNK Neo Geo CD", "nes": "Nintendo Entertainment System",
    "ngage": "Nokia N-Gage", "ngp": "SNK Neo Geo Pocket", "ngpc": "Neo Geo Pocket Color",
    "odyssey2": "Magnavox Odyssey 2", "oric": "Oric", "pcecd": "PC Engine CD",
    "pcengine": "NEC PC Engine", "pcfx": "NEC PC-FX", "pico": "Sega Pico", "plus4": "Commodore Plus/4",
    "pokemini": "Pokémon Mini", "ps2": "Sony PlayStation 2", "ps3": "Sony PlayStation 3",
    "ps4": "Sony PlayStation 4", "ps5": "Sony PlayStation 5", "psp": "PlayStation Portable",
    "psvita": "PlayStation Vita", "psx": "Sony PlayStation", "pv1000": "Casio PV-1000",
    "samcoupe": "SAM Coupé", "satellaview": "Satellaview", "scv": "Epoch Super Cassette Vision",
    "sega32x": "Sega 32X", "segacd": "Sega CD", "sg-1000": "Sega SG-1000", "snes": "Super Nintendo",
    "sufami": "SuFami Turbo", "supergrafx": "NEC SuperGrafx", "supervision": "Watara Supervision",
    "supracan": "Super A'Can", "switch": "Nintendo Switch", "switch2": "Nintendo Switch 2", "tg-cd": "TurboGrafx-CD",
    "tic80": "TIC-80", "vectrex": "GCE Vectrex", "vic20": "Commodore VIC-20",
    "videopac": "Philips Videopac", "virtualboy": "Nintendo Virtual Boy", "vsmile": "VTech V.Smile",
    "wii": "Nintendo Wii", "wiiu": "Nintendo Wii U", "wonderswan": "Bandai WonderSwan",
    "wonderswancolor": "WonderSwan Color", "x68000": "Sharp X68000", "xbox": "Microsoft Xbox",
    "xbox360": "Microsoft Xbox 360", "zxspectrum": "Sinclair ZX Spectrum",
}
# approx platform launch year — orders the home box-art gallery oldest -> newest
SYS_ERA = {
    "atari2600": 1977, "odyssey2": 1978, "videopac": 1978, "intellivision": 1979,
    "atari800": 1979, "vic20": 1980, "bbcmicro": 1981, "zxspectrum": 1982, "c64": 1982,
    "atari5200": 1982, "colecovision": 1982, "vectrex": 1982, "sg-1000": 1983, "nes": 1983,
    "fds": 1983, "msx": 1983, "msx1": 1983, "amstradcpc": 1984, "atarist": 1985, "amiga": 1985,
    "amiga500": 1985, "cdtv": 1985, "mastersystem": 1985, "megadrive": 1988, "genesis": 1988,
    "dos": 1985, "msx2": 1985, "atari7800": 1986, "pcengine": 1987, "archimedes": 1987,
    "x68000": 1987, "cps1": 1988, "pcecd": 1988, "segacd": 1991, "gb": 1989, "atarilynx": 1989,
    "gamegear": 1990, "neogeo": 1990, "neogeocd": 1990, "snes": 1990, "supervision": 1992,
    "sega32x": 1994, "3do": 1993, "atarijaguar": 1993, "cps2": 1993, "model2": 1993,
    "pcfx": 1994, "psx": 1994, "saturn": 1994, "tg-cd": 1988, "virtualboy": 1995,
    "n64": 1996, "model3": 1996, "ngp": 1998, "gbc": 1998, "dreamcast": 1998, "naomi": 1998,
    "wonderswan": 1999, "wonderswancolor": 2000, "ps2": 2000, "gba": 2001, "gc": 2001,
    "xbox": 2001, "nds": 2004, "psp": 2004, "xbox360": 2005, "ps3": 2006, "wii": 2006,
    "n3ds": 2011, "wiiu": 2012, "ps4": 2013, "switch": 2017, "switch2": 2025, "tic80": 2017,
}
LOGO_ALIAS = {
    "aleck64": "n64", "amiga500": "amiga", "naomi_extra": "naomi", "naomi-files": "naomi",
    "pcecd": "pcengine", "pico": "genesis", "ps5": "ps4", "megadrivejp": "megadrive",
    "msx1": "msx", "tg-cd": "pcengine", "n64dd": "n64", "amiga": "amiga",
}

# ES-DE system id -> libretro-thumbnails repo name. Box art (and title/snap
# fallback) is hot-linked from raw.githubusercontent.com — no local storage.
LIBRETRO = {
    "nes": "Nintendo - Nintendo Entertainment System",
    "fds": "Nintendo - Family Computer Disk System",
    "snes": "Nintendo - Super Nintendo Entertainment System",
    "satellaview": "Nintendo - Satellaview", "sufami": "Nintendo - Sufami Turbo",
    "gb": "Nintendo - Game Boy", "gbc": "Nintendo - Game Boy Color",
    "gba": "Nintendo - Game Boy Advance", "n64": "Nintendo - Nintendo 64",
    "n64dd": "Nintendo - Nintendo 64DD", "nds": "Nintendo - Nintendo DS",
    "gc": "Nintendo - GameCube", "wii": "Nintendo - Wii", "wiiu": "Nintendo - Wii U",
    "n3ds": "Nintendo - Nintendo 3DS", "virtualboy": "Nintendo - Virtual Boy",
    "pokemini": "Nintendo - Pokemon Mini", "gamegear": "Sega - Game Gear",
    "mastersystem": "Sega - Master System - Mark III", "genesis": "Sega - Mega Drive - Genesis",
    "megadrive": "Sega - Mega Drive - Genesis", "megadrivejp": "Sega - Mega Drive - Genesis",
    "sega32x": "Sega - 32X", "segacd": "Sega - Mega-CD - Sega CD", "saturn": "Sega - Saturn",
    "dreamcast": "Sega - Dreamcast", "sg-1000": "Sega - SG-1000", "pico": "Sega - PICO",
    "pcengine": "NEC - PC Engine - TurboGrafx 16", "supergrafx": "NEC - PC Engine SuperGrafx",
    "pcecd": "NEC - PC Engine CD - TurboGrafx-CD", "tg-cd": "NEC - PC Engine CD - TurboGrafx-CD",
    "pcfx": "NEC - PC-FX", "atari2600": "Atari - 2600", "atari5200": "Atari - 5200",
    "atari7800": "Atari - 7800", "atarilynx": "Atari - Lynx", "atarijaguar": "Atari - Jaguar",
    "atarijaguarcd": "Atari - Jaguar", "atari800": "Atari - 8-bit", "atarist": "Atari - ST",
    "wonderswan": "Bandai - WonderSwan", "wonderswancolor": "Bandai - WonderSwan Color",
    "ngp": "SNK - Neo Geo Pocket", "ngpc": "SNK - Neo Geo Pocket Color", "neogeo": "SNK - Neo Geo",
    "neogeocd": "SNK - Neo Geo CD", "colecovision": "Coleco - ColecoVision",
    "c64": "Commodore - 64", "vic20": "Commodore - VIC-20", "amiga": "Commodore - Amiga",
    "amiga500": "Commodore - Amiga", "cdtv": "Commodore - CDTV", "plus4": "Commodore - Plus-4",
    "psx": "Sony - PlayStation", "ps2": "Sony - PlayStation 2", "psp": "Sony - PlayStation Portable",
    "psvita": "Sony - PlayStation Vita", "3do": "The 3DO Company - 3DO",
    "intellivision": "Mattel - Intellivision", "vectrex": "GCE - Vectrex",
    "channelf": "Fairchild - Channel F", "odyssey2": "Magnavox - Odyssey2",
    "msx": "Microsoft - MSX", "msx1": "Microsoft - MSX", "msx2": "Microsoft - MSX2",
    "zxspectrum": "Sinclair - ZX Spectrum", "amstradcpc": "Amstrad - CPC",
    "supervision": "Watara - Supervision", "gamecom": "Tiger - Game.com",
    "arcadia": "Emerson - Arcadia 2001", "megaduck": "Mega Duck", "scv": "Epoch - Super Cassette Vision",
    "x68000": "Sharp - X68000", "supracan": "Funtech - Super Acan", "vsmile": "VTech - V.Smile",
    "crvision": "VTech - CreatiVision", "gx4000": "Amstrad - GX4000",
    "apple2": "Apple - II", "bbcmicro": "Acorn - BBC Micro", "electron": "Acorn - Electron",
    "archimedes": "Acorn - Archimedes", "oric": "Tangerine - Oric", "samcoupe": "MGT - SAM Coupe",
    "pv1000": "Casio - PV-1000", "tic80": "TIC-80", "n-gage": "Nokia - N-Gage",
    "mame": "MAME", "dos": "DOS", "neogeo": "FBNeo - Arcade Games",
    "cps1": "FBNeo - Arcade Games", "cps2": "FBNeo - Arcade Games", "fbneo": "FBNeo - Arcade Games",
    "sega32x": "Sega - 32X", "sg-1000": "Sega - SG-1000", "gamegear": "Sega - Game Gear",
    "intellivision": "Mattel - Intellivision", "atarilynx": "Atari - Lynx", "atarijaguar": "Atari - Jaguar",
    "fds": "Nintendo - Family Computer Disk System",
}

# ES-DE system id -> libretro-database name (for metadat/*.dat: genre, year, players…).
# Console/cartridge systems only — home-computer + disc collections have no flat dats.
LR_DB = {
    "nes": "Nintendo - Nintendo Entertainment System", "fds": "Nintendo - Family Computer Disk System",
    "snes": "Nintendo - Super Nintendo Entertainment System", "satellaview": "Nintendo - Satellaview",
    "sufami": "Nintendo - Sufami Turbo", "gb": "Nintendo - Game Boy", "gbc": "Nintendo - Game Boy Color",
    "gba": "Nintendo - Game Boy Advance", "n64": "Nintendo - Nintendo 64", "n64dd": "Nintendo - Nintendo 64DD",
    "nds": "Nintendo - Nintendo DS", "n3ds": "Nintendo - Nintendo 3DS", "virtualboy": "Nintendo - Virtual Boy",
    "genesis": "Sega - Mega Drive - Genesis", "megadrive": "Sega - Mega Drive - Genesis",
    "megadrivejp": "Sega - Mega Drive - Genesis", "mastersystem": "Sega - Master System - Mark III",
    "gamegear": "Sega - Game Gear", "sega32x": "Sega - 32X", "sg-1000": "Sega - SG-1000",
    "pcengine": "NEC - PC Engine - TurboGrafx 16", "supergrafx": "NEC - PC Engine SuperGrafx",
    "atari2600": "Atari - 2600", "atari5200": "Atari - 5200", "atari7800": "Atari - 7800",
    "atarilynx": "Atari - Lynx", "atarijaguar": "Atari - Jaguar",
    "wonderswan": "Bandai - WonderSwan", "wonderswancolor": "Bandai - WonderSwan Color",
    "ngp": "SNK - Neo Geo Pocket", "ngpc": "SNK - Neo Geo Pocket Color",
    "colecovision": "Coleco - ColecoVision", "intellivision": "Mattel - Intellivision",
    "vectrex": "GCE - Vectrex", "msx": "Microsoft - MSX", "msx1": "Microsoft - MSX", "msx2": "Microsoft - MSX2",
    "channelf": "Fairchild - Channel F", "odyssey2": "Magnavox - Odyssey2",
    "supervision": "Watara - Supervision", "gamecom": "Tiger - Game.com", "crvision": "VTech - CreatiVision",
    "arcadia": "Emerson - Arcadia 2001", "scv": "Epoch - Super Cassette Vision",
    "psp": "Sony - PlayStation Portable",
}
LR_META_ATTRS = {  # metadat folder -> (key in the .dat, output field)
    "genre": ("genre", "genre"), "releaseyear": ("releaseyear", "year"),
    "maxusers": ("users", "players"), "developer": ("developer", "developer"),
    "publisher": ("publisher", "publisher"), "franchise": ("franchise", "franchise"),
}
LR_TAG_RE = re.compile(r"[\(\[][^\)\]]*[\)\]]")
LR_CACHE = Path(__file__).parent / ".lr-cache"


def _lr_norm(s: str) -> str:
    """No-Intro forbidden-char substitution used by libretro thumbnail filenames."""
    return re.sub(r'[&*/:`<>?\\|"]', "_", s)


def _lr_loose(s: str) -> str:
    s = LR_TAG_RE.sub("", s).lower().replace(" - ", " ")
    # Archive names put the article last ("Addams Fanz, The", "7eme Continent,
    # Le"); drop it there, and a leading English "A"/"An" ("A Day at the Races").
    s = re.sub(r",\s*(the|a|an|le|la|les|l|der|die|das|el|los|las|il|lo|gli|de|het)\b'?\s*", " ", s)
    s = re.sub(r"^\s*an?\s+", "", s)
    s = re.sub(r"\bthe\b", "", s)
    s = re.sub(r"[^a-z0-9]+", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def libretro_index(sid: str) -> dict:
    """{stem -> raw boxart URL} for a system, from its libretro-thumbnails repo.
    Cached to .lr-cache/<sid>.json. Skipped with --no-lr / --no-net."""
    repo = LIBRETRO.get(sid)
    if not repo:
        return {}
    LR_CACHE.mkdir(exist_ok=True)
    cache = LR_CACHE / f"{sid}.json"
    if cache.is_file():
        try:
            idx = json.loads(cache.read_text())
            # loose keys follow the current _lr_loose (it changed 2026-12-24);
            # exact keys keep the boxart-first order they were stored in.
            loose = {}
            for stem, url in idx.get("exact", {}).items():
                loose.setdefault(_lr_loose(stem), url)
            idx["loose"] = loose
            return idx
        except ValueError:
            pass
    if "--no-lr" in sys.argv or "--no-net" in sys.argv:
        return {}
    exact, loose = {}, {}
    for branch in ("master", "main"):
        r = subprocess.run(
            ["gh", "api", f"repos/libretro-thumbnails/{repo.replace(' ', '_')}"
             f"/git/trees/{branch}?recursive=1", "--jq",
             '.tree[] | select(.path | test("Named_(Boxarts|Titles|Snaps)/")) | .path'],
            capture_output=True, text=True,
        )
        paths = r.stdout.strip().split("\n") if r.returncode == 0 and r.stdout.strip() else []
        if not paths and r.returncode == 0:
            # Big repos (MAME) come back truncated/empty from one recursive
            # listing; list each Named_* folder on its own (2026-12-24).
            top = subprocess.run(
                ["gh", "api", f"repos/libretro-thumbnails/{repo.replace(' ', '_')}/git/trees/{branch}", "--jq",
                 '.tree[] | select(.type=="tree") | select(.path | test("^Named_(Boxarts|Titles|Snaps)$")) | .path + " " + .sha'],
                capture_output=True, text=True)
            for line in (top.stdout.strip().split("\n") if top.returncode == 0 else []):
                if " " not in line:
                    continue
                folder, sha = line.split(" ", 1)
                sub = subprocess.run(
                    ["gh", "api", f"repos/libretro-thumbnails/{repo.replace(' ', '_')}/git/trees/{sha}", "--jq", ".tree[].path"],
                    capture_output=True, text=True)
                if sub.returncode == 0:
                    paths += [f"{folder}/{x}" for x in sub.stdout.strip().split("\n") if x]
        if paths:
            base = f"https://raw.githubusercontent.com/libretro-thumbnails/{repo.replace(' ', '_')}/{branch}/"
            # prefer boxart; fall back to title then snap
            rank = {"Named_Boxarts": 0, "Named_Titles": 1, "Named_Snaps": 2}
            for p in sorted(paths, key=lambda x: rank.get(x.split("/")[0], 3)):
                if not p.lower().endswith(".png"):
                    continue
                stem = p.split("/")[-1][:-4]
                url = base + "/".join(quote(seg) for seg in p.split("/"))
                exact.setdefault(stem.lower(), url)
                loose.setdefault(_lr_loose(stem), url)
            break
    idx = {"exact": exact, "loose": loose}
    try:
        cache.write_text(json.dumps(idx, separators=(",", ":")))
    except OSError:
        pass
    print(f"  libretro {sid}: {len(exact)} boxarts")
    return idx


def _lr_heads(idx: dict) -> dict:
    """MAME thumbnails carry alternate titles after " / " (stored as " _ "):
    "windjammers _ flying power disc". Key them by the first title too, with a
    trailing ", The" from the full name kept (2026-12-24)."""
    if "head" in idx:
        return idx["head"]
    head = {}
    for stem, url in idx.get("exact", {}).items():
        if " _ " not in stem:
            continue
        first = stem.split(" _ ", 1)[0]
        art = re.search(r",\s*(the|a|an)\s*$", stem)
        for k in {_lr_loose(first), _lr_loose(first + (f", {art.group(1)}" if art else ""))}:
            if k:
                head.setdefault(k, url)
    idx["head"] = head
    return head


def libretro_match(idx: dict, stem: str, alt_titles: bool = False) -> str | None:
    if not idx:
        return None
    ex, lo = idx.get("exact", {}), idx.get("loose", {})
    hit = (ex.get(stem.lower()) or ex.get(_lr_norm(stem).lower())
           or lo.get(_lr_loose(stem)))
    if hit or not alt_titles:
        return hit
    # Arcade only: elsewhere a main-title match can pick a different game
    # ("Batman - The Movie" -> "Batman" on the CPC).
    head = _lr_heads(idx)
    key = _lr_loose(stem)
    hit = head.get(key)
    if not hit and " - " in stem:
        # "Bosconian - Star Destroyer", "Fatal Fury - King of Fighters": the
        # thumbnail may only carry the main title.
        main = _lr_loose(stem.split(" - ", 1)[0])
        if len(main) >= 5:
            hit = lo.get(main) or head.get(main)
    return hit


_GAME_SPLIT = re.compile(r"\ngame \(")


def _parse_dat(text: str, key: str) -> dict:
    """clrmamepro .dat -> {loose comment name: value}."""
    out = {}
    for block in _GAME_SPLIT.split(text)[1:]:
        mc = re.search(r'comment "([^"]+)"', block)
        mv = re.search(rf'\b{key}\s+"?([^"\n]+?)"?\s*\n', block)
        if mc and mv:
            out[_lr_loose(mc.group(1))] = mv.group(1).strip()
    return out


def libretro_metadata(sid: str) -> dict:
    """{loose name: {genre, year, players, developer, publisher, franchise}} from
    libretro-database metadat/*.dat.  Cached to .lr-cache/<sid>.meta.json."""
    repo = LR_DB.get(sid)
    if not repo:
        return {}
    LR_CACHE.mkdir(exist_ok=True)
    cache = LR_CACHE / f"{sid}.meta.json"
    if cache.is_file():
        try:
            return json.loads(cache.read_text())
        except ValueError:
            pass
    if "--no-lr" in sys.argv or "--no-net" in sys.argv:
        return {}
    import urllib.request
    import urllib.error
    merged: dict = {}
    got = 0
    for folder, (key, field) in LR_META_ATTRS.items():
        url = (f"https://raw.githubusercontent.com/libretro/libretro-database/master/"
               f"metadat/{folder}/{quote(repo)}.dat")
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": _UA}), timeout=30) as r:
                text = r.read().decode("utf-8", "replace")
        except (urllib.error.HTTPError, urllib.error.URLError, TimeoutError):
            continue
        got += 1
        for name, val in _parse_dat(text, key).items():
            if field == "year":
                m = re.match(r"(\d{4})", val)
                val = int(m.group(1)) if m else None
            elif field == "players":
                val = val if not val.isdigit() else int(val)
            if val:
                merged.setdefault(name, {})[field] = val
    try:
        cache.write_text(json.dumps(merged, separators=(",", ":")))
    except OSError:
        pass
    if merged:
        print(f"  libretro-db {sid}: {len(merged)} games, {got}/6 attrs")
    return merged


# filename region / year hints for systems with no gamelist
REGION_RE = re.compile(r"[\(\[](USA|Europe|Japan|World|Australia|Korea|Brazil|"
                       r"USA, Europe|Japan, USA|En|U|E|J|JU|W)[,\)\]]", re.I)
YEAR_RE = re.compile(r"[\(\[](19[7-9]\d|20[0-2]\d)[\)\],]")
REGION_MAP = {"u": "USA", "e": "Europe", "j": "Japan", "w": "World", "ju": "Japan, USA",
              "en": "English"}

# name-prefix -> franchise label
FRANCHISES = {
    "Super Mario": "Mario", "Mario ": "Mario", "Dr. Mario": "Mario", "Mario Kart": "Mario",
    "Paper Mario": "Mario", "Mario Party": "Mario", "Luigi": "Mario",
    "The Legend of Zelda": "Zelda", "Zelda": "Zelda",
    "Sonic ": "Sonic the Hedgehog", "Final Fantasy": "Final Fantasy",
    "Dragon Quest": "Dragon Quest", "Dragon Warrior": "Dragon Quest",
    "Mega Man": "Mega Man", "Megaman": "Mega Man", "Rockman": "Mega Man",
    "Castlevania": "Castlevania", "Metroid": "Metroid", "Kirby": "Kirby",
    "Donkey Kong": "Donkey Kong", "Street Fighter": "Street Fighter",
    "Mortal Kombat": "Mortal Kombat", "Pokemon": "Pokémon", "Pokémon": "Pokémon",
    "Contra": "Contra", "Metal Gear": "Metal Gear", "Resident Evil": "Resident Evil",
    "Tekken": "Tekken", "Gran Turismo": "Gran Turismo", "Crash Bandicoot": "Crash Bandicoot",
    "Spyro": "Spyro", "Tomb Raider": "Tomb Raider", "Need for Speed": "Need for Speed",
    "Grand Theft Auto": "Grand Theft Auto", "The King of Fighters": "King of Fighters",
    "Bomberman": "Bomberman", "Prince of Persia": "Prince of Persia",
    "Star Wars": "Star Wars", "Teenage Mutant Ninja Turtles": "TMNT",
    "Double Dragon": "Double Dragon", "Gradius": "Gradius", "Ninja Gaiden": "Ninja Gaiden",
    "Worms": "Worms", "FIFA ": "FIFA", "NBA ": "NBA", "Tony Hawk": "Tony Hawk",
    "Silent Hill": "Silent Hill", "Devil May Cry": "Devil May Cry", "Halo": "Halo",
    "God of War": "God of War", "Ratchet": "Ratchet & Clank", "Jak": "Jak & Daxter",
}
CURATED = [
    ("Couch co-op classics", "co-op",
     ["Contra", "Streets of Rage 2", "Teenage Mutant Ninja Turtles", "Golden Axe",
      "Double Dragon", "River City Ransom", "Gauntlet", "The Simpsons", "Battletoads",
      "Sonic the Hedgehog 2", "Super Mario Bros. 3", "Bubble Bobble", "Micro Machines"]),
    ("Pick-up-and-play under 5 minutes", "quick",
     ["Tetris", "Pac-Man", "Dr. Mario", "Bomberman", "Galaga", "Dig Dug", "Bust-A-Move",
      "Columns", "Snake", "Arkanoid", "Mr. Driller", "Puyo Puyo"]),
    ("Halloween night", "spooky",
     ["Castlevania", "Super Castlevania IV", "Ghosts 'n Goblins", "Splatterhouse",
      "Zombies Ate My Neighbors", "Resident Evil", "Silent Hill", "Monster Party",
      "Ghouls 'n Ghosts", "Sweet Home"]),
    ("RPGs to sink a weekend into", "rpg",
     ["Chrono Trigger", "Final Fantasy VI", "Final Fantasy VII", "EarthBound",
      "Secret of Mana", "The Legend of Zelda: A Link to the Past", "Dragon Quest V",
      "Pokemon Red", "Super Mario RPG", "Phantasy Star IV"]),
]

# EmulatorJS "system" value (EJS_core) per ES-DE system. Verified against
# EmulatorJS getCores() + the cores/*.data files on cdn.emulatorjs.org/stable.
# Still impossible in-browser (no WASM core on the stable CDN): ps2/ps3/ps4/ps5/psvita,
# gc/wii/wiiu, switch/n3ds, xbox/xbox360, dreamcast/naomi/model2/3, saturn (no ROMs
# in this library), atari800, x68000, msx. DOS and PSP exist, but only as threaded
# builds, so the site opens them on /player.html.
# RV-32: folders in ~/Games/roms that aren't consoles of their own.
HIDDEN_SYSTEMS = {
    "naomi-files",  # the real folder behind "naomi" (same 203 games listed twice)
    "windows",      # one launcher script; PC games have their own page
}
# RV-32: systems with no browser core get a plain reason on their page.
LIBRARY_ONLY_WHY = {
    "ps5": "No emulator runs commercial PS5 games yet (checked December 2026).",
}
EMU_CORE = {
    "nes": "nes", "fds": "nes",
    "snes": "snes", "satellaview": "snes",
    "gb": "gb", "gbc": "gb", "gba": "gba", "n64": "n64", "nds": "nds",
    "genesis": "segaMD", "megadrive": "segaMD",
    "sega32x": "sega32x", "segacd": "segaCD",
    "mastersystem": "segaMS", "sg-1000": "segaMS", "gamegear": "segaGG",
    "pcengine": "pce", "supergrafx": "pce", "pcecd": "pce", "tg-cd": "pce", "pcfx": "pcfx",
    "atari2600": "atari2600", "atari5200": "atari5200", "atari7800": "atari7800",
    "atarilynx": "lynx", "atarijaguar": "jaguar",
    "wonderswan": "ws", "wonderswancolor": "ws", "ngp": "ngp", "ngpc": "ngp",
    "virtualboy": "vb", "colecovision": "coleco",
    "c64": "c64", "vic20": "vic20", "plus4": "plus4",
    "psx": "psx", "psp": "psp", "neogeo": "arcade", "cps1": "arcade", "cps2": "fbalpha2012_cps2",  # current FBNeo needs CPS2 .key files these sets lack
    "mame": "mame", "3do": "3do", "amiga": "amiga", "amiga500": "amiga", "dos": "dos",
}
# 'sufami' dropped: needs the Sufami Turbo base cart (not in the BIOS pack) as a
# snes9x subsystem load, which EmulatorJS can't do.

# system -> BIOS file (relative to ~/Games/bios), served at /roms/bios/<name>,
# passed to EmulatorJS as EJS_biosUrl. One file only.
BIOS = {
    "fds": "disksys.rom", "pcecd": "syscard3.pce", "tg-cd": "syscard3.pce",
    "segacd": "bios_CD_U.bin", "3do": "panafz10.bin", "atari5200": "5200.rom",
    "colecovision": "colecovision.rom", "pcfx": "pcfx.rom", "psx": "scph5501.bin",
    "neogeo": "neogeo.zip", "amiga": "kick40068.A1200", "amiga500": "kick34005.A500",
    "atari7800": "7800 BIOS (U).rom", "satellaview": "BS-X.bin",
}


def text(node, tag):
    el = node.find(tag)
    return (el.text or "").strip() if el is not None and el.text else ""


def parse_year(raw):
    m = re.match(r"(\d{4})", raw or "")
    if m and 1950 <= int(m.group(1)) <= 2035:
        return int(m.group(1))
    return None


def slug(s):
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-") or "x"


# RV-16: arcade titles / per-game emulator / clone families (tools/arcade-meta.py)
try:
    ARCADE_META = json.loads((Path(__file__).resolve().parent / "data" / "arcade-meta.json").read_text())
except (OSError, ValueError):
    ARCADE_META = {}
# system core alias -> the libretro core it already loads (app.js EJS_LIBRETRO)
EMU_LIBRETRO_DEFAULT = {"arcade": "fbneo", "mame": "mame2003_plus"}

_UA = "shadowswords-arcade/1.0 (https://github.com/OmniGodgeta/shadowswords-gamelib)"


def fetch_console_photos(sids):
    """Populate .console-cache/ with a photo of each console's hardware, using
    the batched MediaWiki pageimages API (few requests, no rate-limiting)."""
    import time
    import urllib.request
    import urllib.parse
    import urllib.error
    PHOTO_CACHE.mkdir(exist_ok=True)

    want = {}  # title -> [sids]
    for sid in sids:
        t = WIKI.get(sid)
        if not t:
            continue
        if next((p for p in PHOTO_CACHE.glob(f"{sid}.*") if p.suffix != ".miss"), None):
            continue
        want.setdefault(urllib.parse.unquote(t), []).append(sid)
    if not want:
        return

    def get(url):
        for attempt in range(6):
            try:
                return urllib.request.urlopen(
                    urllib.request.Request(url, headers={"User-Agent": _UA}), timeout=45).read()
            except urllib.error.HTTPError as e:
                if e.code == 404:
                    return None
                time.sleep(3 * (attempt + 1))       # 429 / 5xx
            except Exception:
                time.sleep(2 * (attempt + 1))
        return b""                                   # exhausted -> transient, don't cache a miss

    titles = list(want)
    urls, seen = {}, set()
    for i in range(0, len(titles), 20):
        q = urllib.parse.urlencode({
            "action": "query", "format": "json", "formatversion": "2", "redirects": "1",
            "prop": "pageimages", "piprop": "original|thumbnail",
            "pithumbsize": "1000", "titles": "|".join(titles[i:i + 20]),
        })
        raw = get("https://en.wikipedia.org/w/api.php?" + q)
        if raw:
            d = json.loads(raw).get("query", {})
            # map every returned/resolved title back to the one we asked for
            chain = {}
            for hop in d.get("normalized", []) + d.get("redirects", []):
                chain[hop["to"]] = chain.get(hop["from"], hop["from"])
            for pg in d.get("pages", []):
                key = chain.get(pg["title"], pg["title"])
                seen.add(key)
                src = (pg.get("original") or pg.get("thumbnail") or {}).get("source")
                if src:
                    urls[key] = src
        time.sleep(1.2)

    for title, sid_list in want.items():
        src = urls.get(title)
        if not src:
            if title in seen:                        # API answered: page has no image
                for sid in sid_list:
                    (PHOTO_CACHE / f"{sid}.miss").touch()
            continue                                 # else transient -> retry next build
        if src.lower().split("?")[0].endswith(".svg"):
            for sid in sid_list:
                (PHOTO_CACHE / f"{sid}.miss").touch()
            continue
        src = re.sub(r"\?.*$", "", src)
        src = re.sub(r"/\d+px-([^/]+)$", r"/1000px-\1", src)
        ext = ".png" if ".png" in src.lower() else ".jpg"
        data = get(src)
        if not data:                                 # transient
            continue
        for sid in sid_list:
            (PHOTO_CACHE / f"{sid}{ext}").write_bytes(data)
            print(f"  photo {sid:16} <- {title}")
        time.sleep(1.3)


def console_photo_src(sid):
    return next((p for p in PHOTO_CACHE.glob(f"{sid}.*") if p.suffix != ".miss"), None)


# Lead Wikipedia images are often montages. A tile wants one console.
_PHOTO_SKIP = (
    "logo", "icon", ".svg", ".gif", "flag", "map", "diagram", "motherboard",
    "cpu", "chip", "processor", "montage", "versions", "comparison", "lineup",
    "gallery", "prototype", "devkit", "screenshot", "xmb", "weather", "award",
    "people", "board", "deconstruction", "breakdown", "advertisement",
    "cassette", "home screen", "ceefax", "cartridge",
)
_PHOTO_OTHER = (
    "wii u", "playstation 2", "playstation 3", "playstation 4", "playstation 5",
    "xbox 360", "new 3ds", "game boy advance", "game boy color",
)


def best_hardware_photo(names, hint=""):
    """Pick a single-subject hardware file name, or None when nothing qualifies."""
    hint_l = hint.lower().replace("_", " ")
    best, best_score = None, 0
    for name in names:
        low = name.lower().replace("_", " ")
        if low.startswith("file:"):
            low = low[5:]
        score = 0
        if "console" in low:
            score += 8
        if "wcontroller" in low or re.search(r"\bset\b", low):
            score += 4
        if "controller" in low and "console" not in low:
            score -= 6
        if any(word in low for word in _PHOTO_SKIP):
            score -= 12
        if any(other in low and other not in hint_l for other in _PHOTO_OTHER):
            score -= 10
        tokens = [w for w in re.split(r"[^a-z0-9]+", hint_l) if len(w) > 2]
        if tokens and not any(token in low for token in tokens):
            score -= 8
        generic = {"nintendo", "sega", "sony", "microsoft", "super", "system",
                   "entertainment", "computer", "personal", "video", "game", "console"}
        specific = [token for token in tokens if token not in generic]
        if specific and any(token in low for token in specific):
            score += 8
        hint_hits = [w for w in re.split(r"[^a-z0-9]+", hint_l) if len(w) > 2 and w in low]
        score += min(len(hint_hits), 3)
        if score > best_score:
            best, best_score = name, score
    return best


# The automatic pick grabbed a screenshot, a cartridge, or the wrong machine
# for these. The file name is the Wikipedia file title.
PHOTO_FORCE = {
    # 3.138 (RV-15): new picks; their tiles are cut out by tools/console-cutout.py
    "megadrive": "File:Sega-Mega-Drive-EU-Mk1-wController-FL.jpg",
    "megadrivejp": "File:Sega-Mega-Drive-JP-Mk1-Console-Set.jpg",
    "gx4000": "File:Amstrad-GX4000-Console-Set.jpg",
    "switch2": "File:Nintendo Switch 2 in Docking Console.jpg",
    "model3": "File:Daytonausa2.jpg",
    "cdtv": "File:Commodore CDTV.jpg",
    "atomiswave": "File:Atomiswave.jpg",
    "amiga": "File:Amiga500 system.jpg",
    "amstradcpc": "File:Amstrad CPC464.jpg",
    "advision": "File:Entex-AdventureVision.jpg",
    "amiga500": "File:Amiga 500 Plus (white background).jpg",
    "apple2": "File:Apple II Plus.jpg",
    "atari2600": "File:Atari-2600-Wood-4Sw-Set.png",
    "atari5200": "File:Atari-5200-4-Port-wController-L.jpg",
    "arcadia": "File:Emerson-Arcadia-2001.jpg",
    "bbcmicro": "File:BBC Micro Front Restored.jpg",
    "atarist": "File:Atari 1040STf.jpg",
    "dos": "File:IBM PC 5150.jpg",
    "dreamcast": "File:Dreamcast-Console-Set.png",
    "electron": "File:Acorn Electron 4x3.jpg",
    "gamecom": "File:Tiger-Game-Com-FL.jpg",
    "gmaster": "File:Game-master-console-image.png",
    "gamegear": "File:Sega-Game-Gear-WB.png",
    "gbc": "File:Nintendo-Game-Boy-Color-FL.png",
    "gc": "File:GameCube-Silver-Optional-Set.jpg",
    "genesis": "File:Sega-Genesis-Mod1-Set.jpg",
    "mame": "File:Borne arcade Pacman.png",
    "model2": "File:Sega Rally Twin - Japanese Cabinet.jpg",
    "casloopy": "File:Casio-Loopy-Console-Set.jpg",
    "channelf": "File:Fairchild-Channel-F.jpg",
    "coco": "File:TRS-80 Color Computer 1 front right.jpg",
    "colecovision": "File:ColecoVision-wController-L.jpg",
    "cps1": "File:Street Fighter II arcade machine.jpg",
    "moto": "File:Thomson MO5-CnAM 437370-IMG 5380-white.jpg",
    "naomi": "File:Sega F355 Challenge.jpg",
    "neogeocd": "File:Neo-Geo-CD-FrontLoader-wController-FL.png",
    "oric": "File:Oric Atmos-CnAM 43734-IMG 5382-white.jpg",
    "pcecd": "File:PC Engine Duo-RXFreeBG.png",
    "nds": "File:Nintendo-DS-Fat-Blue.jpg",
    "nes": "File:NES-Console-Set.png",
    "ps2": "File:PS2-Fat-Console-Set.png",
    "ps3": "File:PS3-Fat-Console-Set.jpg",
    "ps4": "File:PlayStation 4 Slim 8504.jpg",
    "psx": "File:PlayStation-SCPH-1000-with-Controller.png",
    "pv1000": "File:Casio-PV1000-Console-Set.jpg",
    "ps5": "File:PlayStation 5 and DualSense with transparent background.png",
    "scv": "File:Super-Cassette-Vision-Console-L.jpg",
    "studio2": "File:RCA-Studio-II-FL.jpg",
    "sega32x": "File:Sega-Genesis-Model2-32X.jpg",
    "snes": "File:SNES-Model-2-Set.png",
    "supracan": "File:Super-ACan-Console-set-h.jpg",
    "supervision": "File:Watara-Supervision-Tilted.jpg",
    "switch": "File:Nintendo-Switch-Console-Docked-wJoyConRB.jpg",
    "tg-cd": "File:TurboDuo-Console-Set.png",
    "wii": "File:Wii-Console.png",
    "wiiu": "File:Wii U Console and Gamepad.png",
    "xbox": "File:Xbox-Console-wDuke-L.png",
    "zxspectrum": "File:ZXSpectrum48k.jpg",
}


def refresh_console_photos(only=None):
    """Replace cached hardware photos with one subject per console, then the tile webp."""
    import time
    import urllib.parse
    import urllib.request
    PHOTO_CACHE.mkdir(exist_ok=True)
    (MEDIA_OUT / "consoles").mkdir(parents=True, exist_ok=True)

    def get(url):
        req = urllib.request.Request(url, headers={"User-Agent": _UA})
        return urllib.request.urlopen(req, timeout=45).read()

    def image_names(title):
        q = urllib.parse.urlencode({
            "action": "query", "format": "json", "prop": "images",
            "imlimit": "50", "titles": title.replace("_", " "),
        })
        raw = json.loads(get("https://en.wikipedia.org/w/api.php?" + q))
        pages = raw.get("query", {}).get("pages", [])
        if isinstance(pages, dict):
            pages = list(pages.values())
        names = []
        for page in pages:
            names.extend(im.get("title", "") for im in page.get("images", []))
        return names

    def thumb(file_title):
        q = urllib.parse.urlencode({
            "action": "query", "format": "json", "prop": "imageinfo",
            "iiprop": "url", "iiurlwidth": "1000", "titles": file_title,
        })
        raw = json.loads(get("https://en.wikipedia.org/w/api.php?" + q))
        pages = raw.get("query", {}).get("pages", [])
        if isinstance(pages, dict):
            pages = list(pages.values())
        for page in pages:
            info = (page.get("imageinfo") or [{}])[0]
            return info.get("thumburl") or info.get("url")
        return None

    changed = 0
    for sid, title in WIKI.items():
        if only and sid not in only:
            continue
        if sid in PHOTO_FORCE:
            choice = PHOTO_FORCE[sid]
            try:
                url = thumb(choice)
                data = get(url) if url else None
            except Exception as exc:
                print(f"  {sid:16} download failed ({exc})")
                time.sleep(0.4)
                continue
            if not data:
                print(f"  {sid:16} kept (empty download)")
                continue
            ext = ".png" if "png" in choice.lower() else ".jpg"
            for old in PHOTO_CACHE.glob(f"{sid}.*"):
                if old.suffix != ".miss":
                    old.unlink()
            (PHOTO_CACHE / f"{sid}{ext}").write_bytes(data)
            dst = MEDIA_OUT / "consoles" / f"{sid}.webp"
            if dst.exists():
                dst.unlink()
            if convert(PHOTO_CACHE / f"{sid}{ext}", dst, PHOTO_W):
                finish_console_photo(sid, PHOTO_CACHE / f"{sid}{ext}", dst)
                changed += 1
                print(f"  {sid:16} <- {choice}")
            else:
                print(f"  {sid:16} convert failed")
            time.sleep(0.35)
            continue
        try:
            names = image_names(title)
            choice = best_hardware_photo(names, title)
        except Exception as exc:
            print(f"  {sid:16} lookup failed ({exc})")
            time.sleep(0.4)
            continue
        if not choice:
            print(f"  {sid:16} kept (no single subject)")
            time.sleep(0.3)
            continue
        try:
            url = thumb(choice)
            data = get(url) if url else None
        except Exception as exc:
            print(f"  {sid:16} download failed ({exc})")
            time.sleep(0.4)
            continue
        if not data:
            print(f"  {sid:16} kept (empty download)")
            continue
        ext = ".png" if "png" in choice.lower() else ".jpg"
        for old in PHOTO_CACHE.glob(f"{sid}.*"):
            if old.suffix != ".miss":
                old.unlink()
        (PHOTO_CACHE / f"{sid}{ext}").write_bytes(data)
        dst = MEDIA_OUT / "consoles" / f"{sid}.webp"
        if dst.exists():
            dst.unlink()
        if convert(PHOTO_CACHE / f"{sid}{ext}", dst, PHOTO_W):
            finish_console_photo(sid, PHOTO_CACHE / f"{sid}{ext}", dst)
            changed += 1
            print(f"  {sid:16} <- {choice}")
        else:
            print(f"  {sid:16} convert failed")
        time.sleep(0.35)
    print(f"refreshed {changed} console photos")


YT_CHANNEL_ID = "UCcAaaApMLLJMU4zpfiI7FKA"  # @shadowswordsttv


def fetch_youtube_videos():
    """docs/data/videos.json from the channel RSS feed (no API key). Keeps the
    last-good file if the fetch fails."""
    import urllib.request
    out = DATA_OUT / "videos.json"
    try:
        req = urllib.request.Request(
            f"https://www.youtube.com/feeds/videos.xml?channel_id={YT_CHANNEL_ID}",
            headers={"User-Agent": _UA})
        xml = urllib.request.urlopen(req, timeout=20).read().decode("utf-8", "replace")
        ids = re.findall(r"<yt:videoId>([^<]+)</yt:videoId>", xml)
        titles = re.findall(r"<media:title>([^<]+)</media:title>", xml)
        pubs = re.findall(r"<published>([^<]+)</published>", xml)
        import html as _html
        vids = [{"id": i, "title": _html.unescape(t), "date": (pubs[n][:10] if n < len(pubs) else "")}
                for n, (i, t) in enumerate(zip(ids, titles))]
        if vids:
            out.write_text(json.dumps(vids, ensure_ascii=False, separators=(",", ":")))
            print(f"  youtube: {len(vids)} videos")
            return
    except Exception as e:
        sys.stderr.write(f"  youtube fetch failed: {e}\n")
    old = Path(__file__).parent / "docs" / "data" / "videos.json"
    if old.is_file() and not out.exists():
        out.write_bytes(old.read_bytes())
    elif not out.exists():
        out.write_text("[]")


def load_gamelist(system):
    """path-stem/name -> metadata dict, for systems that were scraped."""
    gl = GAMELISTS / system / "gamelist.xml"
    if not gl.is_file():
        return {}
    try:
        root = ET.parse(gl).getroot()
    except ET.ParseError:
        return {}
    by_key = {}
    for g in root.findall("game"):
        path = text(g, "path")
        rec = {
            "desc": re.sub(r"\s+\n", "\n", text(g, "desc")),
            "genre": text(g, "genre"),
            "year": parse_year(text(g, "releasedate")),
            "developer": text(g, "developer"),
            "publisher": text(g, "publisher"),
            "players": text(g, "players"),
            "_image": text(g, "image") or text(g, "thumbnail") or text(g, "marquee"),
            "_name": text(g, "name"),
        }
        stem = os.path.splitext(os.path.basename(path.strip().lstrip("./").rstrip("/")))[0]
        by_key[stem.lower()] = rec
        if rec["_name"]:
            by_key.setdefault(rec["_name"].lower(), rec)
    return by_key


def find_dl_media(system, stems, kinds=None):
    for kind in (kinds or DL_SOURCES):
        d = MEDIA_SRC / system / kind
        if not d.is_dir():
            continue
        for stem in stems:
            for ext in (".png", ".jpg", ".jpeg", ".webp"):
                p = d / f"{stem}{ext}"
                if p.is_file():
                    if kind == "covers" and _PIL:
                        try:
                            with Image.open(p) as image:
                                image.verify()
                        except (OSError, ValueError, SyntaxError):
                            continue
                    return p
    return None


_ROMDIR_MEDIA_CACHE = {}


def find_romdir_media(system, stem):
    """ROM-adjacent art on the game drives: <romdir>/media/{boxes,box2dfront,
    covers,images}/<stem>*.png  (RetroBat-style, filename has a trailing hash)."""
    root = _ROMDIR_MEDIA_CACHE.get(system)
    if root is None:
        try:
            root = (ROMS / system).resolve()
        except OSError:
            root = False
        _ROMDIR_MEDIA_CACHE[system] = root
    if not root:
        return None
    for sub in ("media/boxes", "media/box2dfront", "media/covers", "media/images",
                "media/titlescreen", "images", "boxart"):
        d = root / sub
        if not d.is_dir():
            continue
        for cand in (f"{stem}.png", f"{stem}.jpg"):
            p = d / cand
            if p.is_file():
                return p
        hits = sorted(d.glob(f"{stem} *.png")) or sorted(d.glob(f"{stem}*.png"))
        if hits:
            return hits[0]
    return None


def drop_missing_local_art(data_dir, site_dir):
    """A cover path is published only when the file is actually there."""
    data_dir, site_dir = Path(data_dir), Path(site_dir)
    skip = {"systems.json", "search.json", "added.json", "trending.json",
            "collections.json", "franchises.json", "gamevideos.json",
            "artgallery.json", "videos.json", "spotlight.json"}
    cleared = set()
    art_counts = {}
    for path in sorted(data_dir.glob("*.json")):
        if path.name in skip:
            continue
        try:
            rows = json.loads(path.read_text())
        except (OSError, ValueError):
            continue
        if not rows or not isinstance(rows, list) or not isinstance(rows[0], dict) or "file" not in rows[0]:
            continue
        sid = path.stem
        changed = False
        kept = 0
        for row in rows:
            img = row.get("img")
            if isinstance(img, str) and img and not img.startswith(("http://", "https://")):
                if not (site_dir / img.lstrip("/")).is_file():
                    row.pop("img", None)
                    cleared.add((sid, row.get("id")))
                    changed = True
                    img = None
            if img:
                kept += 1
        art_counts[sid] = kept
        if changed:
            path.write_text(json.dumps(rows, ensure_ascii=False, separators=(",", ":")))
    if not cleared:
        return cleared
    systems_path = data_dir / "systems.json"
    if systems_path.is_file():
        doc = json.loads(systems_path.read_text())
        touched = {sid for sid, _gid in cleared}
        for system in doc.get("systems", []):
            sid = system.get("id")
            if sid in touched:
                system["withArt"] = art_counts[sid]
        systems_path.write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":")))
    search_path = data_dir / "search.json"
    if search_path.is_file():
        rows = json.loads(search_path.read_text())
        changed = False
        for row in rows:
            if len(row) >= 5 and (row[1], row[2]) in cleared and row[4]:
                row[4] = 0
                changed = True
        if changed:
            search_path.write_text(json.dumps(rows, ensure_ascii=False, separators=(",", ":")))
    return cleared


def convert(src, dst, width):
    if dst.exists():
        return True
    dst.parent.mkdir(parents=True, exist_ok=True)
    r = subprocess.run(
        ["magick", str(src), "-auto-orient", "-resize", f"{width}x{width}>",
         "-strip", "-quality", str(WEBP_Q), str(dst)],
        capture_output=True,
    )
    return r.returncode == 0


def border_is_transparent(path):
    """A cut-out PNG already has a clear edge. Flooding it eats white plastic."""
    if not _PIL:
        return False
    try:
        im = Image.open(path)
    except Exception:
        return False
    if "A" not in im.getbands():
        return False
    im = im.convert("RGBA")
    w, h = im.size
    px = im.load()
    samples = []
    step = max(1, w // 40)
    for x in range(0, w, step):
        samples.append(px[x, 0][3])
        samples.append(px[x, h - 1][3])
    return bool(samples) and sum(alpha < 16 for alpha in samples) / len(samples) > 0.7


# A cabinet in a room stays whole. Flooding the wall eats the marquee.
PHOTO_SCENE = {"cps1", "model2", "model3", "naomi"}


def pale_blue_backdrop(c):
    """Archimedes sits on pale blue that is as bright as the keyboard."""
    r, g, b = c[0], c[1], c[2]
    avg = (r + g + b) / 3
    chroma = max(r, g, b) - min(r, g, b)
    return avg >= 170 and chroma <= 50 and b > r + 12 and g > r + 8


def finish_console_photo(sid, src, dst):
    if sid in PHOTO_SCENE or border_is_transparent(src):
        return
    # The keyboard is the same brightness as the backdrop, so a light flood
    # deletes the keys. Match the blue cast and leave the gray plastic.
    if sid == "archimedes":
        strip_light_bg(dst, pred=pale_blue_backdrop)
        return
    # A silver or white shell is lighter than a paper backdrop only at the
    # extreme end. The usual threshold would delete the console.
    # Beige and white shells sit next to a paper backdrop. 168 floods them.
    # Apple II's paper backdrop is darker than pure white and lighter than the case.
    # Light metal and beige cases sit next to a paper backdrop.
    # Near-white shells sit only a few levels under the paper. 168 deletes them.
    near_white = {"atari800", "c64", "mastersystem", "megaduck", "nes", "pcfx", "ps4", "samcoupe", "satellaview", "sg-1000", "vic20"}
    thresh = 253 if sid in near_white else 246 if sid in {"gc", "snes", "atomiswave"} else 232 if sid in {"apple2", "amiga", "amiga500", "atari5200", "atarist", "bbcmicro", "electron", "dos", "scv", "casloopy", "studio2", "gamecom"} else 200 if sid == "coco" else 168
    strip_light_bg(dst, thresh=thresh)


def strip_light_bg(path, thresh=168, tol=65, pred=None):
    """Console photos are product shots on light backgrounds; a tile showing one
    sits inside a white box. Flood the borders over light, low-chroma pixels and
    clear alpha there so the hardware floats on the tile instead. No-op when
    Pillow is missing or little qualifies (already-transparent / dark shots)."""
    if not _PIL or border_is_transparent(path):
        return
    try:
        im = Image.open(path).convert("RGBA")
    except Exception:
        return
    w, h = im.size
    px = im.load()

    def light(c):
        if pred:
            return pred(c)
        r, g, b = c[0], c[1], c[2]
        return (r + g + b) / 3 >= thresh and (max(r, g, b) - min(r, g, b)) <= tol

    def neon(c):
        r, g, b = c[0], c[1], c[2]
        # Cutout mats left inside the frame: green/cyan lines and red scan remnants.
        # A colored button surrounded by the console body does not touch transparency.
        return (g > 140 and r < 130 and g > r + 40) or (r > 190 and g < 90 and b < 90 and r > g + 80)

    def flood(pred, seeds):
        seen = bytearray(w * h)
        dq = deque()
        for x, y in seeds:
            i = y * w + x
            if not seen[i] and pred(px[x, y]):
                seen[i] = 1
                dq.append((x, y))
        while dq:
            cx, cy = dq.popleft()
            for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
                if 0 <= nx < w and 0 <= ny < h and not seen[ny * w + nx] and pred(px[nx, ny]):
                    seen[ny * w + nx] = 1
                    dq.append((nx, ny))
        return seen

    border = [(x, y) for x in range(w) for y in (0, h - 1)]
    border += [(x, y) for y in range(h) for x in (0, w - 1)]
    seen = flood(light, border)
    if sum(seen) < w * h * 0.01:
        seen = bytearray(w * h)
    neon_seeds = []
    for y in range(h):
        for x in range(w):
            if not neon(px[x, y]):
                continue
            for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                if not (0 <= nx < w and 0 <= ny < h) or px[nx, ny][3] < 16:
                    neon_seeds.append((x, y))
                    break
    # A teal console touches the cleared edge. Thin mat lines stay small.
    neon_seen = flood(neon, neon_seeds)
    if sum(neon_seen) > w * h * 0.08:
        neon_seen = bytearray(w * h)
    for i, on in enumerate(neon_seen):
        if on:
            seen[i] = 1
    if not any(seen):
        return
    for y in range(h):
        base = y * w
        for x in range(w):
            if seen[base + x]:
                r, g, b, _ = px[x, y]
                px[x, y] = (r, g, b, 0)
    try:
        # Lossless, not quality=90: a lossy re-save here is what actually
        # caused the wii.webp banding bug above, not the border-clearing
        # logic itself — some source photos (Wii-Console.png at least)
        # already carry real alpha with black RGB stashed under it, and
        # lossy webp alpha compression visibly bands that black through.
        # These are ~100 small thumbnails total; lossless costs a few KB
        # each, nothing at this scale, and removes the whole bug class
        # rather than special-casing the one photo that surfaced it.
        im.save(path, "WEBP", lossless=True, method=6)
    except Exception:
        pass


def write_discovery(all_games, newest):
    """data/collections.json, data/franchises.json, data/added.json.
    Each entry item is [name, sys, gid, img]."""
    def item(g):
        return [g[0], g[1], g[2], g[3]]

    PREF_SYS = {"snes": 0, "genesis": 1, "megadrive": 1, "nes": 2, "gba": 3, "psx": 3,
                "n64": 4, "gb": 5, "gbc": 5, "mastersystem": 6, "pcengine": 6}
    def dedup_best(rows):
        """collapse same title across systems, keep the one with art / preferred sys."""
        best = {}
        for g in rows:
            k = re.sub(r"\s+", " ", LR_TAG_RE.sub("", g[0])).strip().lower()
            score = (1 if g[3] else 0, -PREF_SYS.get(g[1], 9))
            if k not in best or score > best[k][1]:
                best[k] = (g, score)
        return [v[0] for v in best.values()]

    collections = []

    # by decade
    for lo in (1970, 1980, 1990, 2000, 2010):
        rows = [g for g in all_games if lo <= g[4] < lo + 10]
        rows = [g for g in dedup_best(rows) if g[3]]
        rows.sort(key=lambda g: g[0].lower())
        if len(rows) >= 12:
            collections.append({"id": f"decade-{lo}s", "title": f"The {lo}s",
                                "note": f"{len(rows):,} games with box art from the {lo}s",
                                "items": [item(g) for g in rows[:180]]})

    # by genre: scrapers spell one genre several ways ("Role Playing Game",
    # "Role-playing (RPG)", "Role-Playing"); fold them into one family.
    GENRE_FAMILY = [
        (r"^(action )?rpg$|role[- ]?playing|^rpg", "Role-playing"),
        (r"^racing|driving", "Racing"),
        (r"^fight", "Fighting"),
        (r"^board", "Board games"),
        (r"^casino|gambling", "Casino"),
        (r"^shoot'?em|shmup", "Shoot'em Up"),
        (r"^beat'?em", "Beat'em Up"),
        (r"^sports?", "Sports"),
        (r"^puzzle", "Puzzle"),
        (r"^platform", "Platform"),
        (r"^simulat", "Simulation"),
        (r"^strateg", "Strategy"),
        (r"^adventure", "Adventure"),
    ]
    def genre_family(raw):
        head = raw.split("/")[0].strip()
        for pat, fam in GENRE_FAMILY:
            if re.search(pat, head, re.I):
                return fam
        return head
    genre_rows = {}
    for g in all_games:
        if g[5] and g[3]:
            genre_rows.setdefault(genre_family(g[5]), []).append(g)
    for gen, rows in sorted(genre_rows.items(), key=lambda kv: -len(kv[1]))[:14]:
        rows = dedup_best(rows)
        rows.sort(key=lambda g: g[0].lower())
        if len(rows) >= 15:
            collections.append({"id": "genre-" + slug(gen), "title": gen,
                                "note": f"{len(rows):,} {gen} games",
                                "items": [item(g) for g in rows[:180]]})

    # multiplayer
    mp = [g for g in all_games if g[6] and re.search(r"[2-9]|multi", str(g[6]), re.I) and g[3]]
    mp = dedup_best(mp); mp.sort(key=lambda g: g[0].lower())
    if len(mp) >= 12:
        collections.append({"id": "multiplayer", "title": "Multiplayer",
                            "note": f"{len(mp):,} games for two or more players",
                            "items": [item(g) for g in mp[:200]]})

    # curated (name substring match, prefer art)
    by_name = {}
    for g in all_games:
        by_name.setdefault(g[0].lower(), []).append(g)
    for title, cid, names in CURATED:
        picks = []
        for want in names:
            cands = [g for k, rows in by_name.items() if want.lower() in k for g in rows]
            cands = [g for g in cands if g[3]] or cands
            if cands:
                picks.append(sorted(cands, key=lambda g: (len(g[0]), -PREF_SYS.get(g[1], 9)))[0])
        if len(picks) >= 5:
            collections.append({"id": "curated-" + cid, "title": title, "curated": True,
                                "note": "", "items": [item(g) for g in picks]})

    (DATA_OUT / "collections.json").write_text(
        json.dumps(collections, ensure_ascii=False, separators=(",", ":")))

    # franchises
    fr = {}
    for g in all_games:
        for pref, label in FRANCHISES.items():
            if g[0].startswith(pref) or g[0].lower().startswith(pref.lower()):
                fr.setdefault(label, []).append(g)
                break
    franchises = []
    for label, rows in sorted(fr.items()):
        rows = dedup_best(rows)
        rows.sort(key=lambda g: (g[4] or 9999, g[0].lower()))
        if len(rows) >= 3:
            franchises.append({"id": "fr-" + slug(label), "title": label,
                               "note": f"{len(rows)} games",
                               "items": [item(g) for g in rows[:120]]})
    (DATA_OUT / "franchises.json").write_text(
        json.dumps(franchises, ensure_ascii=False, separators=(",", ":")))

    # recently added (by ROM file mtime). A bulk import stamps a whole system
    # with near-identical mtimes, so a plain sort is a 120-long wall of one
    # console. Bucket per system (newest first), order systems by how recent
    # their newest file is, then round-robin so the shelf stays varied.
    newest.sort(reverse=True)
    span = (newest[0][0] - newest[-1][0]) if len(newest) > 50 else 0
    seen, buckets = set(), {}
    for mt, name, sysid, gid, img in newest:
        if name.lower().startswith("[bios]") or name.lower() in seen:
            continue
        seen.add(name.lower())
        buckets.setdefault(sysid, []).append([name, sysid, gid, img, int(mt)])
    # within a system: cover art first, then newest. A real bulk sync leaves
    # near-uniform mtimes everywhere, so pick the ~10 systems with the most
    # art among their recent additions and round-robin ~6 deep — varied shelf,
    # mostly real covers, instead of one game sprayed from all 100 systems.
    for s in buckets:
        buckets[s].sort(key=lambda r: (r[3] is None, -r[4]))
    order = sorted(buckets, key=lambda s: -sum(1 for r in buckets[s][:8] if r[3]))[:10]
    added = []
    while len(added) < 60 and any(buckets[s] for s in order):
        for s in order:
            if buckets[s]:
                added.append(buckets[s].pop(0))
                if len(added) >= 60:
                    break
    # only meaningful if mtimes actually vary (a real "recently added" signal)
    if span < 3600:
        added = []
    (DATA_OUT / "added.json").write_text(
        json.dumps(added, ensure_ascii=False, separators=(",", ":")))
    print(f"discovery: {len(collections)} collections, {len(franchises)} franchises, "
          f"{len(added)} recently-added")


def write_trending(game_index):
    """data/trending.json — a snapshot of the live /play/stats "trending"/"top"
    list so the public mirror (which has no stats server) still shows the shelf.
    Each entry is [name, sys, gid, img, count]. Best-effort: skipped silently
    if the local arcade-server isn't reachable."""
    import urllib.request
    import urllib.error
    try:
        with urllib.request.urlopen("http://127.0.0.1:8710/play/stats", timeout=5) as r:
            stats = json.loads(r.read().decode())
    except (urllib.error.URLError, TimeoutError, ValueError, OSError):
        return
    rows = stats.get("trending") or stats.get("top") or []
    out = []
    for p in rows[:24]:
        gid, img, name = game_index.get((p.get("sys"), p.get("file")), (None, None, None))
        if not gid:
            continue
        out.append([name or p.get("name"), p["sys"], gid, img, p.get("count", 0)])
    if out:
        (DATA_OUT / "trending.json").write_text(
            json.dumps(out, ensure_ascii=False, separators=(",", ":")))
        print(f"trending snapshot: {len(out)} games")


# famous titles spanning generations — the Play page backdrop is built from these
SPOTLIGHT = [
    "zelda", "mario kart", "super mario", "mario", "sonic", "god of war",
    "gran turismo", "grand theft auto", "gta", "halo", "forza", "nhl", "fifa",
    "final fantasy", "pokemon", "mortal kombat", "street fighter", "metal gear",
    "metroid", "donkey kong", "crash bandicoot", "spyro", "need for speed",
    "call of duty", "minecraft", "resident evil", "tony hawk", "tekken",
    "super smash", "tomb raider", "castlevania", "mega man", "megaman",
    "pac-man", "tetris", "kirby", "contra", "nba jam", "rayman", "bomberman",
]


def popular_first(game_videos, all_videos):
    """The clips of popular_games.POPULAR (in its order, marked "pop": rank)
    first, then the usual spread of every console. The site plays the popular
    ones before the rest."""
    from popular_games import POPULAR, title_re, fold, BAD
    top, seen = [], set()
    for sid, title in POPULAR:
        r = title_re(title)
        cands = [v for v in all_videos.get(sid, ())
                 if (sid, v["gid"]) not in seen and r.search(fold(v["name"]))
                 and not BAD.search(v["name"] + " " + v["file"])]
        if not cands:
            continue
        v = min(cands, key=lambda v: (len(v["name"]), "(usa" not in v["file"].lower()))
        seen.add((sid, v["gid"]))
        top.append({**v, "pop": len(top) + 1})
    rest = [v for v in game_videos if (v["sys"], v["gid"]) not in seen]
    print(f"preview clips: {len(top)} popular first, {len(rest)} others")
    return top + rest


def write_spotlight(all_games):
    """data/spotlight.json — a curated set of famous titles (with cover art) that
    span eras, used for the Play page's backdrop collage. [name, sys, gid, img]."""
    out, seen = [], set()
    pats = [re.compile(re.escape(k), re.I) for k in SPOTLIGHT]
    for g in all_games:
        name, sys, gid, img = g[0], g[1], g[2], g[3]
        if not name or not img:
            continue
        key = re.sub(r"\s+", " ", name).strip().lower()
        if key in seen:
            continue
        if any(p.search(name) for p in pats):
            seen.add(key)
            out.append([name, sys, gid, img])
    out = out[:48]
    if out:
        (DATA_OUT / "spotlight.json").write_text(
            json.dumps(out, ensure_ascii=False, separators=(",", ":")))
        print(f"spotlight: {len(out)} popular titles")


def main():
    from catalog_art import load_art_overrides, xbox360_releases, ps3_releases
    curated_art = load_art_overrides(OUT)
    if not ROMS.is_dir():
        sys.exit(f"no roms dir at {ROMS}")
    if DATA_OUT.exists():
        shutil.rmtree(DATA_OUT)
    DATA_OUT.mkdir(parents=True)
    (MEDIA_OUT / "logos").mkdir(parents=True, exist_ok=True)
    (MEDIA_OUT / "consoles").mkdir(parents=True, exist_ok=True)

    system_ids = sorted(
        p.name for p in ROMS.iterdir()
        if (p.is_dir() or p.is_symlink()) and not p.name.startswith(".") and p.name not in HIDDEN_SYSTEMS
    )
    if "--no-photos" not in sys.argv:
        fetch_console_photos(system_ids)
    if "--no-net" not in sys.argv:
        fetch_youtube_videos()
    systems_index, search_rows, jobs = [], [], []
    adult_count = 0         # games marked "adult" (see ADULT_RE)
    all_videos = {}         # sid -> every matched preview clip
    all_games = []          # {name,sys,gid,img,year,genre,players} for collections
    newest = []             # (mtime, name, sys, gid, img)
    game_index = {}         # (sys, rel) -> (gid, img, name) — resolves /play/stats rows
    game_videos = []        # {sys,file,name,vid,img,year} — ES-DE video snaps for the home showcase
    art_gallery = []        # {sys,file,name,img,year,play} — era-spanning box art for the showcase

    for sid in system_ids:
        root = ROMS / sid
        only_ext = None
        if sid in ROOT_OVERRIDE and ROOT_OVERRIDE[sid][0].is_dir():
            root, only_ext = ROOT_OVERRIDE[sid]
        existing_ids = {}
        if sid == "xbox360":
            try:
                existing_ids = {g["file"]: g["id"] for g in json.loads((OUT / "data" / "xbox360.json").read_text())}
            except (OSError, ValueError, KeyError):
                pass
        try:
            rels = (xbox360_releases(root, curated_art) if sid == "xbox360" else
                    ps3_releases(root) if sid == "ps3" else scan_system(root, only_ext))
        except OSError as e:
            sys.stderr.write(f"skip {sid}: {e}\n")
            continue
        # drop BIOS / disk-drive / machine-variant dumps — ES-DE lists e.g.
        # "[BIOS] Commodore 1541" as a "game" (No-Intro "[BIOS]" filename prefix)
        rels = [r for r in rels
                if not os.path.basename(r.rstrip("/")).lower().startswith("[bios]")]
        if not rels:
            continue

        gl = load_gamelist(sid)
        lr = libretro_index(sid)
        lm = libretro_metadata(sid)
        core = EMU_CORE.get(sid)
        games, genres, with_art = [], {}, 0
        am_sys = ARCADE_META.get(sid)     # RV-16: real titles / per-game core / families
        extra_cores, arcade_hidden = set(), 0
        seen_ids = set()

        for i, rel in enumerate(rels):
            base_stem = os.path.splitext(os.path.basename(rel))[0]
            meta = gl.get(base_stem.lower()) or {}
            name = meta.get("_name") or clean_name(rel)
            gid = existing_ids.get(rel) or f"{i:05d}-{slug(base_stem)[:60]}"
            while gid in seen_ids:
                gid += "x"
            seen_ids.add(gid)

            rec = {"id": gid, "name": name, "file": rel}
            if meta:
                if meta["year"]:
                    rec["year"] = meta["year"]
                for k in ("genre", "developer", "publisher", "players"):
                    if meta[k]:
                        rec[k] = meta[k]
                if meta["desc"]:
                    rec["desc"] = meta["desc"][:1200]

            # fill gaps from libretro-database (genre / year / players / dev / pub / franchise)
            md = lm.get(_lr_loose(base_stem)) if lm else None
            if md:
                for k, v in md.items():
                    rec.setdefault(k, v)

            # fill year / region from the filename when nothing else did
            if "year" not in rec:
                ym = YEAR_RE.search(rel)
                if ym:
                    rec["year"] = int(ym.group(1))
            rm = REGION_RE.search(rel)
            if rm:
                r = rm.group(1).lower()
                rec["region"] = REGION_MAP.get(r, rm.group(1).title())

            # RV-16: arcade sets use data/arcade-meta.json (tools/arcade-meta.py).
            # A set no browser emulator can run, a BIOS, or a clone whose
            # family is shown through a better set is skipped (the clone is
            # listed under "versions"). Zips missing from the file (added
            # since it was made) keep the old behaviour.
            if am_sys is not None:
                am = am_sys.get(base_stem)
                if am is not None:
                    if not am.get("show"):
                        arcade_hidden += 1
                        continue
                    rec["name"] = name = am["title"]
                    if am.get("year"):
                        rec.setdefault("year", am["year"])
                    if am.get("maker"):
                        rec.setdefault("developer", am["maker"])
                    if am.get("players"):
                        rec.setdefault("players", am["players"])
                    if am.get("label"):
                        rec["version"] = am["label"]
                    if am.get("core"):
                        rec["core"] = am["core"]
                        extra_cores.add(am["core"])
                    if am.get("versions"):
                        rec["versions"] = am["versions"]
                        extra_cores.update(v["core"] for v in am["versions"] if v.get("core"))

            # box art: gamelist <image>, ES-DE downloaded_media, ROM-adjacent
            # media/, else a hot-linked libretro-thumbnails boxart.
            # Box fronts take precedence over ES-DE miximages/screenshots.
            box = find_dl_media(sid, [base_stem], kinds=["covers"])
            src = box
            if not src and meta.get("_image"):
                p = Path(os.path.normpath(root / meta["_image"].lstrip("./")))
                if p.is_file():
                    src = p
            src = src or find_dl_media(sid, [base_stem]) or find_romdir_media(sid, base_stem)
            if src:
                image_name = f"{gid}-box.webp" if box else f"{gid}.webp"
                rec["img"] = f"media/{sid}/{image_name}"
                jobs.append((src, MEDIA_OUT / sid / image_name, IMG_W))
                with_art += 1
            else:
                lr_url = libretro_match(lr, base_stem)
                # MAME thumbnails are named by title, files by set name
                if not lr_url and sid in ("mame",) and rec.get("name"):
                    lr_url = libretro_match(lr, rec["name"])
                if not lr_url and sid in ("mame",):
                    lr_url = (libretro_match(lr, base_stem, alt_titles=True)
                              or (rec.get("name") and libretro_match(lr, rec["name"], alt_titles=True)))
                if lr_url:
                    rec["img"] = lr_url          # remote, no conversion job
                    with_art += 1

            # Curated matches are exact release paths, never fuzzy title guesses.
            curated = curated_art.get((sid, rel))
            if curated:
                if not rec.get("img"):
                    with_art += 1
                rec["img"] = curated["img"]
                rec["name"] = name = curated["name"]

            if rec.get("genre"):
                genres[rec["genre"]] = genres.get(rec["genre"], 0) + 1
            adult = is_adult(name, rec.get("genre", "")) or is_adult(rel)
            if adult:
                rec["adult"] = 1
                adult_count += 1
            games.append(rec)
            game_index[(sid, rel)] = (gid, rec.get("img"), name)
            search_rows.append([name, sid, gid, rec.get("year", 0), 1 if "img" in rec else 0])
            if adult:
                continue                         # not in collections / added / spotlight
            all_games.append((name, sid, gid, rec.get("img"), rec.get("year", 0),
                              rec.get("genre", ""), rec.get("players", "")))

            try:
                tp = root / rel.rstrip("/")
                mt = min(tp.stat().st_mtime, tp.lstat().st_mtime)
                if 946684800 < mt <= NOW + 86400:      # 2000-01-01 .. now (skip bogus NTFS stamps)
                    newest.append((mt, name, sid, gid, rec.get("img")))
            except OSError:
                pass

        games.sort(key=lambda r: r["name"].lower())
        (DATA_OUT / f"{sid}.json").write_text(json.dumps(games, ensure_ascii=False, separators=(",", ":")))

        # ES-DE video snaps -> home showcase index (matched to a game by ROM stem)
        vdir = MEDIA_SRC / sid / "videos"
        if vdir.is_dir():
            by_stem = {
                os.path.splitext(os.path.basename(g["file"].rstrip("/")))[0]: g
                for g in games
            }
            found = []
            for vf in sorted(vdir.iterdir()):
                if vf.suffix.lower() not in (".mp4", ".webm"):
                    continue
                g = by_stem.get(vf.stem)
                if not g or g.get("adult"):
                    continue
                found.append({
                    "sys": sid, "file": g["file"], "name": g["name"], "gid": g["id"],
                    "vid": vf.name, "img": g.get("img"), "year": g.get("year", 0),
                    "play": bool(core),
                })
            found.sort(key=lambda v: -(v["year"] or 0))
            all_videos[sid] = found              # for the popular-first pick below
            game_videos.extend(found[:14])
            if found:
                print(f"{sid:16} {'':6}  videos={len(found)}")

        # era-spanning box-art gallery: a spread of covers from every system
        arted = [g for g in games if g.get("img") and not g.get("adult")]
        if arted:
            step = max(1, len(arted) // 9)
            for g in arted[::step][:9]:
                art_gallery.append({
                    "sys": sid, "file": g["file"], "name": g["name"], "gid": g["id"],
                    "img": g["img"], "year": g.get("year", 0), "play": bool(core),
                })

        # logo (wordmark) + photo (actual hardware)
        logo_src = LOGOS_SRC / f"{LOGO_ALIAS.get(sid, sid)}.webp"
        logo = None
        if logo_src.is_file():
            logo = f"media/logos/{sid}.webp"
            jobs.append((logo_src, MEDIA_OUT / "logos" / f"{sid}.webp", LOGO_W))
        photo = None
        psrc = console_photo_src(sid)
        if psrc:
            photo = f"media/consoles/{sid}.webp"
            jobs.append((psrc, MEDIA_OUT / "consoles" / f"{sid}.webp", PHOTO_W))

        bios = BIOS.get(sid) if core else None
        if bios and not (BIOS_SRC / bios).is_file():
            bios = None
        systems_index.append({
            "id": sid,
            "name": SYSTEM_NAMES.get(sid, sid.replace("-", " ").title()),
            "count": len(games),
            "withArt": with_art,
            "logo": logo,
            "photo": photo,
            "playable": bool(core),
            "core": core,
            "bios": bios,
            # per-game emulators besides "core" (RV-16), for the app's offline core download
            **({"extraCores": sorted(c for c in extra_cores if c != core and EMU_LIBRETRO_DEFAULT.get(core) != c)}
               if extra_cores else {}),
            "genres": sorted(genres, key=lambda k: -genres[k])[:12],
            **({"why": LIBRARY_ONLY_WHY[sid]} if not core and sid in LIBRARY_ONLY_WHY else {}),
        })
        print(f"{sid:16} {len(games):6}  art={with_art:<5} {'PLAY' if core else ''}"
              + (f"  arcade: {arcade_hidden} sets folded/hidden" if arcade_hidden else ""))

    print(f"adult-marked games (kept out of random picks and shared shelves): {adult_count}")
    systems_index.sort(key=lambda s: s["name"])
    total = sum(s["count"] for s in systems_index)
    search_rows.sort(key=lambda r: r[0].lower())
    (DATA_OUT / "systems.json").write_text(json.dumps(
        {"systems": systems_index, "total": total}, ensure_ascii=False, separators=(",", ":")))
    (DATA_OUT / "search.json").write_text(json.dumps(search_rows, ensure_ascii=False, separators=(",", ":")))
    game_videos.sort(key=lambda v: -(v["year"] or 0))
    game_videos = popular_first(game_videos, all_videos)
    (DATA_OUT / "gamevideos.json").write_text(json.dumps(game_videos, ensure_ascii=False, separators=(",", ":")))
    art_gallery.sort(key=lambda g: (SYS_ERA.get(g["sys"], 1995), g["year"] or 0, g["name"].lower()))
    (DATA_OUT / "artgallery.json").write_text(json.dumps(art_gallery, ensure_ascii=False, separators=(",", ":")))
    print(f"game videos: {len(game_videos)} across {len({v['sys'] for v in game_videos})} systems"
          f" · art gallery: {len(art_gallery)}")

    write_discovery(all_games, newest)
    write_spotlight(all_games)
    write_trending(game_index)

    print(f"\n{len(jobs)} images -> webp ...")
    ok = 0
    with ThreadPoolExecutor(max_workers=os.cpu_count() or 4) as ex:
        for r in ex.map(lambda j: convert(*j), jobs):
            ok += bool(r)
    size = sum(f.stat().st_size for f in OUT.rglob("*") if f.is_file())
    print(f"  {ok}/{len(jobs)} converted")
    missing = drop_missing_local_art(DATA_OUT, OUT)
    if missing:
        print(f"  dropped {len(missing)} cover path(s) whose file was not written")
    # knock the light background out of console photos so tiles aren't white-boxed
    if _PIL:
        for f in (MEDIA_OUT / "consoles").glob("*.webp"):
            finish_console_photo(f.stem, f, f)
    print(f"\n{total:,} games / {len(systems_index)} systems · docs/ is {size/1024/1024:.1f} MB")


if __name__ == "__main__":
    if "--refresh-photos" in sys.argv:
        wanted = [arg for arg in sys.argv[1:] if not arg.startswith("--")]
        refresh_console_photos(set(wanted) if wanted else None)
    else:
        main()
