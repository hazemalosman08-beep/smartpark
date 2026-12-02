"""Overhead training data: Dutch aerial photos + parking spaces mapped in OpenStreetMap.

    python -m tools.spacemodel.aerial <out_dir> [--cities utrecht,eindhoven] [--max-lots 60]

Sources (both allow commercial use, with credit):
  * Aerial photos: Beeldmateriaal Nederland via PDOK ("Actueel_orthoHR",
    about 8 cm per pixel), CC BY 4.0. Credit: "Luchtfoto: Beeldmateriaal
    Nederland / PDOK (CC BY 4.0)".
  * Space outlines: OpenStreetMap (amenity=parking_space), ODbL. Credit:
    "© OpenStreetMap contributors". A model trained on them is a Produced
    Work under the ODbL: the credit has to be shown; the model itself does
    not have to be shared.

Only lots that volunteers mapped well are kept: at least --min-spaces spaces
inside the lot's outline and the spaces covering at least --min-cover of it.
Spaces in a picture that nobody mapped are not trained as "no space": the
trainer treats this dataset as partly labelled (pixels far from any mapped
space are ignored), like PKLot.

Every picture of one city has the same lot_id ("nl-<city>"), so the split by
lot keeps whole cities apart: test cities are never seen in training.
"""
from __future__ import annotations

import argparse
import json
import math
import os
import time
import urllib.parse
import urllib.request

from .annotation import Annotation, Space, save

# (south, west, north, east): a city's centre and surroundings.
CITIES = {
    "utrecht": (52.05, 5.05, 52.13, 5.20), "eindhoven": (51.40, 5.40, 51.48, 5.55),
    "amsterdam-zuidoost": (52.28, 4.92, 52.33, 5.00), "amersfoort": (52.13, 5.33, 52.19, 5.44),
    "groningen": (53.19, 6.50, 53.25, 6.62), "delft": (51.98, 4.32, 52.03, 4.40),
    "den-haag": (52.03, 4.23, 52.11, 4.36), "rotterdam": (51.88, 4.40, 51.95, 4.56),
    "nijmegen": (51.80, 5.80, 51.86, 5.90), "enschede": (52.19, 6.83, 52.25, 6.92),
    "tilburg": (51.54, 5.02, 51.60, 5.13), "breda": (51.56, 4.72, 51.61, 4.83),
    "zwolle": (52.48, 6.05, 52.54, 6.15), "leiden": (52.13, 4.45, 52.18, 4.53),
    "haarlem": (52.35, 4.59, 52.41, 4.68), "arnhem": (51.96, 5.85, 52.01, 5.95),
    "almere": (52.33, 5.15, 52.40, 5.28), "maastricht": (50.82, 5.65, 50.88, 5.74),
}
OVERPASS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"]
OSM_API = "https://api.openstreetmap.org/api/0.6/map"
WMS = "https://service.pdok.nl/hwh/luchtfotorgb/wms/v1_0"
LAYER = "Actueel_orthoHR"
UA = {"User-Agent": "smartpark-training (aerial parking dataset)"}
LICENCE = "ODbL+CC-BY-4.0"
CREDIT = "Luchtfoto: Beeldmateriaal Nederland / PDOK (CC BY 4.0); parking spaces © OpenStreetMap contributors (ODbL)"


def _get(url, data=None, timeout=200):
    req = urllib.request.Request(url, data=data, headers=UA)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


def _overpass(bbox):
    s, w, n, e = bbox
    q = f'[out:json][timeout:180];(way["amenity"="parking_space"]({s},{w},{n},{e});way["amenity"="parking"]({s},{w},{n},{e}););out geom;'
    for url in OVERPASS:
        try:
            doc = json.loads(_get(url, urllib.parse.urlencode({"data": q}).encode()))
            return [(el["tags"].get("amenity"), el["id"], [(g["lat"], g["lon"]) for g in el.get("geometry", [])])
                    for el in doc.get("elements", []) if el.get("type") == "way"]
        except Exception as ex:  # busy or unreachable: try the next one
            print(f"  overpass {url}: {ex}", flush=True)
    return None


def _osm_api(bbox, step=0.02):
    """Fallback: OpenStreetMap's own API, in small tiles (it refuses big boxes)."""
    import xml.etree.ElementTree as ET
    s, w, n, e = bbox
    ways = {}
    lat = s
    while lat < n:
        lon = w
        while lon < e:
            box = f"{lon},{lat},{min(e, lon + step * 1.6)},{min(n, lat + step)}"
            try:
                root = ET.fromstring(_get(f"{OSM_API}?bbox={box}", timeout=120))
            except Exception as ex:
                print(f"  osm api {box}: {ex}", flush=True)
                lon += step * 1.6
                continue
            nodes = {nd.get("id"): (float(nd.get("lat")), float(nd.get("lon"))) for nd in root.iter("node")}
            for way in root.iter("way"):
                tags = {t.get("k"): t.get("v") for t in way.iter("tag")}
                if tags.get("amenity") in ("parking", "parking_space"):
                    pts = [nodes[r.get("ref")] for r in way.iter("nd") if r.get("ref") in nodes]
                    ways[int(way.get("id"))] = (tags["amenity"], int(way.get("id")), pts)
            lon += step * 1.6
            time.sleep(1.0)  # be gentle with the volunteers' server
        lat += step
    return list(ways.values())


def _metres(lat0):
    return 111320.0 * math.cos(math.radians(lat0)), 110540.0


def _area(poly):
    a = 0.0
    for i in range(len(poly)):
        x1, y1 = poly[i]; x2, y2 = poly[(i + 1) % len(poly)]
        a += x1 * y2 - x2 * y1
    return abs(a) / 2


def _inside(pt, poly):
    x, y = pt
    c = False
    for i in range(len(poly)):
        x1, y1 = poly[i]; x2, y2 = poly[i - 1]
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            c = not c
    return c


def _front_first(quad):
    return quad if math.dist(quad[0], quad[1]) <= math.dist(quad[1], quad[2]) else quad[1:] + quad[:1]


def good_lots(ways, min_spaces=10, min_cover=0.3):
    """Lots mapped space by space: [(lot_id, lot_polygon, [space polygons])] (lat/lon)."""
    if not ways:
        return [], []
    lat0 = sum(p[0] for _, _, pts in ways for p in pts[:1]) / max(1, len(ways))
    kx, ky = _metres(lat0)
    loc = lambda pts: [(lon * kx, lat * ky) for lat, lon in pts]
    spaces = [(pts, loc(pts)) for kind, _, pts in ways if kind == "parking_space" and len(pts) >= 4]
    cents = [(sum(x for x, _ in m) / len(m), sum(y for _, y in m) / len(m)) for _, m in spaces]
    out = []
    for kind, wid, pts in ways:
        if kind != "parking" or len(pts) < 4:
            continue
        lm = loc(pts)
        la = _area(lm)
        if la < 200:
            continue
        mine = [i for i, c in enumerate(cents) if _inside(c, lm)]
        if len(mine) < min_spaces:
            continue
        cover = sum(_area(spaces[i][1]) for i in mine) / la
        if cover >= min_cover:
            out.append((wid, pts, [spaces[i][0] for i in mine], cover))
    return out, spaces


def fetch_photo(s, w, n, e, width, height):
    q = {"SERVICE": "WMS", "VERSION": "1.3.0", "REQUEST": "GetMap", "LAYERS": LAYER, "STYLES": "", "CRS": "EPSG:4326",
         "BBOX": f"{s},{w},{n},{e}", "WIDTH": str(width), "HEIGHT": str(height), "FORMAT": "image/jpeg"}
    return _get(f"{WMS}?{urllib.parse.urlencode(q)}", timeout=120)


def _blank(raw):
    import io
    import numpy as np
    from PIL import Image
    a = np.asarray(Image.open(io.BytesIO(raw)).convert("L"), dtype=np.float32)
    return a.std() < 4 or (a > 245).mean() > 0.6


def build_city(city, bbox, out, max_lots=60, cm_per_px=10, max_px=2400, margin_m=12, min_spaces=10, min_cover=0.3, use_overpass=True):
    ways = (_overpass(bbox) if use_overpass else None) or _osm_api(bbox)
    lots, spaces = good_lots(ways, min_spaces, min_cover) if ways else ([], [])
    print(f"{city}: {sum(1 for k, _, _ in ways if k == 'parking_space') if ways else 0} mapped spaces, {len(lots)} well-mapped lots", flush=True)
    lots.sort(key=lambda t: -len(t[2]))
    os.makedirs(os.path.join(out, "img"), exist_ok=True)
    n_pics = n_spaces = 0
    for wid, pts, _mine, cover in lots[:max_lots]:
        lat0 = sum(p[0] for p in pts) / len(pts)
        kx, ky = _metres(lat0)
        s = min(p[0] for p in pts) - margin_m / ky; n = max(p[0] for p in pts) + margin_m / ky
        w = min(p[1] for p in pts) - margin_m / kx; e = max(p[1] for p in pts) + margin_m / kx
        wm, hm = (e - w) * kx, (n - s) * ky
        res = max(cm_per_px / 100, wm / max_px, hm / max_px)  # metres per pixel
        W, H = max(64, round(wm / res)), max(64, round(hm / res))
        name = f"nl-{city}-{wid}"
        img_path = os.path.join(out, "img", f"{name}.jpg")
        if not os.path.exists(img_path):
            try:
                raw = fetch_photo(s, w, n, e, W, H)
            except Exception as ex:
                print(f"  photo {name}: {ex}", flush=True)
                continue
            if not raw[:3] == b"\xff\xd8\xff":
                print(f"  photo {name}: not a JPEG ({raw[:80]!r})", flush=True)
                continue
            if _blank(raw):  # no imagery there (the service answers white)
                print(f"  photo {name}: blank, skipped", flush=True)
                continue
            open(img_path, "wb").write(raw)
            time.sleep(0.2)
        px = lambda la, lo: [(lo - w) / (e - w) * W, (n - la) / (n - s) * H]
        # Every mapped space in the picture (also ones just outside the lot).
        polys = []
        for sp, _m in spaces:
            q = [px(la, lo) for la, lo in sp[:4]]
            cx = sum(x for x, _ in q) / 4; cy = sum(y for _, y in q) / 4
            if 0 <= cx < W and 0 <= cy < H:
                polys.append(_front_first(q))
        a = Annotation(lot_id=f"nl-{city}", width=W, height=H, view="overhead", image_path=os.path.join("img", f"{name}.jpg"),
                       file_name=f"{name}.jpg", source_dataset="osm-nl", licence=LICENCE,
                       spaces=[Space(polygon=q, source="dataset") for q in polys])
        save(a, os.path.join(out, f"{name}.json"))
        n_pics += 1
        n_spaces += len(polys)
    return n_pics, n_spaces


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("out")
    ap.add_argument("--cities", default=",".join(CITIES))
    ap.add_argument("--max-lots", type=int, default=60, help="pictures per city at most (best-mapped lots first)")
    ap.add_argument("--cm", type=float, default=10, help="centimetres per pixel of the saved photos")
    ap.add_argument("--min-spaces", type=int, default=10)
    ap.add_argument("--min-cover", type=float, default=0.3)
    ap.add_argument("--no-overpass", action="store_true", help="use only OpenStreetMap's API (slower)")
    a = ap.parse_args(argv)
    os.makedirs(a.out, exist_ok=True)
    total = {}
    for city in [c.strip() for c in a.cities.split(",") if c.strip()]:
        total[city] = build_city(city, CITIES[city], a.out, a.max_lots, a.cm, min_spaces=a.min_spaces, min_cover=a.min_cover, use_overpass=not a.no_overpass)
    with open(os.path.join(a.out, "CREDITS.txt"), "w") as f:
        f.write(CREDIT + "\n")
    print(json.dumps({c: {"pictures": p, "spaces": s} for c, (p, s) in total.items()}, indent=1))


if __name__ == "__main__":
    main()
