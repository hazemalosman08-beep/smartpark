"""Train the parking-space segmentation model.

    python -m tools.spacemodel.train --data <annotations_dir> --out runs/space \
        [--size 512 --epochs 60 --batch 8 --encoder mobilenet_v2]

Model: U-Net with a MobileNetV2 encoder (segmentation_models_pytorch, MIT;
ImageNet weights from torchvision, BSD-3). Loss: cross-entropy + Dice.
The best epoch is chosen on the VALIDATION lots (space F1); the TEST lots are
used once, at the end, and their numbers are written to metrics.json as
measured - nothing else is reported.
"""
from __future__ import annotations

import argparse
import json
import os
import time

import numpy as np


# A slimmer decoder than the library default: about a third of the download for
# the browser (the encoder does most of the work).
DECODER = (128, 64, 48, 32, 16)


TORCHVISION_WEIGHTS = {
    "mobilenet_v2": "https://download.pytorch.org/models/mobilenet_v2-b0353104.pth",
    "resnet34": "https://download.pytorch.org/models/resnet34-333f7ec4.pth",
    "resnet50": "https://download.pytorch.org/models/resnet50-19c8e357.pth",
}


def decoder_for(encoder):
    """Slim decoder for the small phone/browser model; the library default for
    the bigger encoders (accuracy first)."""
    return DECODER if encoder == "mobilenet_v2" else (256, 128, 64, 32, 16)


def build_model(encoder="mobilenet_v2", pretrained=True):
    import segmentation_models_pytorch as smp
    try:
        return smp.Unet(encoder_name=encoder, encoder_weights="imagenet" if pretrained else None, in_channels=3, classes=3,
                        decoder_channels=decoder_for(encoder))
    except Exception:
        # Newer segmentation-models-pytorch fetches ImageNet weights from
        # Hugging Face; where that is unreachable, the same weights come
        # from PyTorch's own server (BSD-3, torchvision).
        if not pretrained or encoder not in TORCHVISION_WEIGHTS:
            raise
        import torch
        model = smp.Unet(encoder_name=encoder, encoder_weights=None, in_channels=3, classes=3, decoder_channels=decoder_for(encoder))
        sd = torch.hub.load_state_dict_from_url(TORCHVISION_WEIGHTS[encoder], progress=False)
        enc = model.encoder.state_dict()
        sd = {k: v for k, v in sd.items() if not k.startswith("fc.")}
        # (batch-norm step counters are not weights and older files lack them)
        missing = [k for k in enc if not k.endswith("num_batches_tracked") and (k not in sd or sd[k].shape != enc[k].shape)]
        if missing:
            raise RuntimeError(f"ImageNet weights do not fit the encoder: {missing[:3]}")
        model.encoder.load_state_dict({k: sd[k] for k in enc if k in sd}, strict=False)
        print("ImageNet weights loaded from download.pytorch.org")
        return model


def dice_loss(logits, target, eps=1.0):
    import torch.nn.functional as F
    from .data import IGNORE
    valid = (target != IGNORE).unsqueeze(1).float()
    probs = logits.softmax(1) * valid
    onehot = F.one_hot(target.clamp(max=2), 3).permute(0, 3, 1, 2).float() * valid
    inter = (probs * onehot).sum((0, 2, 3))
    union = probs.sum((0, 2, 3)) + onehot.sum((0, 2, 3))
    return 1 - ((2 * inter + eps) / (union + eps))[1:].mean()


def in_region(pred, region):
    """Predicted spaces whose centre lies where the picture is labelled."""
    if region is None:
        return pred
    h, w = region.shape
    keep = []
    for poly, conf in pred:
        cx = int(sum(x for x, _ in poly) / len(poly)); cy = int(sum(y for _, y in poly) / len(poly))
        if 0 <= cx < w and 0 <= cy < h and region[cy, cx]:
            keep.append((poly, conf))
    return keep


def evaluate_split(model, ds, device, batch=2, limit=None):
    import torch
    from .evaluate import decode, space_metrics
    model.eval()
    results = []
    n = len(ds) if limit is None else min(limit, len(ds))
    with torch.no_grad():
        for i in range(0, n, batch):
            idx = list(range(i, min(n, i + batch)))
            x = torch.from_numpy(np.stack([ds[k][0] for k in idx])).to(device)
            probs = model(x).softmax(1).cpu().numpy()
            for k, p in zip(idx, probs):
                lot, truth = ds.truth(k)
                results.append((lot, in_region(decode(p), ds.region(k)), truth))
    return space_metrics(results)


def main(argv=None):
    import torch
    from torch.utils.data import DataLoader
    from .data import SpaceDataset, files_for, seed_worker

    ap = argparse.ArgumentParser()
    ap.add_argument("--data", required=True)
    ap.add_argument("--out", default="runs/space")
    ap.add_argument("--size", type=int, default=512, help="training crop (camera) / window (satellite)")
    ap.add_argument("--full", type=int, default=1024, help="camera: whole picture letterboxed to this for validation, test and the app")
    ap.add_argument("--epochs", type=int, default=60)
    ap.add_argument("--batch", type=int, default=8)
    ap.add_argument("--lr", type=float, default=1e-3)
    ap.add_argument("--encoder", default="mobilenet_v2")
    ap.add_argument("--no-pretrained", action="store_true")
    ap.add_argument("--workers", type=int, default=2)
    ap.add_argument("--max-steps", type=int, default=0, help="stop early (smoke tests)")
    ap.add_argument("--init", default="", help="start from these weights (e.g. synthetic pre-training)")
    ap.add_argument("--resume", action="store_true", help="carry on from <out>/last.pt if it exists (after a disconnect)")
    ap.add_argument("--repeat", type=int, default=0, help="training windows per picture and epoch (default: 8 for satellite, 1 for camera)")
    ap.add_argument("--balance", action="store_true", help="each source dataset gets an equal share of every epoch (PKLot has thousands of frames from only 3 cameras; ACPDS has many lots)")
    ap.add_argument("--time-limit", type=float, default=0, help="hours: stop starting new epochs in time to finish (Kaggle stops a run at 12 h)")
    ap.add_argument("--domain", default="camera", choices=["camera", "satellite"], help="satellite: pictures scaled to a fixed space size and degraded to satellite sharpness")
    a = ap.parse_args(argv)

    device = "cuda" if torch.cuda.is_available() else "cpu"
    os.makedirs(a.out, exist_ok=True)
    a.repeat = a.repeat or (8 if a.domain == "satellite" else 1)
    full = a.full if a.domain == "camera" else a.size
    train = SpaceDataset(files_for(a.data, "train"), a.size, augment=True, domain=a.domain, full=full, repeat=a.repeat)
    val = SpaceDataset(files_for(a.data, "val"), a.size, domain=a.domain, full=full)
    test = SpaceDataset(files_for(a.data, "test"), a.size, domain=a.domain, full=full)
    print(f"device {device} | train {len(train)} val {len(val)} test {len(test)} pictures")
    model = build_model(a.encoder, not a.no_pretrained).to(device)
    if a.init:
        model.load_state_dict(torch.load(a.init, map_location=device))
    # Both GPUs where there are two (Kaggle T4 x2); `model` stays the plain
    # network for saving, evaluation and export.
    net = torch.nn.DataParallel(model) if device == "cuda" and torch.cuda.device_count() > 1 else model
    if net is not model:
        print(f"training on {torch.cuda.device_count()} GPUs")
    opt = torch.optim.AdamW(model.parameters(), lr=a.lr, weight_decay=1e-4)
    steps = a.epochs * max(1, len(train) // a.batch)
    sched = torch.optim.lr_scheduler.OneCycleLR(opt, max_lr=a.lr, total_steps=max(1, steps))
    # Boundary pixels are few but decide whether neighbours stay apart.
    ce = torch.nn.CrossEntropyLoss(weight=torch.tensor([0.5, 1.0, 2.0], device=device), ignore_index=255)
    scaler = torch.amp.GradScaler("cuda", enabled=device == "cuda")
    sampler = None
    if a.balance:
        from collections import Counter
        src = [ann.source_dataset for _, ann in train.items]
        count = Counter(src)
        print("balanced sampling:", dict(count))
        sampler = torch.utils.data.WeightedRandomSampler([1.0 / count[s] for s in src], num_samples=len(train), replacement=True)
    loader = DataLoader(train, batch_size=a.batch, shuffle=sampler is None, sampler=sampler, num_workers=a.workers, drop_last=len(train) > a.batch, worker_init_fn=seed_worker, persistent_workers=a.workers > 0)
    best, history, step, first = -1.0, [], 0, 0
    last_path = os.path.join(a.out, "last.pt")
    if a.resume and os.path.exists(last_path):
        ck = torch.load(last_path, map_location=device, weights_only=False)
        model.load_state_dict(ck["model"]); opt.load_state_dict(ck["opt"])
        if ck["sched"].get("total_steps") == steps:
            sched.load_state_dict(ck["sched"])
        else:  # the run was restarted with a different length: same schedule shape, new length
            for _ in range(min(ck["step"], steps - 1)):
                sched.step()
        if "scaler" in ck: scaler.load_state_dict(ck["scaler"])
        best, history, step, first = ck["best"], ck["history"], ck["step"], ck["epoch"]
        print(f"resuming after epoch {first} (best val F1 so far {best:.3f})")
    started, longest = time.time(), 0.0
    for epoch in range(first, a.epochs):
        if a.time_limit and time.time() - started + 1.05 * longest > a.time_limit * 3600:
            print(f"time limit: stopping after epoch {epoch} (the test lots and export still run)")
            break
        model.train()
        t0, losses = time.time(), []
        for x, y in loader:
            x, y = x.to(device), y.to(device)
            with torch.autocast(device_type="cuda", enabled=device == "cuda"):
                logits = net(x)
                loss = ce(logits, y) + dice_loss(logits.float(), y)
            opt.zero_grad(set_to_none=True)
            scaler.scale(loss).backward()
            scaler.step(opt)
            scaler.update()
            if step < steps - 1:
                sched.step()
            losses.append(loss.item())
            step += 1
            if a.max_steps and step >= a.max_steps:
                break
        m = evaluate_split(model, val, device) if len(val) else {"overall": {"f1": 0.0}}
        f1 = m["overall"]["f1"]
        history.append({"epoch": epoch + 1, "loss": float(np.mean(losses)) if losses else None, "val": m["overall"], "seconds": round(time.time() - t0, 1)})
        longest = max(longest, time.time() - t0)
        if a.time_limit and epoch == first:
            # Fit the run to the time available, keeping the whole learning-rate
            # schedule (its slow final part matters most).
            fits = epoch + 1 + int((a.time_limit * 3600 - (time.time() - started)) / (1.25 * longest))
            if fits < a.epochs:
                print(f"time limit: {a.epochs} epochs would not fit, training {fits}")
                a.epochs = max(epoch + 1, fits)
                steps = a.epochs * max(1, len(train) // a.batch)
                sched = torch.optim.lr_scheduler.OneCycleLR(opt, max_lr=a.lr, total_steps=max(1, steps))
                for _ in range(min(step, steps - 1)):
                    sched.step()
        print(f"epoch {epoch + 1:3d} loss {history[-1]['loss']:.4f} val F1 {f1:.3f} ({history[-1]['seconds']}s)")
        if f1 >= best:
            best = f1
            torch.save(model.state_dict(), os.path.join(a.out, "best.pt"))
        # Everything needed to carry on after a disconnect (written to a
        # temporary name first, so a cut-off write never spoils the last one).
        torch.save({"model": model.state_dict(), "opt": opt.state_dict(), "sched": sched.state_dict(), "scaler": scaler.state_dict(),
                    "best": best, "history": history, "step": step, "epoch": epoch + 1}, last_path + ".tmp")
        os.replace(last_path + ".tmp", last_path)
        if a.max_steps and step >= a.max_steps:
            break
    # Test lots: once, with the best validation weights.
    model.load_state_dict(torch.load(os.path.join(a.out, "best.pt"), map_location=device))
    test_metrics = evaluate_split(model, test, device) if len(test) else None
    report = {
        "model": {"arch": "Unet", "encoder": a.encoder, "input": full, "crop": a.size, "classes": ["background", "interior", "boundary"], "domain": a.domain},
        "data": {"train": len(train), "val": len(val), "test": len(test),
                 "lots": sorted({ann.lot_id for _, ann in train.items + val.items + test.items})},
        "best_val_f1": best, "history": history, "test": test_metrics,
        "note": "Space-level metrics at IoU >= 0.5 on lots never used for training or model selection.",
    }
    with open(os.path.join(a.out, "metrics.json"), "w") as f:
        json.dump(report, f, indent=1)
    print("test:", json.dumps(test_metrics["overall"] if test_metrics else None))
    return report


if __name__ == "__main__":
    main()
