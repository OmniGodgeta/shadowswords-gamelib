"""Exact, curated release artwork shared by builds and targeted catalog refreshes."""
import json
import re
from pathlib import Path


def load_art_overrides(site):
    site = Path(site)
    manifest = site.parent / 'stream-art.json'
    if not manifest.exists():
        return {}
    records = json.loads(manifest.read_text())['records']
    result = {}
    for record in records:
        image = record.get('img', '')
        if not re.fullmatch(r'assets/stream-covers/[a-z0-9]+/[a-z0-9-]+\.webp', image):
            continue
        if not (site / image).is_file():
            continue
        for file in [record['file'], *record.get('catalogFiles', [])]:
            result[(record['sys'], file)] = record
    return result


def xbox360_releases(root, overrides):
    """Prepared disc images only: no archives, DVD descriptors or extracted assets."""
    import unicodedata
    root = Path(root)
    curated = {file: row for (system, file), row in overrides.items()
               if system == 'xbox360' and file == row['file'] and (root / file).is_file()}
    names = set()
    result = []
    # Curated releases first, retaining separately numbered discs.
    for file, row in curated.items():
        names.add(re.sub(r'[^a-z0-9]', '', row['name'].lower()))
        result.append(file)
    for image in sorted(root.rglob('*')):
        rel = image.relative_to(root)
        if image.suffix.lower() != '.iso' or any(p.startswith('.') for p in rel.parts):
            continue
        if str(rel) in curated:
            continue
        name = rel.parts[0] if len(rel.parts) > 1 else image.stem
        name = re.sub(r'\[[^\]]*\]|\{[^}]*\}', '', name)
        name = re.sub(r'\b(XBOX\s*360|RF|PAL|NTSC|MULTI\d*|COMPLEX|iMARS)\b', '', name, flags=re.I)
        key = re.sub(r'[^a-z0-9]', '', unicodedata.normalize('NFKD', name).lower())
        if key not in names:
            names.add(key)
            result.append(str(rel))
    return sorted(result)


def ps3_releases(root):
    """Prepared disc folders only, identified from their own PARAM.SFO."""
    import struct
    root = Path(root)
    found, serials = [], set()
    for sfo in sorted(root.glob('**/PS3_GAME/PARAM.SFO')):
        game = sfo.parent.parent
        if not (game / 'PS3_GAME/USRDIR/EBOOT.BIN').is_file():
            continue
        try:
            b = sfo.read_bytes()
            if len(b) > 2 * 1024 * 1024 or b[:4] != b'\0PSF':
                continue
            keys, data, count = struct.unpack_from('<III', b, 8)
            values = {}
            if count > 256: continue
            for i in range(count):
                p = 20 + i * 16
                key, kind, size, _, offset = struct.unpack_from('<HHIII', b, p)
                if kind != 0x0204: continue
                k = b[keys + key:].split(b'\0')[0].decode('utf8')
                values[k] = b[data + offset:data + offset + size].split(b'\0')[0].decode('utf8')
            serial = values.get('TITLE_ID')
            if values.get('CATEGORY') != 'DG' or not serial or serial in serials:
                continue
            serials.add(serial)
            found.append(str(game.relative_to(root)))
        except (OSError, ValueError, UnicodeError, struct.error):
            continue
    return found
