#!/usr/bin/env python3
"""Apply curated exact matches without rebuilding other systems or downloading."""
import json
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from catalog_art import load_art_overrides, xbox360_releases
root = Path(__file__).resolve().parents[1]
site = root / 'docs'
overrides = load_art_overrides(site)
changed = {}
for system in sorted({key[0] for key in overrides}):
    path = site / 'data' / (system + '.json')
    games = json.loads(path.read_text())
    if system == 'xbox360':
        import hashlib
        old = {g['file']: g for g in games}
        prepared = []
        for file in xbox360_releases(Path.home() / 'Games/roms/xbox360', overrides):
            record = overrides.get((system, file), {})
            previous = next((old[f] for f in [file, *record.get('catalogFiles', [])] if f in old), {})
            prepared.append({**previous, 'id': previous.get('id') or 'release-' + hashlib.sha256(file.encode()).hexdigest()[:16],
                             'file': file, 'name': record.get('name', Path(file).stem)})
        games = prepared
    for game in games:
        record = overrides.get((system, game['file']))
        if record:
            game.update(img=record['img'], name=record['name'])
            changed[(system, game['id'])] = game
    path.write_text(json.dumps(games, ensure_ascii=False, separators=(',', ':')))
search_path = site / 'data/search.json'
search = json.loads(search_path.read_text())
search = [row for row in search if row[1] != 'xbox360']
for (system, gid), game in changed.items():
    if system == 'xbox360':
        search.append([game['name'], system, gid, game.get('year', 0), int(bool(game.get('img')))])
for row in search:
    if (game := changed.get((row[1], row[2]))):
        row[0], row[4] = game['name'], 1
search_path.write_text(json.dumps(search, ensure_ascii=False, separators=(',', ':')))
print(f'Updated {len(changed)} exact legacy catalog matches; {len(overrides)} release/descriptor mappings available.')

index_path = site / 'data/systems.json'
index = json.loads(index_path.read_text())
for system in index['systems']:
    if system['id'] not in {key[0] for key in overrides}: continue
    games = json.loads((site / 'data' / (system['id'] + '.json')).read_text())
    index['total'] += len(games) - system['count']
    system.update(count=len(games), withArt=sum(bool(g.get('img')) for g in games))
index_path.write_text(json.dumps(index, ensure_ascii=False, separators=(',', ':')))
