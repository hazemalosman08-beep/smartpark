FeatureScript 2399;
import(path : "onshape/std/common.fs", version : "2399.0");
// ^ If Onshape complains about the version, keep the two lines Onshape put at
//   the top of your new Feature Studio instead, and paste everything below them.

// ---------------------------------------------------------------------------
// Pan mount: a motorised turntable that turns a camera all the way round.
//
// Builds three parts, all sized from the inputs below:
//   Base       a tube that bolts to a pole bracket by its bottom flange. Inside:
//              a deck holding a NEMA 17 stepper (underneath), the main bearing
//              (in a boss on top) and a post for a hall-effect home sensor.
//   Turntable  shaft through the bearing, the big gear, a hollow hub, the camera
//              plate and a rain skirt that hangs over the base wall.
//   Pinion     the small gear on the motor shaft.
// Both gears are BLANKS at their root circle, in the right place. Give them teeth
// with Onshape's "Spur Gear" custom feature (same module and tooth counts) and
// Boolean-union each gear onto its blank.
// A capsule slip ring sits inside the hollow shaft so power and network pass to
// the camera while it turns without limit. Untick "Slip ring" for a mount that
// sweeps back and forth instead (simpler, no slip ring, limit it to one turn).
// ---------------------------------------------------------------------------

annotation { "Feature Type Name" : "Pan mount", "Feature Type Description" : "Motorised 360° camera turntable" }
export const panMount = defineFeature(function(context is Context, id is Id, definition is map)
    precondition
    {
        annotation { "Name" : "Gear module" }
        isLength(definition.module, { (millimeter) : [0.5, 1, 3] } as LengthBoundSpec);
        annotation { "Name" : "Big gear teeth" }
        isInteger(definition.bigTeeth, { (unitless) : [20, 72, 300] } as IntegerBoundSpec);
        annotation { "Name" : "Pinion teeth" }
        isInteger(definition.pinionTeeth, { (unitless) : [8, 12, 60] } as IntegerBoundSpec);
        annotation { "Name" : "Gear face width" }
        isLength(definition.faceWidth, { (millimeter) : [3, 8, 30] } as LengthBoundSpec);

        annotation { "Name" : "Bearing outer diameter" }
        isLength(definition.bearingOD, { (millimeter) : [10, 42, 150] } as LengthBoundSpec);
        annotation { "Name" : "Bearing bore" }
        isLength(definition.bearingID, { (millimeter) : [5, 30, 140] } as LengthBoundSpec);
        annotation { "Name" : "Bearing width" }
        isLength(definition.bearingW, { (millimeter) : [3, 7, 30] } as LengthBoundSpec);

        annotation { "Name" : "Slip ring (turns without limit)" }
        definition.slipRing is boolean;
        annotation { "Name" : "Slip ring / cable hole diameter" }
        isLength(definition.slipRingD, { (millimeter) : [5, 22, 100] } as LengthBoundSpec);

        annotation { "Name" : "Motor body length" }
        isLength(definition.motorLength, { (millimeter) : [20, 40, 80] } as LengthBoundSpec);
        annotation { "Name" : "Motor shaft length" }
        isLength(definition.motorShaft, { (millimeter) : [10, 24, 50] } as LengthBoundSpec);

        annotation { "Name" : "Camera bolt circle diameter" }
        isLength(definition.cameraBolts, { (millimeter) : [20, 60, 200] } as LengthBoundSpec);
        annotation { "Name" : "Camera bolt hole diameter (5.6 = M4 heat-set insert)" }
        isLength(definition.cameraBoltD, { (millimeter) : [2, 5.6, 12] } as LengthBoundSpec);

        annotation { "Name" : "Wall thickness" }
        isLength(definition.wall, { (millimeter) : [1.2, 3, 10] } as LengthBoundSpec);
        annotation { "Name" : "Print clearance" }
        isLength(definition.clearance, { (millimeter) : [0, 0.2, 1] } as LengthBoundSpec);
    }
    {
        const mm = millimeter;
        const clr = definition.clearance;
        const wall = definition.wall;

        // gears
        const m = definition.module;
        const centre = m * (definition.bigTeeth + definition.pinionTeeth) / 2; // gear centre distance
        const rBig = m * (definition.bigTeeth + 2) / 2; // tip radius
        const rPin = m * (definition.pinionTeeth + 2) / 2;
        // blanks are made at the root circle: Spur Gear teeth unioned on top complete them
        const rBigRoot = m * (definition.bigTeeth - 2.5) / 2;
        const rPinRoot = m * (definition.pinionTeeth - 2.5) / 2;

        // NEMA 17: 42.3 mm square body, 22 mm pilot, M3 holes 31 mm apart
        const motorHalf = 42.3 * mm / 2;
        const rInner = max([rBig + 3 * mm, centre + rPin + 3 * mm, centre + motorHalf * sqrt(2) + 2 * mm]);
        const rOuter = rInner + wall;

        // heights, from the bottom of the base up
        const deckZ0 = definition.motorLength + 2 * mm; // motor hangs under the deck
        const deckZ1 = deckZ0 + wall + 1 * mm;
        const bossTop = deckZ1 + definition.bearingW + 1 * mm;
        const gearZ0 = bossTop + 1 * mm;
        const gearZ1 = gearZ0 + definition.faceWidth;
        const baseTop = gearZ1 + 2 * mm;
        const plateZ0 = baseTop + 1 * mm;
        const plateZ1 = plateZ0 + 6 * mm;
        const rBoss = definition.bearingOD / 2 + 3 * mm;
        const rHole = definition.slipRingD / 2 + clr;

        if (definition.bearingID / 2 - rHole < 1.5 * mm)
            throw regenError("The slip ring / cable hole is too big for the bearing bore: choose a bigger bearing or a smaller hole.");
        if (gearZ1 > deckZ0 + definition.motorShaft)
            reportFeatureWarning(context, id, "The motor shaft is too short to reach the top of the pinion: use a longer shaft, a thinner gear or a shaft coupler.");
        if (rBigRoot - 5 * mm < rBoss + 4 * mm)
            reportFeatureWarning(context, id, "The big gear is small for this bearing: no room for the home sensor post beside the bearing boss. Use more teeth or a bigger module.");

        // ---------------- Base ----------------
        const tube = cyl(context, id + "tube", 0 * mm, 0 * mm, 0 * mm, baseTop, rOuter);
        const flange = cyl(context, id + "flange", 0 * mm, 0 * mm, 0 * mm, 5 * mm, rOuter + 15 * mm);
        join(context, id + "joinTubeFlange", [tube, flange]);
        cut(context, id + "bore", qUnion([tube, flange]), cyl(context, id + "boreTool", 0 * mm, 0 * mm, -1 * mm, baseTop + 1 * mm, rInner));
        const deck = cyl(context, id + "deck", 0 * mm, 0 * mm, deckZ0, deckZ1, rInner + wall / 2);
        const boss = cyl(context, id + "boss", 0 * mm, 0 * mm, deckZ1 - 0.1 * mm, bossTop, rBoss);
        // home sensor post (glue an A3144 hall sensor on top), opposite the motor
        const rMagnet = rBigRoot - 5 * mm;
        const post = cyl(context, id + "post", -rMagnet, 0 * mm, deckZ1 - 0.1 * mm, gearZ0 - 2 * mm, 4 * mm);
        const baseParts = [tube, flange, deck, boss, post];
        join(context, id + "joinBase", baseParts);
        const base = qUnion(baseParts);

        var baseCuts = [
                // bearing pocket (press fit) and the cable path under it
                cyl(context, id + "pocket", 0 * mm, 0 * mm, bossTop - definition.bearingW, bossTop + 1 * mm, definition.bearingOD / 2 + clr / 2),
                cyl(context, id + "cablePath", 0 * mm, 0 * mm, deckZ0 - 1 * mm, bossTop - definition.bearingW + 0.01 * mm, definition.bearingOD / 2 - 2 * mm),
                // motor pilot and screws
                cyl(context, id + "pilot", centre, 0 * mm, deckZ0 - 1 * mm, deckZ1 + 1 * mm, 11.5 * mm),
                // cable gland in the side wall, below the deck (M16 gland)
                cylBetween(context, id + "gland", vector(-rOuter - 1 * mm, 0 * mm, deckZ0 / 2), vector(-rInner + 1 * mm, 0 * mm, deckZ0 / 2), 8 * mm)
            ];
        for (var i = 0; i < 4; i += 1)
        {
            const sx = (i % 2 == 0) ? 1 : -1;
            const sy = (i < 2) ? 1 : -1;
            baseCuts = append(baseCuts, cyl(context, id + ("motorScrew" ~ i), centre + sx * 15.5 * mm, sy * 15.5 * mm, deckZ0 - 1 * mm, deckZ1 + 1 * mm, 1.7 * mm));
            const a = (45 + 90 * i) * degree;
            const rf = rOuter + 7.5 * mm;
            baseCuts = append(baseCuts, cyl(context, id + ("flangeHole" ~ i), rf * cos(a), rf * sin(a), -1 * mm, 6 * mm, 3.2 * mm));
        }
        cut(context, id + "baseCut", base, qUnion(baseCuts));
        setPartName(context, base, "Base");

        // ---------------- Turntable ----------------
        const shaft = cyl(context, id + "shaft", 0 * mm, 0 * mm, bossTop - definition.bearingW, gearZ0 + 0.1 * mm, definition.bearingID / 2 - clr / 4);
        // shoulder: rests on the bearing's inner ring only
        const shoulder = cyl(context, id + "shoulder", 0 * mm, 0 * mm, bossTop, gearZ0 + 0.1 * mm, definition.bearingID / 2 + 2 * mm);
        const bigGear = cyl(context, id + "bigGear", 0 * mm, 0 * mm, gearZ0, gearZ1, rBigRoot);
        const hub = cyl(context, id + "hub", 0 * mm, 0 * mm, gearZ1 - 0.1 * mm, plateZ0 + 0.1 * mm, definition.bearingID / 2 + 3 * mm);
        const plate = cyl(context, id + "plate", 0 * mm, 0 * mm, plateZ0, plateZ1, rOuter + 3 * mm);
        // rain skirt: a ring hanging over the top of the base wall
        const skirt = cyl(context, id + "skirt", 0 * mm, 0 * mm, plateZ0 - 8 * mm, plateZ0 + 0.1 * mm, rOuter + 3 * mm);
        cut(context, id + "skirtCut", skirt, cyl(context, id + "skirtTool", 0 * mm, 0 * mm, plateZ0 - 9 * mm, plateZ0, rOuter + 1 * mm));
        const tableParts = [shaft, shoulder, bigGear, hub, plate, skirt];
        join(context, id + "joinTable", tableParts);
        const table = qUnion(tableParts);

        var tableCuts = [
                cyl(context, id + "centreHole", 0 * mm, 0 * mm, bossTop - definition.bearingW - 1 * mm, plateZ1 + 1 * mm, rHole),
                // 6 x 3 mm magnet for homing, in the underside of the big gear
                cyl(context, id + "magnet", -rMagnet, 0 * mm, gearZ0 - 0.1 * mm, gearZ0 + 3 * mm, 3 * mm + clr / 2)
            ];
        for (var i = 0; i < 4; i += 1)
        {
            const a = (45 + 90 * i) * degree;
            const rc = definition.cameraBolts / 2;
            tableCuts = append(tableCuts, cyl(context, id + ("cameraHole" ~ i), rc * cos(a), rc * sin(a), plateZ0 - 1 * mm, plateZ1 + 1 * mm, definition.cameraBoltD / 2));
        }
        if (!definition.slipRing)
            reportFeatureInfo(context, id, "No slip ring: limit the turn to ±180° in the motor software so the cable does not twist off.");
        cut(context, id + "tableCut", table, qUnion(tableCuts));
        setPartName(context, table, "Turntable");

        // ---------------- Pinion blank ----------------
        const pinion = cyl(context, id + "pinion", centre, 0 * mm, gearZ0, gearZ1, rPinRoot);
        cut(context, id + "pinionCut", pinion, qUnion([
                        cyl(context, id + "pinionBore", centre, 0 * mm, gearZ0 - 1 * mm, gearZ1 + 1 * mm, 2.5 * mm + clr / 2),
                        // M3 grub screw onto the motor shaft's flat
                        cylBetween(context, id + "grub", vector(centre, 0 * mm, (gearZ0 + gearZ1) / 2), vector(centre + rPinRoot + 1 * mm, 0 * mm, (gearZ0 + gearZ1) / 2), 1.25 * mm)
                    ]));
        setPartName(context, pinion, "Pinion");

        reportFeatureInfo(context, id, "Gear ratio " ~ (definition.bigTeeth / definition.pinionTeeth) ~ ":1, gear centres " ~ roundToPrecision(centre / mm, 2) ~ " mm apart, base outside diameter " ~ roundToPrecision(2 * rOuter / mm, 1) ~ " mm.");
    });

// A vertical cylinder at (x, y) from z0 to z1.
function cyl(context is Context, id is Id, x, y, z0, z1, r) returns Query
{
    return cylBetween(context, id, vector(x, y, z0), vector(x, y, z1), r);
}

// A cylinder between two points.
function cylBetween(context is Context, id is Id, p0 is Vector, p1 is Vector, r) returns Query
{
    fCylinder(context, id, { "bottomCenter" : p0, "topCenter" : p1, "radius" : r });
    return qCreatedBy(id, EntityType.BODY);
}

function join(context is Context, id is Id, bodies is array)
{
    opBoolean(context, id, { "tools" : qUnion(bodies), "operationType" : BooleanOperationType.UNION });
}

function cut(context is Context, id is Id, target is Query, tools is Query)
{
    opBoolean(context, id, { "targets" : target, "tools" : tools, "operationType" : BooleanOperationType.SUBTRACTION });
}

function setPartName(context is Context, part is Query, value is string)
{
    setProperty(context, { "entities" : part, "propertyType" : PropertyType.NAME, "value" : value });
}
