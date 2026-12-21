import React, { useMemo } from "react";
import { sampleCalibration, deriveLot } from "@/lib/vision/lot";
import { walkPlan } from "@/lib/walkPlan";
import { lotMemory } from "@/lib/finder";
import WalkGuide from "./WalkGuide";

export default function FinderDemo({ onExit }) {
  const parked = useMemo(() => {
    const cal = sampleCalibration();
    cal.building = { x: 48, y: 4, name: "Sample building" };
    cal.footprints = [
      {
        points: [
          { x: 23, y: -22 },
          { x: 78, y: -22 },
          { x: 78, y: 3 },
          { x: 23, y: 3 },
        ],
      },
    ];
    const lot = deriveLot(cal),
      stall = lot.stalls[19];
    const layout = lotMemory(lot, stall);
    layout.parked = lot.stalls.flatMap((_, i) => (i !== 19 && i !== 5 && i !== 6 && (i * 17) % 11 < 7 ? [i] : []));
    return {
      layout,
      plan: walkPlan(lot, stall, { destinationId: "main" }),
      simulated: true,
      label: stall.label,
      lotName: "Practice lot",
    };
  }, []);
  return <WalkGuide parked={parked} onExit={onExit} returning />;
}
