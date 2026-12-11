# Pole camera mount

Clamps around a pole; a ring with a camera arm turns around it, driven by a cheap 28BYJ-48 stepper.

| Print | File | Notes |
|---|---|---|
| 2× | `stl/collar_half_print2.stl` | Clamps onto the pole. Has the gear, and a top lip that holds the ring on. Prints upright, no supports. |
| 1× | `stl/ring_camera_half.stl` | Half of the turning ring, with the camera arm (1/4"-20 tripod screw hole). |
| 1× | `stl/ring_motor_half.stl` | Other half, with the motor tab. |
| 1× | `stl/pinion.stl` | Push-fits the motor shaft. |

**Pole size:** set `POLE_D` at the top of `make_stl.py` and run `python3 make_stl.py` (needs `pip install manifold3d numpy`). Default 60 mm.

**Buy:** 28BYJ-48 stepper + ULN2003 board, 4× M5×20 bolts + nuts (collar), 4× M4×20 + nuts (ring), 2× M3/M4 screws (motor), a 1/4"-20 screw for the camera, a strip of bike inner tube for grip.

**Assembly:** inner tube around the pole → bolt both collar halves on (the ears are underneath) → put the two ring halves around the collar between the gear and the lip and bolt them → pinion on the motor shaft, motor on the tab with its shaft pointing down into the pinion, pinion 0.5 mm above the collar chamfer → grease the gear top where the ring slides.

**Cable:** the camera goes round the pole, so a wired camera can't spin forever: limit it to under one turn each way in software, or use a battery camera.

Checked in software only (no collisions between parts, gears mesh with no clash through a full tooth). Not printed or load-tested yet; the 28BYJ-48 is weak, so keep the camera light (a few hundred grams) and the arm balanced.
