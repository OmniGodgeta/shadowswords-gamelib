"""Report whether catalog art references resolve locally or remotely."""
import json
from pathlib import Path
from urllib.parse import urlparse


def build_report(site: Path) -> dict:
    site = Path(site).resolve()
    index = json.loads((site / 'data/systems.json').read_text())
    systems = []
    totals = {'games': 0, 'local': 0, 'remote': 0, 'broken': 0, 'missing': 0}
    for system in index['systems']:
        rows = json.loads((site / 'data' / f"{system['id']}.json").read_text())
        counts = {'games': len(rows), 'local': 0, 'remote': 0, 'broken': 0, 'missing': 0}
        gaps = []
        for row in rows:
            image = row.get('img')
            if not image:
                category = 'missing'
                gaps.append({'id': row.get('id'), 'name': row.get('name'), 'file': row.get('file')})
            else:
                parsed = urlparse(image)
                if parsed.scheme in ('http', 'https') and parsed.netloc:
                    category = 'remote'
                else:
                    path = (site / image.lstrip('/')).resolve()
                    category = 'local' if path.is_relative_to(site) and path.is_file() else 'broken'
                    if category == 'broken':
                        gaps.append({'id': row.get('id'), 'name': row.get('name'), 'file': row.get('file'), 'img': image})
            counts[category] += 1
        covered = counts['local'] + counts['remote']
        systems.append({'id': system['id'], 'name': system.get('name', system['id']),
                        'playable': bool(system.get('playable')), 'coveragePercent': round(100 * covered / len(rows), 1) if rows else 100.0,
                        **counts, 'gaps': gaps})
        for key in totals:
            totals[key] += counts[key]
    systems.sort(key=lambda item: (-item['missing'] - item['broken'], item['id']))
    return {'totals': totals, 'systems': systems}
