#!/usr/bin/env python3
"""RV-15: cut every console photo out of its background with an AI model.

The hand-tuned flood fill in build.py (strip_light_bg) needs a threshold per
console and still fails on dark shells, white shells and photos taken in a
room (PS4 blotches; arcade cabinets left in the arcade). This re-cuts the
cached originals in .console-cache/ with rembg and writes the tile images in
docs/media/consoles/<sid>.webp (longest side 560 px, transparent, trimmed).

Needs rembg in its own environment (not system Python):
    uv venv ~/.cache/ssw-rembg && uv pip install --python ~/.cache/ssw-rembg/bin/python "rembg[cpu]"
Run:
    ~/.cache/ssw-rembg/bin/python tools/console-cutout.py [sid ...] [--model isnet-general-use] [--out DIR]
The model (~170 MB) downloads to ~/.u2net on first use.
"""
import argparse
import sys
from pathlib import Path

from PIL import Image, ImageFilter

REPO = Path(__file__).resolve().parent.parent
CACHE = REPO / ".console-cache"
OUT = REPO / "docs" / "media" / "consoles"
SIZE = 560
# Consoles whose tile comes from this tool (3.138). The rest keep build.py's
# flood-fill cut-out, which is as good or better on clean product shots
# (the model leaves a blob under the NES, for example). NAOMI 2 failed: its
# only photo is a board on a workbench. Run with no sids to redo this set;
# rerun after `build.py --refresh-photos`, which rewrites these tiles.
AI_CUT = ["advision", "atari5200", "atari7800", "c64", "cdtv", "channelf", "cps1", "genesis", "gx4000",
          "megadrive", "megadrivejp", "megaduck", "model2", "model3", "n64", "naomi", "odyssey2",
          "pcengine", "ps3", "ps4", "segacd", "sg-1000", "supergrafx", "supracan", "switch2",
          "videopac", "vsmile", "x68000"]
# Compared side by side 2026-12-16: the model is worse on amstradcpc (screen
# goes dark), nes (blob), ngp, pcecd (loses the console), vic20 and wii.
SKIP = set()


def cut(session, src):
    from rembg import remove
    im = Image.open(src).convert("RGB")
    if max(im.size) > 1600:
        im.thumbnail((1600, 1600), Image.LANCZOS)
    out = remove(im, session=session, post_process_mask=True)
    a = out.getchannel("A")
    # drop faint halo pixels, keep soft edges
    a = a.point(lambda v: 0 if v < 24 else v)
    out.putalpha(a)
    box = a.point(lambda v: 255 if v > 40 else 0).getbbox()
    if not box:
        return None, 0.0
    coverage = a.point(lambda v: 255 if v > 128 else 0).histogram()[255] / (a.width * a.height)
    pad = int(max(box[2] - box[0], box[3] - box[1]) * 0.03)
    box = (max(0, box[0] - pad), max(0, box[1] - pad), min(out.width, box[2] + pad), min(out.height, box[3] + pad))
    out = out.crop(box)
    out.thumbnail((SIZE, SIZE), Image.LANCZOS)
    out = out.filter(ImageFilter.UnsharpMask(radius=1.2, percent=40, threshold=2))
    return out, coverage


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("sids", nargs="*")
    ap.add_argument("--model", default="isnet-general-use")
    ap.add_argument("--out", default=str(OUT))
    args = ap.parse_args()
    from rembg import new_session
    session = new_session(args.model)
    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)
    srcs = sorted(p for p in CACHE.iterdir() if p.suffix.lower() in (".jpg", ".jpeg", ".png", ".webp"))
    for src in srcs:
        sid = src.stem
        if sid not in (args.sids or AI_CUT):
            continue
        if sid in SKIP:
            continue
        try:
            img, cov = cut(session, src)
        except Exception as e:
            print(f"  {sid:16} failed: {e}", file=sys.stderr)
            continue
        if img is None or cov < 0.02:
            print(f"  {sid:16} nothing found (coverage {cov:.3f}), kept old tile")
            continue
        img.save(out_dir / f"{sid}.webp", "WEBP", quality=88, method=6)
        print(f"  {sid:16} {img.size[0]}x{img.size[1]}  subject {cov:.0%}")


if __name__ == "__main__":
    main()
