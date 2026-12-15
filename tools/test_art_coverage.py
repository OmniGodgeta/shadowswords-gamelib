import json
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from art_coverage import build_report
import build


class ArtCoverageTests(unittest.TestCase):
    def test_counts_resolved_local_remote_broken_and_missing_art(self):
        with tempfile.TemporaryDirectory() as temp:
            site = Path(temp)
            (site / 'data').mkdir()
            (site / 'media/test').mkdir(parents=True)
            (site / 'media/test/cover.webp').write_bytes(b'cover')
            (site / 'data/systems.json').write_text(json.dumps({'systems': [{'id': 'test', 'name': 'Test', 'playable': True}]}))
            rows = [
                {'id': 'local', 'img': 'media/test/cover.webp'},
                {'id': 'remote', 'img': 'https://example.test/cover.webp'},
                {'id': 'broken', 'img': 'media/test/missing.webp'},
                {'id': 'none'},
            ]
            (site / 'data/test.json').write_text(json.dumps(rows))
            report = build_report(site)
            self.assertEqual(report['totals'], {'games': 4, 'local': 1, 'remote': 1, 'broken': 1, 'missing': 1})
            self.assertEqual(report['systems'][0]['coveragePercent'], 50.0)
            self.assertTrue(report['systems'][0]['playable'])
            self.assertEqual([row['id'] for row in report['systems'][0]['gaps']], ['broken', 'none'])

    def test_a_missing_local_cover_is_not_published(self):
        with tempfile.TemporaryDirectory() as temp:
            site = Path(temp)
            (site / 'data').mkdir()
            (site / 'media/archimedes').mkdir(parents=True)
            (site / 'media/archimedes/kept.webp').write_bytes(b'cover')
            (site / 'data/archimedes.json').write_text(json.dumps([
                {'id': 'kept', 'name': 'Kept', 'file': 'kept.adf', 'img': 'media/archimedes/kept.webp'},
                {'id': 'gone', 'name': 'Gone', 'file': 'gone.adf', 'img': 'media/archimedes/gone.webp'},
                {'id': 'remote', 'name': 'Remote', 'file': 'remote.adf', 'img': 'https://example.test/cover.webp'},
            ], separators=(',', ':')))
            (site / 'data/systems.json').write_text(json.dumps({
                'systems': [{'id': 'archimedes', 'withArt': 3}], 'total': 3,
            }, separators=(',', ':')))
            (site / 'data/search.json').write_text(json.dumps([
                ['Kept', 'archimedes', 'kept', 1990, 1],
                ['Gone', 'archimedes', 'gone', 1992, 1],
                ['Remote', 'archimedes', 'remote', 1991, 1],
            ], separators=(',', ':')))
            cleared = build.drop_missing_local_art(site / 'data', site)
            self.assertEqual(cleared, {('archimedes', 'gone')})
            rows = json.loads((site / 'data/archimedes.json').read_text())
            self.assertEqual(rows[0]['img'], 'media/archimedes/kept.webp')
            self.assertNotIn('img', rows[1])
            self.assertTrue(rows[2]['img'].startswith('https://'))
            systems = json.loads((site / 'data/systems.json').read_text())
            self.assertEqual(systems['systems'][0]['withArt'], 2)
            search = json.loads((site / 'data/search.json').read_text())
            self.assertEqual([row[4] for row in search], [1, 0, 1])


if __name__ == '__main__':
    unittest.main()
