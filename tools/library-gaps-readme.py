#!/usr/bin/env python3
"""Write README.md for the output of tools/library-gaps.py.
  python3 -I tools/library-gaps-readme.py DIR"""
import json, sys
D = sys.argv[1]
d = json.load(open(f"{D}/summary.json"))
S = d["systems"]
order = ["Nintendo", "Nintendo handhelds", "Sega", "Sony", "NEC", "SNK", "Atari", "Other consoles", "Other handhelds", "Computers"]
cons = [r for r in S if r["group"] != "Computers"]
comp = [r for r in S if r["group"] == "Computers"]
t = lambda L, k: sum(r[k] for r in L)
pct = lambda r: (100 * r["owned"] // r["official"]) if r["official"] else 100
L = ["# RetroVerse library: what's missing (consoles before PS3 / Xbox)\n",
     "Made by `tools/library-gaps.py` in the RetroVerse repo (2026-12-24). Reference lists: RetroArch's game "
     "databases on this PC (No-Intro for cartridges, Redump for discs; libretro-database 1.22.1, built 2026-07-04).\n",
     "## How to read this\n",
     "- A game counts as **owned** if any version of it is in the folder (any region, revision or disc). Names are "
     "compared without the (region)/[tag] parts, with careful partial matching for free-form names such as "
     "`ArcTheLad1.bin` or `Ratchet & Clank 2 Going Commando.iso`.",
     "- Betas, prototypes, demos, hacks, pirate copies, multicarts, translations, BIOS files and modern re-releases "
     "(Evercade, Limited Run…) are **not counted**.",
     "- Each system has a text file with one suggested release per missing game (USA first, then World, Europe, "
     "Japan), split into **Western release** and **Japan/Korea-only**.",
     "- Out of scope, as asked: PS3, Xbox, Xbox 360, Wii, Wii U, Switch, PS4/PS5, 3DS, Vita. Arcade boards (MAME, "
     "NAOMI, CPS, Neo Geo MVS…) are covered by `ARCADE-ROMSET-AUDIT.md` in the repo (693 incomplete sets).",
     "- Counts are close, not exact: the databases list some homebrew and unlicensed games without a tag; a game "
     "sold under different names in Europe and the USA can appear once per name; and a few owned games with very "
     "unusual file names may be listed as missing.\n",
     "## Totals\n",
     f"- **Consoles and handhelds:** you have **{t(cons, 'owned'):,}** of {t(cons, 'official'):,} titles. Missing "
     f"**{t(cons, 'missing'):,}**: {t(cons, 'missing_western'):,} with a Western release, "
     f"{t(cons, 'missing_japan_only'):,} Japan/Korea-only.",
     f"- **Home computers:** {t(comp, 'owned'):,} of {t(comp, 'official'):,}; missing {t(comp, 'missing'):,}. These "
     "databases are huge (TOSEC-style, with utilities and magazine disks), so they're listed separately.\n",
     "## Whole systems you don't have at all\n"]
for r in S:
    if not r["present"]:
        L.append(f"- **{r['system']}**: {r['official']:,} titles ({r['missing_western']:,} Western, "
                 f"{r['missing_japan_only']:,} Japan-only). List: `{r['list']}`")
L.append("\n## Nearly complete (easy wins)\n")
for r in sorted([r for r in cons if r["present"] and r["official"] >= 10 and 0 < r["missing"] <= 15], key=lambda r: r["missing"]):
    L.append(f"- {r['system']}: {r['missing']} missing ({pct(r)}% complete). `{r['list']}`")
L.append("\n## Biggest Western gaps\n")
for r in sorted(cons, key=lambda r: -r["missing_western"])[:10]:
    L.append(f"- {r['system']}: {r['missing_western']:,} Western titles missing (`{r['list']}`)")
L += ["\n## Every system\n",
      "| Group | System | Have | Official | Missing | Western | Japan-only | Complete | List |",
      "|---|---|---:|---:|---:|---:|---:|---:|---|"]
for g in order:
    for r in [x for x in S if x["group"] == g]:
        L.append(f"| {g} | {r['system']}{'' if r['present'] else ' (no folder)'} | {r['owned']:,} | {r['official']:,} | "
                 f"{r['missing']:,} | {r['missing_western']:,} | {r['missing_japan_only']:,} | {pct(r)}% | `{r['list']}` |")
L.append("\n## In the library, but no reference list to compare with\n")
for x in d["no_reference"]:
    L.append(f"- `{x['folder']}` ({x['files']:,} files)")
L += ["\n## Prompt for a download helper\n", "```",
      "I'm completing my retro game collection (consoles before PS3/Xbox).",
      "~/Documents/RetroVerse-library-gaps/README.md has the summary. Each",
      "<system>.txt there lists the games I'm missing, one suggested release per",
      "line (No-Intro / Redump names). Work in this order: the \"Nearly complete\"",
      "systems, then the whole missing systems (Saturn, CD-i, CD32), then the",
      "biggest Western gaps. Use only the lines under \"## Western release or no",
      "region\" unless I ask for Japan-only games. Save each file into",
      "~/Games/roms/<system>/ with the exact name from the list, then rerun",
      "python3 -I ~/Work/shadowswords-gamelib/tools/library-gaps.py and",
      "tools/library-gaps-readme.py to refresh this report, and tell me which",
      "lines you couldn't find.", "```"]
open(f"{D}/README.md", "w").write("\n".join(L) + "\n")
