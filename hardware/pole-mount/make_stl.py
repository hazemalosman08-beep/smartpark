"""Pole camera mount: a collar clamps onto the pole, a ring with a camera arm
turns around it. A 28BYJ-48 stepper on the ring walks a pinion around the
gear on the collar.

    pip install manifold3d numpy
    python3 make_stl.py        -> stl/*.stl

Change POLE_D to your pole's outside diameter (mm) and run it again.
"""
import math
import os
import struct

import numpy as np
from manifold3d import CrossSection, Manifold

POLE_D = 60.0       # outside diameter of the pole
PAD = 1.0           # rubber strip inside the collar (bike inner tube); 0 for none
MODULE = 1.5
PINION_TEETH = 12
SHIFT = 0.4         # pinion +0.4, collar gear -0.4: no undercut on 12 teeth
BACKLASH = 0.2
CLR = 0.4           # running clearance ring <-> collar
CAMERA_HOLE = 6.6   # 1/4"-20 tripod screw
ARM_LEN = 70.0
SEG = 160

# ---- derived ----
r_bore = POLE_D / 2 + PAD
rc = r_bore + 5                                   # collar tube outside
teeth = math.ceil((rc + 1.5 + MODULE * (1.25 + SHIFT)) * 2 / MODULE)
teeth += teeth % 2                                # even: split runs through two tooth gaps
r_tip = MODULE * teeth / 2 + MODULE * (1 - SHIFT)
centre = MODULE * (teeth + PINION_TEETH) / 2
motor_c = centre + 8                              # 28BYJ-48 body centre (shaft is 8 mm off centre)
r_ring_in = rc + CLR / 2
r_ring_out = min(rc + 8, motor_c - 14 - 1)        # stay clear of the motor body
GEAR_Z0, GEAR_Z1 = 0.0, 10.0
RING_Z0, RING_Z1 = 10.2, 30.0
LIP_Z0, LIP_Z1 = 30.5, 37.0
CLAMP_Z0 = -30.0
TAB_T = 3.0


def cyl(x, y, z0, z1, r, seg=SEG):
    return Manifold.cylinder(z1 - z0, r, r, seg).translate((x, y, z0))


def cone(z0, z1, r0, r1):
    return Manifold.cylinder(z1 - z0, r0, r1, SEG).translate((0, 0, z0))


def box(x0, x1, y0, y1, z0, z1):
    return Manifold.cube((x1 - x0, y1 - y0, z1 - z0)).translate((x0, y0, z0))


def hole_y(x, z, r, y0=-200, y1=200):   # horizontal hole along y
    return Manifold.cylinder(y1 - y0, r, r, 32).rotate((-90, 0, 0)).translate((x, y0, z))


def hole_x(y, z, r, x0, x1):            # horizontal hole along x
    return Manifold.cylinder(x1 - x0, r, r, 32).rotate((0, 90, 0)).translate((x0, y, z))


def gear_outline(n, m, shift, phase=0.0):
    a = math.radians(20)
    rp = m * n / 2
    rb = rp * math.cos(a)
    ra, rf = rp + m * (1 + shift), rp - m * (1.25 - shift)
    s = m * (math.pi / 2 + 2 * shift * math.tan(a)) - BACKLASH
    inv = lambda x: math.tan(x) - x
    half = s / (2 * rp) + inv(a)
    phi = lambda r: half if r <= rb else half - inv(math.acos(rb / r))
    radii = [rf + (ra - rf) * (i / 10) ** 1.3 for i in range(11)]
    pts = []
    for k in range(n):
        c = 2 * math.pi * k / n + phase
        seg = [(r, c - phi(r)) for r in radii]
        seg += [(ra, c - phi(ra) + 2 * phi(ra) * j / 4) for j in range(1, 4)]
        seg += [(r, c + phi(r)) for r in reversed(radii)]
        nxt = c + 2 * math.pi / n - phi(rf)
        seg += [(rf, c + phi(rf) + (nxt - c - phi(rf)) * j / 4) for j in range(1, 4)]
        pts += [(r * math.cos(t), r * math.sin(t)) for r, t in seg]
    return pts


def gear(n, shift, z0, z1, phase=0.0):
    return Manifold.extrude(CrossSection([gear_outline(n, MODULE, shift, phase)]), z1 - z0).translate((0, 0, z0))


def write_stl(m, path):
    mesh = m.to_mesh()
    v = np.asarray(mesh.vert_properties)[:, :3]
    t = np.asarray(mesh.tri_verts)
    a, b, c = v[t[:, 0]], v[t[:, 1]], v[t[:, 2]]
    n = np.cross(b - a, c - a)
    n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
    rec = np.zeros(len(t), dtype=[("n", "<f4", 3), ("a", "<f4", 3), ("b", "<f4", 3), ("c", "<f4", 3), ("x", "<u2")])
    rec["n"], rec["a"], rec["b"], rec["c"] = n, a, b, c
    with open(path, "wb") as f:
        f.write(b"SmartPark pole mount".ljust(80, b" ") + struct.pack("<I", len(t)) + rec.tobytes())


# ---------------- Collar (clamps to the pole; print 2) ----------------
collar = cyl(0, 0, CLAMP_Z0, LIP_Z0, rc)
collar += cone(-6, GEAR_Z0, rc, r_tip)                        # 45° chamfer under the gear: prints without support
collar += gear(teeth, -SHIFT, GEAR_Z0, GEAR_Z1, phase=math.pi / teeth)  # tooth gaps at 0° and 180° (the split)
collar += cone(LIP_Z0 - 0.01, LIP_Z0 + 5, rc, rc + 5) + cyl(0, 0, LIP_Z0 + 5 - 0.01, LIP_Z1, rc + 5)  # top lip keeps the ring on
collar += box(rc - 2, rc + 13, -12, 12, CLAMP_Z0, -7) + box(-(rc + 13), -(rc - 2), -12, 12, CLAMP_Z0, -7)  # clamp ears
collar -= cyl(0, 0, CLAMP_Z0 - 1, LIP_Z1 + 1, r_bore)
for sx in (1, -1):
    for z in (-12.5, -24.5):
        collar -= hole_y(sx * (rc + 6), z, 2.8)                         # M5 bolt
        collar -= hole_y(sx * (rc + 6), z, 5.0, 8, 30)                  # head / nut recess
        collar -= hole_y(sx * (rc + 6), z, 5.0, -30, -8)
collar_half = collar - box(-200, 200, -200, 1.0, -100, 100)          # y > 1: 2 mm clamping gap between halves

# ---------------- Turning ring (two halves bolted together) ----------------
ring = cyl(0, 0, RING_Z0, RING_Z1, r_ring_out) - cyl(0, 0, RING_Z0 - 1, RING_Z1 + 1, r_ring_in)
ear_r = r_ring_out + 7
for sy in (1, -1):
    y0, y1 = sorted((sy * (r_ring_out - 3), sy * (r_ring_out + 13)))
    ring += box(-9, 9, y0, y1, RING_Z0, RING_Z1) - cyl(0, 0, RING_Z0 - 1, RING_Z1 + 1, r_ring_in)
    for z in (15, 25):
        ring -= hole_x(sy * ear_r, z, 2.2, -20, 20)                     # M4 bolt
        ring -= hole_x(sy * ear_r, z, 4.2, 5, 20)                       # head / nut recess
        ring -= hole_x(sy * ear_r, z, 4.2, -20, -5)

# motor side (x < 0): flat tab for the 28BYJ-48, shaft pointing down into the pinion
tab = Manifold.hull(cyl(-motor_c, 0, RING_Z0, RING_Z0 + TAB_T, 15) + cyl(-motor_c, 17.5, RING_Z0, RING_Z0 + TAB_T, 5)
                    + cyl(-motor_c, -17.5, RING_Z0, RING_Z0 + TAB_T, 5) + box(-r_ring_out + 2, -r_ring_out + 3, -20, 20, RING_Z0, RING_Z0 + TAB_T))
tab -= cyl(-centre, 0, RING_Z0 - 1, RING_Z0 + TAB_T + 1, 5.2, 48)    # shaft boss
for sy in (1, -1):
    tab -= cyl(-motor_c, sy * 17.5, RING_Z0 - 1, RING_Z0 + TAB_T + 1, 2.1, 32)
motor_half = (ring + tab) - box(0, 300, -300, 300, -100, 100)

# camera side (x > 0): arm with a rib and a plate for a 1/4"-20 tripod screw
arm_end = r_ring_out + ARM_LEN
arm = box(r_ring_in + 1, arm_end, -12, 12, RING_Z0, RING_Z0 + 8)
arm += cyl(arm_end, 0, RING_Z0, RING_Z0 + 8, 22)
rib = Manifold.extrude(CrossSection([[(r_ring_in + 1, RING_Z0), (arm_end - 10, RING_Z0), (arm_end - 10, RING_Z0 + 8.01), (r_ring_in + 1, RING_Z1)]]), 6)
arm += rib.rotate((90, 0, 0)).translate((0, 3, 0))
arm -= cyl(0, 0, RING_Z0 - 1, RING_Z1 + 1, r_ring_in)
arm -= cyl(arm_end, 0, RING_Z0 - 1, RING_Z0 + 10, CAMERA_HOLE / 2, 48)
arm_half = (ring + arm) - box(-300, 0, -300, 300, -100, 100)

# ---------------- Pinion (fits the 28BYJ-48 shaft: 5 mm with flats 3 mm apart) ----------------
pinion = gear(PINION_TEETH, SHIFT, 0, GEAR_Z1 - 0.5)   # sits 0.5 mm above the chamfer
pinion -= cyl(0, 0, -1, 11, 2.6, 48) ^ box(-1.65, 1.65, -5, 5, -2, 12)

if __name__ == "__main__":
    out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "stl")
    os.makedirs(out, exist_ok=True)
    parts = {
        "collar_half_print2": collar_half.translate((0, 0, -CLAMP_Z0)),
        "ring_camera_half": arm_half.translate((0, 0, -RING_Z0)),
        "ring_motor_half": motor_half.translate((0, 0, -RING_Z0)),
        "pinion": pinion,
    }
    for name, m in parts.items():
        assert m.status().name == "NoError", name
        b = m.bounding_box()
        write_stl(m, os.path.join(out, name + ".stl"))
        print(f"{name:20s} {b[3]-b[0]:6.1f} x {b[4]-b[1]:6.1f} x {b[5]-b[2]:5.1f} mm  {m.volume()/1000:5.1f} cm³")
    print(f"pole {POLE_D} mm, collar gear {teeth}T, pinion {PINION_TEETH}T, centres {centre} mm")
