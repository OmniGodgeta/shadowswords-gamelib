import importlib.util
from pathlib import Path
import tempfile
import unittest
import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from catalog_art import load_art_overrides, xbox360_releases
import build
from PIL import Image

class CatalogArtworkTests(unittest.TestCase):
    def test_xbox_scans_images_and_preserves_discs_without_support_files(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            for file in ['Game.iso', 'Game.dvd', 'Game.rar', 'content.fat', '._Game.iso', 'Game Disc 2.iso']:
                (root / file).touch()
            self.assertEqual(xbox360_releases(root, {}), ['Game Disc 2.iso', 'Game.iso'])

    def test_covers_beat_composites_and_corrupt_covers_are_skipped(self):
        with tempfile.TemporaryDirectory() as temp:
            previous = build.MEDIA_SRC
            self.addCleanup(setattr, build, 'MEDIA_SRC', previous)
            build.MEDIA_SRC = Path(temp)
            for kind in ['covers', 'miximages']:
                p = Path(temp) / 'xbox' / kind
                p.mkdir(parents=True)
                Image.new('RGB', (10, 15)).save(p / 'Game.png')
            cover = Path(temp) / 'xbox/covers/Game.png'
            self.assertEqual(build.find_dl_media('xbox', ['Game']), cover)
            cover.write_text('broken image')
            self.assertEqual(build.find_dl_media('xbox', ['Game']), Path(temp) / 'xbox/miximages/Game.png')

if __name__ == '__main__':
    unittest.main()
