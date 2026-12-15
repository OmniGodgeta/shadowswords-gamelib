import importlib.util
import unittest
from pathlib import Path

path = Path(__file__).parents[1] / "server/selkies-rpcs3/graphics-lbp.py"
spec = importlib.util.spec_from_file_location("graphics_lbp", path)
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)


class GraphicsProfileTest(unittest.TestCase):
    def test_raises_only_the_two_picture_settings(self):
        source = "Video:\n  Renderer: Vulkan\n  Resolution Scale: 100\n  Anisotropic Filter Override: 0\nAudio:\n  Renderer: FAudio\n"
        out = mod.enhance(source)
        self.assertIn(mod.MARKER, out)
        self.assertIn("Resolution Scale: 150\n", out)
        self.assertIn("Anisotropic Filter Override: 16\n", out)
        self.assertIn("Renderer: Vulkan\n", out)
        self.assertIn("Renderer: FAudio\n", out)
        self.assertEqual(out, mod.enhance(out))

    def test_refuses_an_unexpected_scale(self):
        with self.assertRaises(ValueError):
            mod.enhance("  Resolution Scale: 200\n  Anisotropic Filter Override: 0\n")


if __name__ == "__main__":
    unittest.main()
