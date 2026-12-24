#!/usr/bin/env python3
"""Enable Dolphin's built-in 60 FPS / 60 Hz codes per game (2026-12-24).
Usage: python3 -I tools/dolphin-60fps.py SYS_GAMESETTINGS OUT_DIR
  SYS_GAMESETTINGS: /opt/AppDir/share/dolphin-emu/sys/GameSettings (selkies-dolphin)
  OUT_DIR: goes to ~/.local/share/dolphin-emu/GameSettings; Gecko/AR codes
  also need [Core] EnableCheats = True in Dolphin.ini.
"""
import os, re, sys
src, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
SEC = {"OnFrame": "OnFrame_Enabled", "ActionReplay": "ActionReplay_Enabled", "Gecko": "Gecko_Enabled"}
n = cheats = 0
for f in sorted(os.listdir(src)):
    t = open(os.path.join(src, f), encoding="utf-8", errors="replace").read()
    picks = {}
    sec = None
    for line in t.splitlines():
        m = re.match(r"^\[(\w+)\]", line)
        if m: sec = m.group(1); continue
        if sec in SEC and line.startswith("$") and re.search(r"60 ?(fps|hz)", line, re.I) and not re.search(r"aspect|slow", line, re.I):
            picks.setdefault(SEC[sec], []).append(line.strip())
    if not picks: continue
    n += 1
    if set(picks) - {"OnFrame_Enabled"}: cheats += 1
    body = "".join(f"[{k}]\n" + "".join(f"{c}\n" for c in v) for k, v in picks.items())
    open(os.path.join(out, f), "w").write(body)
print(n, "games;", cheats, "need cheats on")
