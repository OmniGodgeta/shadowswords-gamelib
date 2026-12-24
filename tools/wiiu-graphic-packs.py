#!/usr/bin/env python3
"""Print a Cemu settings.xml <GraphicPack> block enabling 1920x1080 in every
resolution graphic pack under GRAPHICPACKS_DIR (RV-09 Wii U, 2026-12-24).
Usage: python3 -I tools/wiiu-graphic-packs.py ".../graphicPacks" > block.xml
"""
import os, re, sys
root = sys.argv[1]  # graphicPacks dir
out = []
for dp, dn, fn in os.walk(os.path.join(root, "downloadedGraphicPacks")):
    if "rules.txt" not in fn: continue
    p = os.path.join(dp, "rules.txt")
    txt = open(p, encoding="utf-8", errors="replace").read()
    pick = None
    for block in txt.split("[Preset]")[1:]:
        m = re.search(r"^name\s*=\s*(.+?)\s*$", block, re.M)
        c = re.search(r"^category\s*=\s*(.+?)\s*$", block, re.M)
        if not m: continue
        cat = c.group(1) if c else ""
        if cat in ("TV Resolution", "Resolution", "") and re.match(r"1920x1080", m.group(1)):
            pick = (cat, m.group(1)); break
    if not pick: continue
    rel = os.path.relpath(p, os.path.dirname(root)).replace(os.sep, "/")
    out.append((rel, pick))
xml = ["    <GraphicPack>"]
for rel, (cat, name) in sorted(out):
    esc = lambda s: s.replace("&", "&amp;").replace("<", "&lt;").replace('"', "&quot;")
    xml += [f'        <Entry filename="{esc(rel)}">', f"            <Preset>", *( [f"                <category>{esc(cat)}</category>"] if cat else [] ), f"                <preset>{esc(name)}</preset>", "            </Preset>", "        </Entry>"]
xml.append("    </GraphicPack>")
print("\n".join(xml))
print(len(out), file=sys.stderr)
