"""Cross-section of the pan mount with the FeatureScript's default sizes
(same formulas as pan-mount.fs). python3 preview.py -> section.png"""
import math
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import Rectangle

module, big, pin, face = 1.0, 72, 12, 8.0
bOD, bID, bW = 42.0, 30.0, 7.0
ring_d, motor_len, motor_shaft = 22.0, 40.0, 24.0
wall, clr = 3.0, 0.2
centre = module * (big + pin) / 2
rBig, rPin = module * (big + 2) / 2, module * (pin + 2) / 2
rInner = max(rBig + 3, centre + rPin + 3, centre + 42.3 / 2 * math.sqrt(2) + 2)
rOuter = rInner + wall
deckZ0 = motor_len + 2; deckZ1 = deckZ0 + wall + 1
bossTop = deckZ1 + bW + 1; gearZ0 = bossTop + 1; gearZ1 = gearZ0 + face
baseTop = gearZ1 + 2; plateZ0 = baseTop + 1; plateZ1 = plateZ0 + 6
rBoss, rHole = bOD / 2 + 3, ring_d / 2 + clr

fig, ax = plt.subplots(figsize=(11, 6.2), dpi=150)
def box(x0, x1, z0, z1, c, lab=None, **k):
    for s in (1, -1):  # mirror: full section through the axis
        a, b = sorted((s * x0, s * x1))
        ax.add_patch(Rectangle((a, z0), b - a, z1 - z0, color=c, label=lab if s == 1 else None, **k))
BASE, TABLE, PIN, BUY = "#9fb4d6", "#f2b45a", "#e0703c", "#b8b8b8"
# base: tube, flange, deck, boss (bearing pocket and cable path removed)
box(rInner, rOuter, 0, baseTop, BASE, "Base (printed)")
box(rInner, rOuter + 15, 0, 5, BASE)
box(bOD / 2 + clr / 2, rInner, deckZ0, deckZ1, BASE)
box(bOD / 2 - 2, bOD / 2 + clr / 2, deckZ0, deckZ1, BASE)
box(bOD / 2 + clr / 2, rBoss, deckZ1, bossTop, BASE)
box(bOD / 2 - 2, bOD / 2 + clr / 2, deckZ1, bossTop - bW, BASE)
# bearing
box(bID / 2, bOD / 2, bossTop - bW, bossTop, BUY, "Bearing 6806 (bought)")
# turntable
box(rHole, bID / 2, bossTop - bW, gearZ0, TABLE, "Turntable (printed)")
box(bID / 2, bID / 2 + 2, bossTop, gearZ0, TABLE)
box(rHole, rBig, gearZ0, gearZ1, TABLE)
box(rHole, bID / 2 + 3, gearZ1, plateZ0, TABLE)
box(rHole, rOuter + 3, plateZ0, plateZ1, TABLE)
box(rOuter + 1, rOuter + 3, plateZ0 - 8, plateZ0, TABLE)
# slip ring inside the shaft
ax.add_patch(Rectangle((-ring_d / 2, bossTop - bW - 6), ring_d, 30, fill=False, hatch="//", ec="#555", label="Slip ring (bought)"))
# motor + pinion (drawn on the right only: it is off-centre)
ax.add_patch(Rectangle((centre - 21.15, deckZ0 - motor_len), 42.3, motor_len, color="#6d6d6d", label="NEMA 17 stepper (bought)"))
ax.add_patch(Rectangle((centre - 2.5, deckZ0), 5, motor_shaft, color="#333"))
ax.add_patch(Rectangle((centre - rPin, gearZ0), 2 * rPin, face, color=PIN, label="Pinion (printed)"))
# camera
ax.add_patch(Rectangle((-35, plateZ1), 70, 45, fill=False, ec="#2a6", lw=1.5, ls="--", label="Camera"))
ax.plot([0, 0], [-8, plateZ1 + 52], color="#999", lw=0.8, ls="-.")
rMag = module * (big - 2.5) / 2 - 5
ax.add_patch(Rectangle((-rMag - 4, deckZ1), 8, gearZ0 - 2 - deckZ1, color=BASE))
ax.add_patch(Rectangle((-rMag - 3, gearZ0), 6, 3, color="#c22"))
ax.annotate("home magnet\n+ hall sensor", (-rMag, gearZ0), (-rOuter - 48, gearZ0 + 14), fontsize=8, arrowprops=dict(arrowstyle="-", lw=0.6))
ax.annotate("rain skirt", (-(rOuter + 2), plateZ0 - 5), (-rOuter - 48, plateZ0 - 2), fontsize=8, arrowprops=dict(arrowstyle="-", lw=0.6))
ax.annotate("cable gland", (-rOuter, deckZ0 / 2), (-rOuter - 48, deckZ0 / 2), fontsize=8, arrowprops=dict(arrowstyle="-", lw=0.6))
ax.set_aspect("equal"); ax.set_xlim(-rOuter - 55, rOuter + 25); ax.set_ylim(-10, plateZ1 + 55)
ax.set_xlabel("mm"); ax.set_ylabel("mm")
ax.set_title(f"Pan mount, section through the axis: {big}:{pin} = {big/pin:g}:1, base Ø{2*rOuter:.0f} mm, height {plateZ1:.0f} mm to the camera plate", fontsize=10)
ax.legend(loc="upper right", fontsize=8, frameon=False)
fig.tight_layout(); fig.savefig("section.png")
print(f"centre distance {centre} mm, base OD {2*rOuter:.1f}, plate OD {2*(rOuter+3):.1f}, plate top {plateZ1:.1f} mm, gear top {gearZ1:.1f} vs shaft top {deckZ0+motor_shaft:.1f}")
