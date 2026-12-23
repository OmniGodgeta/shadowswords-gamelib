#!/usr/bin/env python3
"""RV-33: download the libretro cheat database and unpack it for RetroVerse
(~/.local/share/ssw-arcade/cheats, read by GET /cheats) and for desktop
RetroArch (~/.config/retroarch/cheats). Codes only, no game data.
Run again to refresh. Then restart arcade-server (it caches the file lists)."""
import io, os, sys, urllib.request, zipfile

URL = "https://buildbot.libretro.com/assets/frontend/cheats.zip"
DESTS = [os.path.expanduser("~/.local/share/ssw-arcade/cheats"), os.path.expanduser("~/.config/retroarch/cheats")]

def main():
    print("downloading", URL)
    with urllib.request.urlopen(URL, timeout=120) as r:
        z = zipfile.ZipFile(io.BytesIO(r.read()))
    for dest in DESTS:
        dest = os.path.realpath(dest); n = 0
        for i in z.infolist():
            if i.is_dir() or not i.filename.endswith(".cht"):
                continue
            out = os.path.realpath(os.path.join(dest, i.filename))
            if not out.startswith(dest + os.sep):   # no paths outside the folder
                continue
            os.makedirs(os.path.dirname(out), exist_ok=True)
            with z.open(i) as src, open(out, "wb") as f:
                f.write(src.read())
            n += 1
        print(dest, n, "cheat files")

if __name__ == "__main__":
    sys.exit(main())
