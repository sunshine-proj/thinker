import { createPlaneView, type Kit } from "../../../game-engine/play3d/three/plane";
import type { FrameView, ViewOptions } from "../../../game-engine/play3d/types";
import { PUMP_PRESSURE, gapSpot, pipeLevelOf, type PipeState } from "./rules";

const LENGTH = 130;

function build(kit: Kit, level: number) {
  const entry = pipeLevelOf(level);
  const job = entry.job;
  const water = "targets" in job;
  const fluid = water ? "#5ab4ff" : "#c9922c";
  const spots = Array.from({ length: entry.gaps }, (_, i) => gapSpot(entry, i));
  // The pipeline's fixed parts: the supply on the left, the outlet on the right.
  const supply = { x: 90, y: 260 };
  const outlet = { x: 880, y: 260 };
  kit.place(kit.box("#8fa3c8", 90, 100, 60), supply.x, supply.y, -10);
  kit.label(water ? `${job.flow} L/s of water` : `pump ${PUMP_PRESSURE / 1000} kPa, oil`, 16).at(supply.x + 20, supply.y - 76, 30);
  kit.place(kit.can("#8fa3c8", 34, 60), outlet.x, outlet.y, 0);
  const wide = water ? job.mainMm : 40;
  const join = (from: { x: number; y: number }, to: { x: number; y: number }) => kit.rod(kit.own("#aebbd6", 0.75), wide * 0.9).span(from, to, -4);
  if (job.kind === "parallel") {
    for (const spot of spots) {
      join(supply, { x: spot.x - LENGTH / 2, y: spot.y });
      join({ x: spot.x + LENGTH / 2, y: spot.y }, outlet);
    }
  } else {
    let from = supply;
    for (const spot of spots) {
      join(from, { x: spot.x - LENGTH / 2, y: spot.y });
      from = { x: spot.x + LENGTH / 2, y: spot.y };
    }
    join(from, outlet);
  }
  const gaps = spots.map((spot, i) => {
    const pipe = kit.rod(kit.own("#e9f3ff", 0.55), 10);
    const inside = kit.rod(fluid, 6);
    const ring = kit.dots("#ffd23f", 4, 40);
    const text = kit.label("", 18);
    const ask = water ? `want ${job.targets[i]} ${job.kind === "speed" ? "m/s" : "kPa drop"}` : `${job.pieceMetres} m long`;
    kit.label(ask, 15).at(spot.x, spot.y - 62, 30);
    return { spot, pipe, inside, ring, text, drops: kit.dots("#ffffff", 4, 8) };
  });
  entry.rack.forEach((mm, i) => {
    const x = 480 + (i - (entry.rack.length - 1) / 2) * 90;
    kit.rod("#c9d1e0", mm * 0.9).span({ x: x - 26, y: 448 }, { x: x + 26, y: 448 }, 0);
    kit.label(`${mm} mm`, 14).at(x, 488, 30);
  });
  kit.label("rack", 14).at(480 - (entry.rack.length / 2) * 90 - 30, 448, 30);
  const say = kit.caption(480, 104, 62, 17);

  return ({ current: state, time }: FrameView<PipeState>) => {
    gaps.forEach((gap, i) => {
      const { x, y } = gap.spot;
      const piece = state.pieces[i]!;
      const mm = piece < 0 ? 0 : entry.rack[piece]!;
      const ends = [{ x: x - LENGTH / 2, y }, { x: x + LENGTH / 2, y }] as const;
      gap.pipe.mesh.visible = gap.inside.mesh.visible = mm > 0;
      if (mm) {
        gap.pipe.span(ends[0], ends[1], 0, 0, mm * 1.3);
        gap.inside.span(ends[0], ends[1], 0, 0, mm * 0.8);
        gap.inside.mesh.visible = state.result !== null;
      }
      const picked = i === state.selected && !state.result?.ok;
      gap.ring.set(picked ? Array.from({ length: 40 }, (_, k) => ({ x: x - LENGTH / 2 + ((k % 20) * LENGTH) / 19, y: y + (k < 20 ? -40 : 40) })) : [], undefined, 20);
      const result = state.result;
      gap.text.set(mm === 0 ? "tap to fit" : result ? `${mm} mm · ${water && job.kind === "drop" ? `${result.drops[i]!.toFixed(1)} kPa` : `${result.speeds[i]!.toFixed(1)} m/s`}` : `${mm} mm`);
      gap.text.at(x, y + 62, 40);
      // Drops move faster where the water does.
      const speed = result ? Math.min(220, 20 + result.speeds[i]! * 12) : 0;
      gap.drops.set(result ? Array.from({ length: 8 }, (_, k) => ({ x: x - LENGTH / 2 + ((k * LENGTH) / 8 + state.flowing * speed) % LENGTH, y: y + Math.sin(k * 2 + time) * 2 })) : [], undefined, mm * 0.7);
    });
    say(state.result?.message ?? entry.goal);
  };
}

export const createPipeView = (options: ViewOptions) => createPlaneView<PipeState>(options, { plane: "wall", theme: "lab", build, events: (state) => state.events });
