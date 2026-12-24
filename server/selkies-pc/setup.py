#!/usr/bin/env python3
"""Install the PC game session next to Big Screen's: copies session.py and
games.json to ~/.local/share/ssw-arcade/pc/ and each game's Steam cover to
docs/media/pc/<file>.jpg. No downloads, no services touched."""
import json, shutil
from pathlib import Path

here = Path(__file__).resolve().parent
dest = Path.home() / '.local/share/ssw-arcade/pc'
dest.mkdir(parents=True, exist_ok=True)
for name in ('session.py', 'games.json'):
    shutil.copy2(here / name, dest / name)
covers = here.parent.parent / 'docs/media/pc'
covers.mkdir(parents=True, exist_ok=True)
for g in json.loads((here / 'games.json').read_text())['games']:
    lib = Path.home() / f'.local/share/Steam/appcache/librarycache/{g["appid"]}'
    # Newer Steam keeps covers in hashed subfolders and sometimes only the 300x450 capsule.
    found = [p for name in ('library_600x900.jpg', 'library_capsule.jpg') for p in sorted(lib.glob(f'**/{name}'))]
    src = found[0] if found else lib / 'library_600x900.jpg'
    if src.exists():
        shutil.copy2(src, covers / f'{g["file"]}.jpg')
        print('cover', g['file'])
print('installed to', dest)
