"""Copy annotations with their pictures shrunk to a maximum side (and the
spaces scaled to match), so training reads small JPEGs instead of decoding
4000-pixel photos every time (much faster, and far less memory).

    python -m tools.spacemodel.shrink <annotations_dir> <out_dir> [--max-side 1331]
"""
from __future__ import annotations

import argparse
import os
import shutil
from concurrent.futures import ProcessPoolExecutor

from .annotation import load, save


def _one(args):
    src, dst, name, max_side = args
    a = load(os.path.join(src, name))
    img = a.load_image(src)
    k = min(1.0, max_side / max(img.size))
    if k < 1:
        img = img.resize((round(img.size[0] * k), round(img.size[1] * k)))
    rel = "img/" + os.path.splitext(name)[0] + ".jpg"
    img.save(os.path.join(dst, rel), quality=92)
    for s in a.spaces:
        s.polygon = [[x * k, y * k] for x, y in s.polygon]
    a.width, a.height = img.size
    a.image_path, a.data_url = rel, None
    save(a, os.path.join(dst, name))
    return name


def shrink(src, dst, max_side=1331, workers=4):
    os.makedirs(os.path.join(dst, "img"), exist_ok=True)
    names = [n for n in os.listdir(src) if n.endswith(".json") and n != "splits.json"]
    with ProcessPoolExecutor(workers) as ex:
        done = list(ex.map(_one, [(src, dst, n, max_side) for n in names], chunksize=8))
    if os.path.exists(os.path.join(src, "splits.json")):
        shutil.copy(os.path.join(src, "splits.json"), dst)
    return len(done)


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("src")
    ap.add_argument("dst")
    ap.add_argument("--max-side", type=int, default=1331)
    ap.add_argument("--workers", type=int, default=os.cpu_count() or 2)
    a = ap.parse_args(argv)
    print(shrink(a.src, a.dst, a.max_side, a.workers), "pictures")


if __name__ == "__main__":
    main()
