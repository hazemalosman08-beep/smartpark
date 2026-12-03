"""UAV-OBB (YOLO-OBB labels) -> COCO detection JSON for training D-FINE.

    python -m tools.aerialcars.convert <uav_obb_root> <out_dir>

UAV-OBB (Ahmad, Fengjun, Bibi, Slaman Pathan, 2026; Mendeley Data,
doi:10.17632/6snrjwcpkh.4) - drone photos looking straight down at city
roads, 46,807 vehicles as rotated boxes. Licence: CC BY 4.0 (to be confirmed
on the dataset page before training; the credit must be shown).

YOLO-OBB label line: "class x1 y1 x2 y2 x3 y3 x4 y4" (corners, 0-1 of the
picture). D-FINE trains on upright boxes: each vehicle becomes the box around
its corners. Every vehicle class is one class, "vehicle": the app only needs
to know where cars are, not which kind.
"""
from __future__ import annotations

import glob
import json
import os
import sys


def obb_line_to_box(line, w, h):
    """'cls x1 y1 ... x4 y4' (0-1) -> [x, y, bw, bh] in pixels, or None."""
    parts = line.split()
    if len(parts) != 9:
        return None
    xs = [float(v) * w for v in parts[1::2]]
    ys = [float(v) * h for v in parts[2::2]]
    x0, y0, x1, y1 = max(0.0, min(xs)), max(0.0, min(ys)), min(float(w), max(xs)), min(float(h), max(ys))
    if x1 - x0 < 2 or y1 - y0 < 2:
        return None
    return [round(x0, 2), round(y0, 2), round(x1 - x0, 2), round(y1 - y0, 2)]


def find_split(root, split):
    """Images and labels of a split ('train', 'val'/'valid', 'test'), whatever the folder layout."""
    names = [split] + (["valid", "validation"] if split == "val" else [])
    for name in names:
        for img_dir in (os.path.join(root, "images", name), os.path.join(root, name, "images")):
            lab_dir = img_dir.replace(os.sep + "images", os.sep + "labels")
            if os.path.isdir(img_dir) and os.path.isdir(lab_dir):
                return img_dir, lab_dir
    return None, None


def convert_split(root, split, out_dir):
    from PIL import Image
    img_dir, lab_dir = find_split(root, split)
    if not img_dir:
        return None
    images, anns = [], []
    for i, path in enumerate(sorted(glob.glob(os.path.join(img_dir, "*")))):
        if not path.lower().endswith((".jpg", ".jpeg", ".png")):
            continue
        w, h = Image.open(path).size
        images.append({"id": i, "file_name": os.path.abspath(path), "width": w, "height": h})
        lab = os.path.join(lab_dir, os.path.splitext(os.path.basename(path))[0] + ".txt")
        if not os.path.exists(lab):
            continue
        for line in open(lab):
            box = obb_line_to_box(line, w, h)
            if box:
                anns.append({"id": len(anns), "image_id": i, "category_id": 0, "bbox": box, "area": box[2] * box[3], "iscrowd": 0})
    doc = {"images": images, "annotations": anns, "categories": [{"id": 0, "name": "vehicle"}],
           "info": {"description": "UAV-OBB (CC BY 4.0), rotated boxes as upright boxes, one class"}}
    os.makedirs(out_dir, exist_ok=True)
    with open(os.path.join(out_dir, f"{split}.json"), "w") as f:
        json.dump(doc, f)
    return len(images), len(anns)


def main(argv=None):
    root, out = (argv or sys.argv[1:])[:2]
    for split in ("train", "val", "test"):
        r = convert_split(root, split, out)
        print(split, "not found" if r is None else f"{r[0]} pictures, {r[1]} vehicles")


if __name__ == "__main__":
    main()
