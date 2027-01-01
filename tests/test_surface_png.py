"""Run `python -B tests/test_surface_png.py` with Python 3.10+, Pillow and Node 20+.

The launcher reads the checkout as its site. Only its pinned resvg archive
needs network access. Pillow is used only to check the exported pixels.
"""
import importlib.util
import json
import tempfile
import unittest
from functools import cache
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("launcher", ROOT / "public_assets/agent/compose-online.py")
launcher = importlib.util.module_from_spec(spec)
spec.loader.exec_module(launcher)
launcher.BASE_URL = ROOT.as_uri() + "/"
launcher.fetch = cache(launcher.fetch)


class SurfacePngTest(unittest.TestCase):
    def export(self, width, height, density, scale=1.68, mode="surface"):
        with tempfile.TemporaryDirectory() as directory:
            recipe = Path(directory) / "design.json"
            recipe.write_text(json.dumps({
                "motifs": [{"id": "sekka.page-111.row-2.column-1", "style": "clean"}],
                "palette": "edo_classic_indigo",
                "canvas": {"width": width, "height": height},
                "pattern": {"scale": scale, "density": density},
            }), encoding="utf-8")
            output = Path(directory) / "pattern.png"
            args = launcher.parse_args(["--spec", str(recipe), str(output), "--mode", mode])
            result = launcher.run(args)
            with Image.open(output) as image:
                receipt = json.loads(Path(result["receipt_path"]).read_text(encoding="utf-8"))
                self.assertEqual(json.loads(image.text["Sekka Recipe"]), receipt)
                self.assertTrue(any(lo != hi for lo, hi in image.getextrema()))
                return image.copy()

    def test_surface_matches_visible_tile_pixels(self):
        for density, width, height in [(0.5, 1008, 320), (1, 1008, 320), (0.5, 3072, 320), (0.5, 320, 3072)]:
            with self.subTest(density=density, width=width, height=height):
                surface = self.export(width, height, density)
                self.assertEqual(surface.size, (width, height))
                tile = self.export(width, height, density, mode="tile")
                # Integer periods let us check both sides of seams without resampling.
                for y in range(0, height, tile.height):
                    for x in range(0, width, tile.width):
                        w, h = min(width - x, tile.width), min(height - y, tile.height)
                        self.assertEqual(surface.crop((x, y, x + w, y + h)), tile.crop((0, 0, w, h)))

    def test_large_motifs_on_a_narrow_strip(self):
        # A neighboring symbol's bounding circle reaches the strip but its ink does not.
        strip = self.export(64, 1008, density=0.5, scale=2)
        self.assertEqual(strip.size, (64, 1008))


if __name__ == "__main__":
    unittest.main()
