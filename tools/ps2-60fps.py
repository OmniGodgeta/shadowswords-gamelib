#!/usr/bin/env python3
"""Write PCSX2 per-game settings that turn on the built-in "60 FPS" patch
(PCSX2's community patches.zip) for every game that has one (2026-12-24).

Usage: python3 -I tools/ps2-60fps.py PATCHES_DIR OUT_DIR
  PATCHES_DIR: patches.zip from /opt/pcsx2-extracted/usr/bin/resources, unzipped
  OUT_DIR:     goes to selkies-ps2 /home/ubuntu/.config/PCSX2/gamesettings
A patch whose description says it "might need EE Overclock" gets that
overclock for that game only (130% -> EECycleRate 1, 180% -> 2).
"""
import os, re, sys
src, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
cnt = {0: 0, 1: 0, 2: 0}
for f in sorted(os.listdir(src)):
    m = re.match(r"([A-Z]{4}-\d{5})_([0-9A-F]{8})\.pnach", f)
    if not m:
        continue
    t = open(os.path.join(src, f), encoding="utf-8", errors="replace").read()
    b = [x for x in re.split(r"^(?=\[)", t, flags=re.M) if re.match(r"\[60 ?FPS\]\s*$", x.split("\n")[0], re.I)]
    if not b:
        continue
    name = b[0].split("\n")[0].strip()[1:-1]
    desc = " ".join(re.findall(r"^(?:description|comment)\s*=(.*)$", b[0], re.M | re.I))
    rate = 0
    if re.search(r"overclock|ee ?cycle", desc, re.I):
        rate = 2 if re.search(r"180|300", desc) else 1
    cnt[rate] += 1
    s = f"[Patches]\nEnable = {name}\n"
    if rate:
        s += f"\n[EmuCore/Speedhacks]\nEECycleRate = {rate}\n"
    open(os.path.join(out, f"{m.group(1)}_{m.group(2)}.ini"), "w").write(s)
print(f"{sum(cnt.values())} games: {cnt[0]} plain, {cnt[1]} at 130 %, {cnt[2]} at 180 %")
