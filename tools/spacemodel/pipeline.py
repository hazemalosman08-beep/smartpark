"""The whole camera-model training in one command, so it can run unattended
(e.g. Kaggle "Save & Run All", which keeps going with the browser closed):

    python -m tools.spacemodel.pipeline --work /kaggle/working/data --out /kaggle/working/run

Steps (each one is skipped when its result is already there, so running the
command again after a disconnect carries on instead of starting over):
  1. ACPDS (MIT) downloaded and converted;
  2. PKLot (CC BY 4.0, cite Almeida et al. 2015) downloaded from UFPR (or a
     copy given with --pklot) and converted, --per-view frames per camera;
  3. licence check, then a split BY LOT: PKLot's PUCPR camera and ACPDS's own
     test lots are held out for testing;
  4. pictures shrunk once (fast loading);
  5. training, resumed from <out>/last.pt if present;
  6. the test lots scored once with the best validation weights, and the
     model exported for the app (<out>/export/space-seg.onnx + .json);
     --compare-decoders also scores each way of cutting the model's picture
     into spaces (slow).
"""
from __future__ import annotations

import argparse
import glob
import json
import os
import shutil
import subprocess
import sys
import tarfile
import urllib.request
import zipfile

ACPDS_URL = "https://pub-e8bbdcbe8f6243b2a9933704a9b1d8bc.r2.dev/parking%2Frois_gopro.zip"
PKLOT_URL = "https://www.inf.ufpr.br/vri/databases/PKLot.tar.gz"
ALLOWED_LICENCES = {"own", "MIT", "CC-BY-4.0", "generated"}


def run(*args):
    print("$", " ".join(args), flush=True)
    subprocess.run([sys.executable, "-m", *args], check=True)


def download(url, path):
    if os.path.exists(path):
        return path
    print(f"downloading {url}", flush=True)
    tmp = path + ".part"
    # Some hosts (e.g. ACPDS's) refuse Python's default user agent.
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (compatible; smartpark-training)"})
    with urllib.request.urlopen(req, timeout=120) as r, open(tmp, "wb") as f:
        shutil.copyfileobj(r, f, length=1 << 20)
    os.replace(tmp, path)
    return path


def done(marker):
    return os.path.exists(marker)


def mark(marker):
    open(marker, "w").close()


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--work", required=True, help="data folder (downloads, annotations, small pictures)")
    ap.add_argument("--out", required=True, help="run folder (checkpoints, metrics, exported model)")
    ap.add_argument("--pklot", default="", help="PKLot.tar.gz / .zip or its unpacked folder (else downloaded)")
    ap.add_argument("--no-pklot", action="store_true")
    ap.add_argument("--per-view", type=int, default=300)
    ap.add_argument("--size", type=int, default=384)
    ap.add_argument("--full", type=int, default=1024)
    ap.add_argument("--epochs", type=int, default=60)
    ap.add_argument("--batch", type=int, default=16)
    ap.add_argument("--workers", type=int, default=4)
    ap.add_argument("--encoder", default="mobilenet_v2")
    ap.add_argument("--lr", type=float, default=1e-3)
    ap.add_argument("--compare-decoders", action="store_true", help="also score each way of cutting the model's picture into spaces (slow: ~1.5 h each on Kaggle)")
    ap.add_argument("--balance", action="store_true", help="equal share per source dataset in every epoch")
    ap.add_argument("--time-limit", type=float, default=0, help="hours of training before stopping to test and export")
    ap.add_argument("--test-lots", default="pklot-pucpr")
    ap.add_argument("--train-lots", default="pklot-ufpr04,pklot-ufpr05")
    a = ap.parse_args(argv)
    raw, ann, small = (os.path.join(a.work, d) for d in ("raw", "annotations", "small"))
    for d in (raw, ann, a.out):
        os.makedirs(d, exist_ok=True)

    # 1. ACPDS
    if not done(os.path.join(ann, ".acpds")):
        z = download(ACPDS_URL, os.path.join(raw, "acpds.zip"))
        with zipfile.ZipFile(z) as f:
            f.extractall(os.path.join(raw, "acpds"))
        root = os.path.dirname(glob.glob(os.path.join(raw, "acpds", "**", "annotations.json"), recursive=True)[0])
        run("tools.spacemodel.convert", "acpds", root, ann)
        mark(os.path.join(ann, ".acpds"))

    # 2. PKLot
    if not a.no_pklot and not done(os.path.join(ann, ".pklot")):
        src = a.pklot
        if not src or os.path.isfile(src):
            archive = src or download(PKLOT_URL, os.path.join(raw, "PKLot.tar.gz"))
            dest = os.path.join(raw, "pklot")
            if not done(os.path.join(dest, ".unpacked")):
                print("unpacking PKLot (a few minutes)", flush=True)
                os.makedirs(dest, exist_ok=True)
                # Only the full camera frames and their XML labels (the
                # per-space crops in PKLotSegmented are not needed).
                if archive.endswith(".zip"):
                    with zipfile.ZipFile(archive) as z:
                        z.extractall(dest, [n for n in z.namelist() if "Segmented" not in n])
                else:
                    with tarfile.open(archive) as t:
                        t.extractall(dest, members=(m for m in t if "Segmented" not in m.name))
                mark(os.path.join(dest, ".unpacked"))
                if not a.pklot:  # our own download: free the disk space
                    os.remove(archive)
            src = dest
        roots = [d for d, subs, _ in os.walk(src) if {"UFPR04", "UFPR05", "PUCPR"} <= set(subs)]
        if not roots:
            raise SystemExit("PKLot: could not find the UFPR04 / UFPR05 / PUCPR folders")
        run("tools.spacemodel.convert", "pklot", roots[0], ann, "--per-view", str(a.per_view))
        mark(os.path.join(ann, ".pklot"))

    # 3. Licence check and split by lot
    bad = []
    for f in glob.glob(os.path.join(ann, "*.json")):
        if f.endswith("splits.json"):
            continue
        lic = json.load(open(f)).get("licence", "check")
        if lic not in ALLOWED_LICENCES:
            bad.append((os.path.basename(f), lic))
    if bad:
        raise SystemExit(f"licence not cleared for: {bad[:5]}")
    if not os.path.exists(os.path.join(ann, "splits.json")):
        run("tools.spacemodel.split", ann, "--val", "0.15", "--test", "0.2", "--test-lots", a.test_lots, "--train-lots", a.train_lots)

    # 4. Small pictures
    if not done(os.path.join(small, ".done")):
        run("tools.spacemodel.shrink", ann, small, "--max-side", str(int(a.full * 1.3)))
        mark(os.path.join(small, ".done"))

    # 5. Training (resumes after a disconnect)
    if not os.path.exists(os.path.join(a.out, "metrics.json")):
        run("tools.spacemodel.train", "--data", small, "--out", a.out, "--size", str(a.size), "--full", str(a.full),
            "--epochs", str(a.epochs), "--batch", str(a.batch), "--workers", str(a.workers), "--encoder", a.encoder, "--lr", str(a.lr), "--resume",
            *(["--balance"] if a.balance else []), *(["--time-limit", str(a.time_limit)] if a.time_limit else []))

    # 6. Test-lot scores, decoding variants, export
    m = json.load(open(os.path.join(a.out, "metrics.json")))
    print("\nTEST LOTS (never used for training or for choosing the epoch):")
    print("  overall:", m["test"]["overall"] if m.get("test") else None)
    for lot, r in (m.get("test") or {}).get("per_lot", {}).items():
        print(f"  {lot:24} precision {r['precision']:.3f}  recall {r['recall']:.3f}  F1 {r['f1']:.3f}")
    if a.compare_decoders:
        run("tools.spacemodel.evaluate_run", "--data", small, "--weights", os.path.join(a.out, "best.pt"),
            "--size", str(a.size), "--full", str(a.full), "--encoder", a.encoder)
    datasets = "acpds(MIT)" + ("" if a.no_pklot else ",pklot(CC-BY-4.0)")
    run("tools.spacemodel.export", "--weights", os.path.join(a.out, "best.pt"), "--metrics", os.path.join(a.out, "metrics.json"),
        "--out", os.path.join(a.out, "export"), "--size", str(a.full), "--encoder", a.encoder, "--datasets", datasets)
    print(f"\nModel for the app: {os.path.join(a.out, 'export')}/space-seg.onnx and space-seg.json")


if __name__ == "__main__":
    main()
