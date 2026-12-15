"""Console photo picker: one hardware subject, not a montage."""
import unittest
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import build


class BestHardwarePhoto(unittest.TestCase):
    def test_ps3_prefers_one_console_over_the_montage(self):
        names = [
            "File:PS3 consoles montage HQ.png",
            "File:Sony-PlayStation-3-CECHA01-Console-BR.jpg",
            "File:XMB of PS3.jpg",
        ]
        self.assertEqual(
            build.best_hardware_photo(names, "PlayStation 3"),
            "File:Sony-PlayStation-3-CECHA01-Console-BR.jpg",
        )

    def test_wii_does_not_pick_the_wii_u(self):
        names = [
            "File:Wii U Console and Gamepad.png",
            "File:Wii-Console.png",
        ]
        self.assertEqual(
            build.best_hardware_photo(names, "Wii"),
            "File:Wii-Console.png",
        )

    def test_controller_only_loses_to_a_console_set(self):
        names = [
            "File:Nintendo-Super-NES-Controller.jpg",
            "File:SNES-Mod1-Console-Set.png",
        ]
        self.assertEqual(
            build.best_hardware_photo(names, "Super Nintendo Entertainment System"),
            "File:SNES-Mod1-Console-Set.png",
        )

    def test_32x_does_not_pick_a_saturn(self):
        names = [
            "File:Sega-Saturn-JP-Mk1-Console-Set.jpg",
            "File:Sega-Genesis-Model2-32X.jpg",
        ]
        self.assertEqual(
            build.best_hardware_photo(names, "32X"),
            "File:Sega-Genesis-Model2-32X.jpg",
        )

    def test_a_cut_out_border_is_not_flooded(self):
        from PIL import Image
        image = Image.new("RGBA", (24, 24), (255, 255, 255, 0))
        image.putpixel((12, 12), (250, 250, 250, 255))
        path = Path("/tmp/retroverse-cutout-border.png")
        image.save(path)
        self.assertTrue(build.border_is_transparent(path))

    def test_pale_blue_backdrop_keeps_a_gray_keyboard(self):
        from PIL import Image
        path = Path("/tmp/retroverse-archimedes-blue.png")
        image = Image.new("RGBA", (30, 30), (185, 210, 215, 255))
        for y in range(8, 22):
            for x in range(8, 22):
                image.putpixel((x, y), (192, 192, 193, 255))
        image.save(path)
        build.strip_light_bg(path, pred=build.pale_blue_backdrop)
        kept = Image.open(path)
        self.assertEqual(kept.getpixel((4, 4))[3], 0)
        self.assertEqual(kept.getpixel((14, 14))[3], 255)

    def test_teal_cutout_is_not_eaten(self):
        from PIL import Image
        path = Path("/tmp/retroverse-pico-cutout.png")
        image = Image.new("RGBA", (40, 40), (0, 0, 0, 0))
        for y in range(8, 32):
            for x in range(8, 32):
                image.putpixel((x, y), (80, 200, 190, 255))
        image.save(path)
        build.strip_light_bg(path)
        kept = Image.open(path).getpixel((20, 20))
        self.assertEqual(kept[3], 255)

    def test_forced_photos_are_one_machine(self):
        self.assertEqual(build.PHOTO_FORCE["ps3"], "File:PS3-Fat-Console-Set.jpg")
        self.assertEqual(build.PHOTO_FORCE["atari2600"], "File:Atari-2600-Wood-4Sw-Set.png")
        self.assertEqual(build.PHOTO_FORCE["amstradcpc"], "File:Amstrad CPC464.jpg")
        self.assertEqual(build.PHOTO_FORCE["apple2"], "File:Apple II Plus.jpg")
        self.assertEqual(build.PHOTO_FORCE["ps5"], "File:PlayStation 5 and DualSense with transparent background.png")
        self.assertEqual(build.PHOTO_FORCE["mame"], "File:Borne arcade Pacman.png")
        self.assertEqual(build.PHOTO_FORCE["cps1"], "File:Street Fighter II arcade machine.jpg")
        self.assertIn("cps1", build.PHOTO_SCENE)
        self.assertEqual(build.PHOTO_FORCE["naomi"], "File:Sega F355 Challenge.jpg")
        self.assertEqual(build.PHOTO_FORCE["atomiswave"], "File:Atomiswave.jpg")
        self.assertEqual(build.PHOTO_FORCE["model2"], "File:Sega Rally Twin - Japanese Cabinet.jpg")
        self.assertEqual(build.PHOTO_FORCE["model3"], "File:Daytona USA 2.jpg")
        self.assertEqual(build.PHOTO_FORCE["bbcmicro"], "File:BBC Micro Front Restored.jpg")
        self.assertEqual(build.PHOTO_FORCE["electron"], "File:Acorn Electron 4x3.jpg")
        self.assertEqual(build.PHOTO_FORCE["dos"], "File:IBM PC 5150.jpg")
        self.assertEqual(build.PHOTO_FORCE["psx"], "File:PlayStation-SCPH-1000-with-Controller.png")
        self.assertEqual(build.PHOTO_FORCE["dreamcast"], "File:Dreamcast-Console-Set.png")
        self.assertEqual(build.PHOTO_FORCE["nds"], "File:Nintendo-DS-Fat-Blue.jpg")
        self.assertEqual(build.PHOTO_FORCE["moto"], "File:Thomson MO5-CnAM 437370-IMG 5380-white.jpg")
        self.assertEqual(build.PHOTO_FORCE["gamecom"], "File:Tiger-Game-Com-FL.jpg")
        self.assertEqual(build.PHOTO_FORCE["oric"], "File:Oric Atmos-CnAM 43734-IMG 5382-white.jpg")
        self.assertEqual(build.PHOTO_FORCE["switch"], "File:Nintendo-Switch-Console-Docked-wJoyConRB.jpg")
        self.assertEqual(build.PHOTO_FORCE["amiga500"], "File:Amiga 500 Plus (white background).jpg")
        self.assertEqual(build.PHOTO_FORCE["atarist"], "File:Atari 1040STf.jpg")
        self.assertEqual(build.PHOTO_FORCE["neogeocd"], "File:Neo-Geo-CD-FrontLoader-wController-FL.png")
        self.assertEqual(build.PHOTO_FORCE["pcecd"], "File:PC Engine Duo-RXFreeBG.png")
        self.assertEqual(build.PHOTO_FORCE["tg-cd"], "File:TurboDuo-Console-Set.png")
        self.assertEqual(build.PHOTO_FORCE["ps2"], "File:PS2-Fat-Console-Set.png")
        self.assertEqual(build.PHOTO_FORCE["wiiu"], "File:Wii U Console and Gamepad.png")
        self.assertEqual(build.PHOTO_FORCE["xbox"], "File:Xbox-Console-wDuke-L.png")
        self.assertEqual(build.PHOTO_FORCE["gbc"], "File:Nintendo-Game-Boy-Color-FL.png")
        self.assertEqual(build.PHOTO_FORCE["coco"], "File:TRS-80 Color Computer 1 front right.jpg")
        self.assertEqual(build.PHOTO_FORCE["atari5200"], "File:Atari-5200-4-Port-wController-L.jpg")
        self.assertEqual(build.PHOTO_FORCE["channelf"], "File:Fairchild-Channel-F.jpg")
        self.assertEqual(build.PHOTO_FORCE["colecovision"], "File:ColecoVision-wController-L.jpg")
        self.assertEqual(build.PHOTO_FORCE["arcadia"], "File:Emerson-Arcadia-2001.jpg")
        self.assertEqual(build.PHOTO_FORCE["scv"], "File:Super-Cassette-Vision-Console-L.jpg")
        self.assertEqual(build.PHOTO_FORCE["supervision"], "File:Watara-Supervision-Tilted.jpg")
        self.assertEqual(build.PHOTO_FORCE["casloopy"], "File:Casio-Loopy-Console-Set.jpg")
        self.assertEqual(build.PHOTO_FORCE["pv1000"], "File:Casio-PV1000-Console-Set.jpg")
        self.assertEqual(build.PHOTO_FORCE["studio2"], "File:RCA-Studio-II-FL.jpg")
        self.assertEqual(build.PHOTO_FORCE["supracan"], "File:Super-ACan-Console-set-h.jpg")
        self.assertEqual(build.PHOTO_FORCE["advision"], "File:Entex-AdventureVision.jpg")
        self.assertEqual(build.PHOTO_FORCE["gmaster"], "File:Game-master-console-image.png")

    def test_nothing_qualifying_stays_empty(self):
        self.assertIsNone(build.best_hardware_photo(
            ["File:Some CPU diagram.svg", "File:Logo.svg"], "Game Boy"))


if __name__ == "__main__":
    unittest.main()
