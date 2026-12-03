"""Export a D-FINE checkpoint (Apache-2.0) to ONNX for the app's car detector.

    python tools/aerialcars/export_dfine.py <D-FINE repo> <config.yml> <weights.pth> <out.onnx> [key=value ...]

(key=value: the same setting changes given to training with -u, e.g. num_classes=1.)

How public/models/dfine-s.onnx and dfine-n.onnx were made (D-FINE's COCO
weights: dfine_s_coco.pth / dfine_n_coco.pth from github.com/Peterande/D-FINE
releases, configs/dfine/dfine_hgnetv2_{s,n}_coco.yml). One picture of
640 x 640; inputs "images" (float, 0-1) and "orig_target_sizes" ([[W, H]]);
outputs "labels", "boxes" (x1, y1, x2, y2 in that size), "scores" - read by
src/lib/vision/detector.worker.js. Needs D-FINE's requirements installed.
"""
import os
import sys

import torch
import torch.nn as nn


def main():
    repo, cfg_path, weights, out = sys.argv[1:5]
    sys.path.insert(0, repo)
    os.chdir(repo)
    from src.core import YAMLConfig, yaml_utils
    cfg = YAMLConfig(cfg_path, resume=weights, **yaml_utils.parse_cli(sys.argv[5:]))
    if "HGNetv2" in cfg.yaml_cfg:
        cfg.yaml_cfg["HGNetv2"]["pretrained"] = False
    ck = torch.load(weights, map_location="cpu")
    cfg.model.load_state_dict(ck["ema"]["module"] if "ema" in ck else ck["model"])

    class Deployed(nn.Module):
        def __init__(self):
            super().__init__()
            self.model = cfg.model.deploy()
            self.post = cfg.postprocessor.deploy()

        def forward(self, images, orig_target_sizes):
            return self.post(self.model(images), orig_target_sizes)

    m = Deployed().eval()
    x, size = torch.rand(1, 3, 640, 640), torch.tensor([[640, 640]])
    with torch.no_grad():
        m(x, size)
    torch.onnx.export(m, (x, size), out, input_names=["images", "orig_target_sizes"], output_names=["labels", "boxes", "scores"],
                      opset_version=17, do_constant_folding=True, dynamo=False)
    print("wrote", out, os.path.getsize(out) // 1_000_000, "MB")


if __name__ == "__main__":
    main()
