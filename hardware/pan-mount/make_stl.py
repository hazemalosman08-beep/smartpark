"""Printable STL files for the pan mount (same design and default sizes as
pan-mount.fs), with real involute gear teeth.

    pip install manifold3d numpy
    python3 make_stl.py            -> stl/base.stl, stl/turntable.stl, stl/pinion.stl

Change the numbers below and run it again. Units: mm.
"""
import math
import os
import struct

import numpy as np
from manifold3d import CrossSection, Manifold

# ---- sizes (as in pan-mount.fs) ----
MODULE, BIG_TEETH, PINION_TEETH, FACE = 1.0, 72, 12, 8.0
PRESSURE_ANGLE = 20.0
SHIFT = 0.4            # profile shift: pinion +0.4, big gear -0.4 (no undercut on 12 teeth, same centre distance)
BACKLASH = 0.15        # tooth thinning per gear, for printing
BEARING_OD, BEARING_ID, BEARING_W = 42.0, 30.0, 7.0   # 6806-2RS
SLIP_RING_D = 22.0     # capsule slip ring body (or the cable hole without one)
MOTOR_LEN, MOTOR_SHAFT = 40.0, 24.0                    # NEMA 17
CAMERA_BOLT_CIRCLE, CAMERA_HOLE = 60.0, 5.6           # 5.6 = M4 heat-set insert
WALL, CLR = 3.0, 0.2
SEG = 128              # segments on round edges

# ---- derived (same formulas as the FeatureScript) ----
centre = MODULE * (BIG_TEETH + PINION_TEETH) / 2
r_big_tip = MODULE * (BIG_TEETH + 2) / 2
r_pin_tip = MODULE * (PINION_TEETH + 2) / 2
r_inner = max(r_big_tip + 3, centre + r_pin_tip + 3, centre + 42.3 / 2 * math.sqrt(2) + 2)
r_outer = r_inner + WALL
deck_z0 = MOTOR_LEN + 2
deck_z1 = deck_z0 + WALL + 1
boss_top = deck_z1 + BEARING_W + 1
gear_z0 = boss_top + 1
gear_z1 = gear_z0 + FACE
base_top = gear_z1 + 2
plate_z0 = base_top + 1
plate_z1 = plate_z0 + 6
r_boss = BEARING_OD / 2 + 3
r_hole = SLIP_RING_D / 2 + CLR
r_magnet = MODULE * (BIG_TEETH - 2.5) / 2 - 5
assert BEARING_ID / 2 - r_hole >= 1.5, "slip ring hole too big for the bearing bore"
assert gear_z1 <= deck_z0 + MOTOR_SHAFT, "motor shaft too short to reach the top of the pinion"


def cyl(x, y, z0, z1, r, seg=SEG):
    return Manifold.cylinder(z1 - z0, r, r, seg).translate((x, y, z0))


def cyl_between(p0, p1, r, seg=48):
    """A cylinder along a horizontal axis (x or y) from p0 to p1."""
    p0, p1 = np.array(p0, float), np.array(p1, float)
    d = p1 - p0
    length = float(np.linalg.norm(d))
    c = Manifold.cylinder(length, r, r, seg)
    if abs(d[0]) > 1e-9:   # along x
        c = c.rotate((0, 90 if d[0] > 0 else -90, 0))
    else:                  # along y
        c = c.rotate((-90 if d[1] > 0 else 90, 0, 0))
    return c.translate(tuple(p0))


def gear_outline(teeth, module, shift):
    """Involute spur gear outline (list of (x, y)), pressure angle 20°."""
    a = math.radians(PRESSURE_ANGLE)
    rp = module * teeth / 2
    rb = rp * math.cos(a)
    ra = rp + module * (1 + shift)
    rf = rp - module * (1.25 - shift)
    s = module * (math.pi / 2 + 2 * shift * math.tan(a)) - BACKLASH  # tooth thickness on the pitch circle
    inv = lambda x: math.tan(x) - x
    half = s / (2 * rp) + inv(a)  # half tooth angle measured at the base circle

    def phi(r):  # half angle of the tooth at radius r
        if r <= rb:
            return half
        return half - inv(math.acos(rb / r))

    n = 10
    radii = [rf + (ra - rf) * (i / n) ** 1.3 for i in range(n + 1)]
    pts = []
    for k in range(teeth):
        c = 2 * math.pi * k / teeth
        flank = [(r, c - phi(r)) for r in radii]                       # rising flank
        tip = [(ra, c - phi(ra) + (2 * phi(ra)) * j / 4) for j in range(1, 4)]
        back = [(r, c + phi(r)) for r in reversed(radii)]              # falling flank
        nxt = 2 * math.pi * (k + 1) / teeth - phi(rf)
        root = [(rf, c + phi(rf) + (nxt - c - phi(rf)) * j / 4) for j in range(1, 4)]
        for r, t in flank + tip + back + root:
            pts.append((r * math.cos(t), r * math.sin(t)))
    return pts


def gear(teeth, shift, z0, z1, x=0.0):
    sec = CrossSection([gear_outline(teeth, MODULE, shift)])
    return Manifold.extrude(sec, z1 - z0).translate((x, 0, z0))


def write_stl(m, path):
    mesh = m.to_mesh()
    v = np.asarray(mesh.vert_properties)[:, :3]
    tri = np.asarray(mesh.tri_verts)
    with open(path, "wb") as f:
        f.write(b"SmartPark pan mount".ljust(80, b" "))
        f.write(struct.pack("<I", len(tri)))
        for t in tri:
            a, b, c = v[t[0]], v[t[1]], v[t[2]]
            nrm = np.cross(b - a, c - a)
            nl = np.linalg.norm(nrm)
            nrm = nrm / nl if nl else nrm
            f.write(struct.pack("<12fH", *nrm, *a, *b, *c, 0))


# ---------------- Base ----------------
base = cyl(0, 0, 0, base_top, r_outer) + cyl(0, 0, 0, 5, r_outer + 15)
base -= cyl(0, 0, -1, base_top + 1, r_inner)
base += cyl(0, 0, deck_z0, deck_z1, r_inner + WALL / 2)
base += cyl(0, 0, deck_z1 - 0.1, boss_top, r_boss)
base += cyl(-r_magnet, 0, deck_z1 - 0.1, gear_z0 - 2, 4, 32)            # home sensor post
cuts = [
    cyl(0, 0, boss_top - BEARING_W, boss_top + 1, BEARING_OD / 2 + CLR / 2),  # bearing pocket
    cyl(0, 0, deck_z0 - 1, boss_top - BEARING_W + 0.01, BEARING_OD / 2 - 2),  # cable path
    cyl(centre, 0, deck_z0 - 1, deck_z1 + 1, 11.5),                            # motor pilot
    cyl_between((-r_outer - 1, 0, deck_z0 / 2), (-r_inner + 1, 0, deck_z0 / 2), 8),  # M16 gland
]
for i in range(4):
    sx, sy = (1 if i % 2 == 0 else -1), (1 if i < 2 else -1)
    cuts.append(cyl(centre + sx * 15.5, sy * 15.5, deck_z0 - 1, deck_z1 + 1, 1.7, 32))  # M3 motor screws
    a = math.radians(45 + 90 * i)
    rf = r_outer + 7.5
    cuts.append(cyl(rf * math.cos(a), rf * math.sin(a), -1, 6, 3.2, 32))  # M6 flange holes
for c in cuts:
    base -= c

# ---------------- Turntable ----------------
table = cyl(0, 0, boss_top - BEARING_W, gear_z0 + 0.1, BEARING_ID / 2 - CLR / 4)   # shaft
table += cyl(0, 0, boss_top, gear_z0 + 0.1, BEARING_ID / 2 + 2)                    # shoulder on the inner ring
table += gear(BIG_TEETH, -SHIFT, gear_z0, gear_z1)
table += cyl(0, 0, gear_z1 - 0.1, plate_z0 + 0.1, BEARING_ID / 2 + 3)              # hub
table += cyl(0, 0, plate_z0, plate_z1, r_outer + 3)                                # camera plate
table += cyl(0, 0, plate_z0 - 8, plate_z0 + 0.1, r_outer + 3) - cyl(0, 0, plate_z0 - 9, plate_z0 + 0.2, r_outer + 1)  # rain skirt
table -= cyl(0, 0, boss_top - BEARING_W - 1, plate_z1 + 1, r_hole)                 # slip ring / cable
table -= cyl(-r_magnet, 0, gear_z0 - 0.1, gear_z0 + 3, 3 + CLR / 2, 32)            # 6 x 3 mm magnet
for i in range(4):
    a = math.radians(45 + 90 * i)
    rc = CAMERA_BOLT_CIRCLE / 2
    table -= cyl(rc * math.cos(a), rc * math.sin(a), plate_z0 - 1, plate_z1 + 1, CAMERA_HOLE / 2, 32)

# ---------------- Pinion ----------------
pinion = gear(PINION_TEETH, SHIFT, gear_z0, gear_z1, centre)
d_bore = cyl(centre, 0, gear_z0 - 1, gear_z1 + 1, 2.5 + CLR / 2, 48) ^ \
    Manifold.cube((10, 10, FACE + 4)).translate((centre - 10 + 2.0 + CLR / 2, -5, gear_z0 - 2))  # 5 mm D-shaft, flat 4.5 mm across; grub screw lands on the flat
pinion -= d_bore
pinion -= cyl_between((centre + 1.5, 0, (gear_z0 + gear_z1) / 2), (centre + r_pin_tip + 1, 0, (gear_z0 + gear_z1) / 2), 1.25, 24)  # M3 grub screw

if __name__ == "__main__":
    out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "stl")
    os.makedirs(out, exist_ok=True)
    # print orientation: base flange down; turntable plate down; pinion flat
    parts = {
        "base": base,
        "turntable": table.mirror((0, 0, 1)).translate((0, 0, plate_z1)),
        "pinion": pinion.translate((-centre, 0, -gear_z0)),
    }
    for name, m in parts.items():
        assert m.status().name == "NoError", (name, m.status())
        lo = m.bounding_box()
        write_stl(m, os.path.join(out, f"{name}.stl"))
        print(f"{name:10s} {m.num_tri():7d} triangles, {m.volume() / 1000:6.1f} cm³, "
              f"size {lo[3] - lo[0]:.1f} x {lo[4] - lo[1]:.1f} x {lo[5] - lo[2]:.1f} mm, genus {m.genus()}")
    print(f"gear centres {centre} mm apart, ratio {BIG_TEETH / PINION_TEETH:g}:1")
