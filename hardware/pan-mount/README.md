# Pan mount: a 360° camera turntable for Onshape

`pan-mount.fs` is an Onshape FeatureScript. It adds a **Pan mount** feature to
Onshape: fill in a dialog (gear sizes, bearing, motor, camera bolts, wall
thickness) and it builds the printable parts to match. Change a number and
every part updates.

![Section through the axis](section.png)

`section.png` is drawn by `preview.py` from the same formulas, with the default sizes.

## Use it in Onshape

1. In your Onshape document, click **+** (bottom left) → **Create Feature Studio**, name it "Pan mount".
2. Keep the first two lines Onshape writes (`FeatureScript ####;` and the `import`). Delete the rest, then paste everything from `pan-mount.fs` **below the `import` line** (skip its own first two lines).
3. Click **Commit**. Fix any red error it shows (the version number is the usual one).
4. Open a Part Studio → the **Pan mount** button appears at the right of the toolbar (or under the custom features icon). Click it, set the sizes, tick ✓.
5. Give the gears teeth: **Insert custom feature** (the + icon with the puzzle piece) → search **Spur Gear** (by Onshape) → add it. Make one gear with the big gear's tooth count and module, centred on the axis, and one with the pinion's, at the gear centre distance (shown in the feature's info message). Set the **extrude depth** to the gear face width, at the same height as the blanks. The blanks are built at the teeth's root circle, so **Boolean → Union** of each gear with its blank (big gear with the Turntable, small gear with the Pinion) gives finished gears.

The feature reports the gear ratio, the gear centre distance and the outside size when it runs. It warns you if the motor shaft is too short or the slip ring is too big for the bearing.

## Default build (about 154 mm across, 72 mm tall to the camera plate)

| Part | What | Notes |
| --- | --- | --- |
| Base | printed | Tube with bottom flange (4 × M6 to your pole bracket), motor deck, bearing boss, cable gland hole |
| Turntable | printed | Shaft, big gear (72 teeth, module 1), camera plate with rain skirt |
| Pinion | printed | 12 teeth, 5 mm bore, M3 grub screw |
| Bearing | bought | 6806-2RS (30 × 42 × 7 mm), pressed into the base |
| Motor | bought | NEMA 17 stepper, 40 mm body, 5 mm D-shaft at least 24 mm long |
| Slip ring | bought | Capsule slip ring, 22 mm body, with enough wires for your camera (PoE needs 8 rated for Ethernet; power-only needs 2) |
| Driver | bought | TMC2209 stepper driver (quiet) |
| Controller | bought | ESP32 board: Wi-Fi, runs the turn and the homing |
| Home sensor | bought | A3144 hall sensor + 6 × 3 mm magnet (pocket in the gear underside, post on the deck) |
| Inserts | bought | 4 × M4 heat-set inserts in the camera plate (bolt circle 60 mm, change it to your camera) |
| Cable gland | bought | M16 in the base side wall |

Ratio 6:1 with 1/16 microstepping gives 19,200 steps a turn (about 0.02° a step), plenty to come back to the same view every time.

## Choices to make

- **Turn without limit, or sweep back and forth?** A slip ring lets it turn forever, but slip rings wear and Ethernet through one is fussy. A camera that sweeps through ±180° and back covers the full circle with no slip ring: untick **Slip ring** and use the centre hole for the cable. For a camera with a 120° lens, three stops (0°, 120°, 240°) already see everything around it.
- **Outdoors:** print in ASA or PETG (PLA softens in the sun). Seal the base with the skirt, the gland and a gasket under the flange; add a small vent hole at the bottom so condensation can drain.
- **Weight:** the default sizes are meant for a typical small security camera (well under 1 kg); they have not been load-tested. For a heavier camera, use module 1.5, a wider gear face and a larger bearing.

## For SmartPark

A turning camera only sees each space part of the time. The app treats a space it can't see as **unknown**, so drivers get fewer free spaces from a turning camera than from a fixed one. To use it with the app, stop at fixed angles (for example every 120°), using the home sensor so each stop lines up the same way every time. The app links one fixed view per camera today, so each stop would have to be set up as its own camera view; that is a change to the app, not done yet.

## Ready-made STL files

`stl/` has printable files at the default sizes: `base.stl`, `turntable.stl`, `pinion.stl`.
To change a size, edit the numbers at the top of `make_stl.py` and run it again
(`pip install manifold3d numpy`, then `python3 make_stl.py`).

- The gears have real involute teeth (module 1, 20°). The 12-tooth pinion uses +0.4 profile shift and the 72-tooth gear −0.4, so the small gear is not undercut and the centre distance stays 42 mm. A separate check (meshing the two gears in software, step by step) found no collision through a full tooth cycle, with about 0.15 mm backlash per gear.
- Pinion bore: 5 mm D-shaft (flat 4.5 mm across); the M3 grub screw presses on the flat.
- Print orientation is already set: base flange down (it needs support under the motor deck), turntable plate down, pinion flat. Base is 184 mm across, so it needs a bed of at least 190 mm.
- Not test-printed yet: print the pinion and a small test ring first to check your printer's tolerances.
