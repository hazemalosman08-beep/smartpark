"""The overhead (satellite / aerial) space model in one command, for an
unattended run (e.g. Kaggle "Save & Run All"):

    python -m tools.spacemodel.pipeline_aerial --work /kaggle/temp/aerial --out /kaggle/working/aerial-run

Steps (each skipped when already done, so a re-run carries on):
  1. Dutch aerial photos (PDOK, CC BY 4.0) of lots whose spaces are mapped in
     OpenStreetMap (ODbL), see aerial.py;
  2. licence check, then a split BY CITY: the test cities are never trained on
     or used to choose the epoch;
  3. training in the satellite domain (every picture scaled so a space is 16
     pixels wide and blurred to satellite sharpness, like the app's imagery);
  4. the test cities scored once with the best validation weights; the model
     exported for the app (<out>/export/space-sat.onnx + .json).
"""
from __future__ import annotations

import argparse
import glob
import json
import os
import subprocess
import sys

from .aerial import CITIES, CREDIT, LICENCE

TEST_CITIES = "groningen,maastricht,almere"
VAL_CITIES = "haarlem,zwolle"


def run(*args):
    print("$", " ".join(args), flush=True)
    subprocess.run([sys.executable, "-m", *args], check=True)


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--work", required=True, help="data folder (photos and annotations)")
    ap.add_argument("--out", required=True, help="run folder (checkpoints, metrics, exported model)")
    ap.add_argument("--cities", default=",".join(CITIES))
    ap.add_argument("--test-cities", default=TEST_CITIES)
    ap.add_argument("--val-cities", default=VAL_CITIES)
    ap.add_argument("--max-lots", type=int, default=60, help="pictures per city at most")
    ap.add_argument("--size", type=int, default=384)
    ap.add_argument("--epochs", type=int, default=60)
    ap.add_argument("--batch", type=int, default=16)
    ap.add_argument("--workers", type=int, default=4)
    ap.add_argument("--lr", type=float, default=1e-3)
    ap.add_argument("--encoder", default="mobilenet_v2")
    ap.add_argument("--time-limit", type=float, default=0, help="hours of training before stopping to test and export")
    a = ap.parse_args(argv)
    os.makedirs(a.work, exist_ok=True)
    os.makedirs(a.out, exist_ok=True)

    # 1. Photos and spaces
    if not os.path.exists(os.path.join(a.work, ".built")):
        run("tools.spacemodel.aerial", a.work, "--cities", a.cities, "--max-lots", str(a.max_lots))
        open(os.path.join(a.work, ".built"), "w").close()

    # 2. Licence check and split by city
    bad = [os.path.basename(f) for f in glob.glob(os.path.join(a.work, "*.json"))
           if not f.endswith("splits.json") and json.load(open(f)).get("licence") != LICENCE]
    if bad:
        raise SystemExit(f"licence not cleared for: {bad[:5]}")
    lot = lambda cs: ",".join(f"nl-{c.strip()}" for c in cs.split(",") if c.strip())
    train_cities = [c for c in a.cities.split(",") if c and c not in a.test_cities.split(",") + a.val_cities.split(",")]
    if not os.path.exists(os.path.join(a.work, "splits.json")):
        run("tools.spacemodel.split", a.work, "--val", "0", "--test", "0", "--test-lots", lot(a.test_cities),
            "--val-lots", lot(a.val_cities), "--train-lots", lot(",".join(train_cities)))

    # 3. Training (resumes after a disconnect)
    if not os.path.exists(os.path.join(a.out, "metrics.json")):
        run("tools.spacemodel.train", "--data", a.work, "--out", a.out, "--domain", "satellite", "--size", str(a.size),
            "--epochs", str(a.epochs), "--batch", str(a.batch), "--workers", str(a.workers), "--lr", str(a.lr),
            "--encoder", a.encoder, "--resume", *(["--time-limit", str(a.time_limit)] if a.time_limit else []))

    # 4. Test cities, export
    m = json.load(open(os.path.join(a.out, "metrics.json")))
    print("\nTEST CITIES (never used for training or for choosing the epoch):")
    print("  overall:", m["test"]["overall"] if m.get("test") else None)
    for city, r in (m.get("test") or {}).get("per_lot", {}).items():
        print(f"  {city:24} precision {r['precision']:.3f}  recall {r['recall']:.3f}  F1 {r['f1']:.3f}")
    run("tools.spacemodel.export", "--weights", os.path.join(a.out, "best.pt"), "--metrics", os.path.join(a.out, "metrics.json"),
        "--out", os.path.join(a.out, "export"), "--size", str(a.size), "--encoder", a.encoder, "--domain", "satellite",
        "--datasets", f"osm-nl({LICENCE})")
    print(f"\nModel for the app: {os.path.join(a.out, 'export')}/space-sat.onnx and space-sat.json")
    print("Credit to show with it:", CREDIT)


if __name__ == "__main__":
    main()
