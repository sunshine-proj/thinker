import { createPlaneView, type Kit } from "../../../game-engine/play3d/three/plane";
import type { ViewOptions } from "../../../game-engine/play3d/types";
import { CORE, K_SPOTS, MELTDOWN, POWER_METER, ROD_BANKS, layoutOf, meterTop, meterY, powerOf, reactorLevelOf, rodBoxes, type ReactorState } from "./rules";

function build(kit: Kit, level: number) {
  const data = reactorLevelOf(level);
  const layout = layoutOf(level);
  kit.field("#2b2f45", 1060, 640).position.y -= kit.u(8);
  const middle = { x: (CORE.x0 + CORE.x1) / 2, y: (CORE.y0 + CORE.y1) / 2 };
  const pool = kit.own("#16305e");
  kit.place(kit.box(pool, CORE.x1 - CORE.x0, CORE.y1 - CORE.y0, 6), middle.x, middle.y, 1);
  // Walls round the core, with gaps where neutrons leak out.
  const wall = (from: { x: number; y: number }, to: { x: number; y: number }) => kit.rod("#c9d1e0", 9).span(from, to, 14);
  for (const side of ["top", "bottom", "left", "right"] as const) {
    const flat = side === "top" || side === "bottom";
    const fixed = side === "top" ? CORE.y0 - 8 : side === "bottom" ? CORE.y1 + 8 : side === "left" ? CORE.x0 - 8 : CORE.x1 + 8;
    let start: number = flat ? CORE.x0 - 8 : CORE.y0 - 8;
    const end = flat ? CORE.x1 + 8 : CORE.y1 + 8;
    const point = (along: number) => (flat ? { x: along, y: fixed } : { x: fixed, y: along });
    for (const gap of layout.gaps.filter((candidate) => candidate.side === side).sort((a, b) => a.from - b.from)) {
      wall(point(start), point(gap.from));
      kit.label("leak", 18).at(point((gap.from + gap.to) / 2).x, point((gap.from + gap.to) / 2).y, 24);
      start = gap.to;
    }
    wall(point(start), point(end));
  }
  for (const fuel of layout.fuel) {
    kit.place(kit.can("#3ed65a", fuel.r, 26), fuel.x, fuel.y, 17);
    kit.label("U-235", 14).at(fuel.x, fuel.y, 40);
  }
  const rods = (["left", "right"] as const).map((bank) => ({ bank, bars: ROD_BANKS[bank].map(() => kit.box("#8fa3c8", 16, 100, 30)), label: kit.label("", 18) }));
  const neutrons = kit.dots("#ffffff", 6, MELTDOWN + 40);
  const fx = kit.bits();

  // The power meter, with the band the town needs. It lies flat, so a height on it can be tapped.
  const height = POWER_METER.y1 - POWER_METER.y0;
  kit.place(kit.box("#4a5578", 34, height, 6), POWER_METER.x, (POWER_METER.y0 + POWER_METER.y1) / 2, 3);
  const bandTop = meterY(data, data.band[1]);
  const bandBottom = meterY(data, data.band[0]);
  kit.place(kit.box(kit.flat("#3ed6a5", 0.65), 44, bandBottom - bandTop, 4), POWER_METER.x, (bandTop + bandBottom) / 2, 8);
  const needle = kit.box(kit.own("#8fa3c8"), 16, 100, 14);
  const reading = kit.label("", 18);
  kit.label("k > 1: grows", 20).at(K_SPOTS.grows.x, K_SPOTS.grows.y, 10);
  kit.label("k < 1: fades", 20).at(K_SPOTS.fades.x, K_SPOTS.fades.y, 10);
  const count = kit.label("", 20);
  count.at(K_SPOTS.grows.x, K_SPOTS.grows.y - 55, 20);
  // The town lights up as power is delivered.
  const windows = Array.from({ length: 8 }, (_, i) => {
    const x = 660 + i * 34;
    const tall = 40 + (i % 3) * 16;
    kit.place(kit.box("#3b4168", 28, 34, tall), x, 440, tall / 2);
    return kit.place(kit.box("#4a5578", 14, 14, 5), x, 440, tall + 3);
  });
  const town = kit.label("", 19);
  town.at(780, 380, 60);

  return ({ current: state }: { current: ReactorState }) => {
    const power = powerOf(state);
    const glow = Math.min(1, power / meterTop(data));
    pool.emissive.setRGB(0.04 * glow, 0.2 * glow, 0.45 * glow);
    for (const { bank, bars, label } of rods) {
      rodBoxes(bank, Math.max(0.04, state.depth[bank])).forEach((box, i) => {
        const long = box.y1 - box.y0 + 30;
        bars[i]!.scale.z = long / 100;
        kit.place(bars[i]!, (box.x0 + box.x1) / 2, box.y0 - 30 + long / 2, 28);
      });
      label.set(`${bank === "left" ? "Left" : "Right"} rods ${Math.round(state.depth[bank] * 100)} %`);
      label.at(bank === "left" ? 190 : 450, CORE.y1 + 40, 20);
    }
    neutrons.set(state.neutrons, undefined, 20);
    const top = meterY(data, power);
    const long = Math.max(2, POWER_METER.y1 - top);
    needle.scale.z = long / 100;
    kit.place(needle, POWER_METER.x, POWER_METER.y1 - long / 2, 14);
    needle.material.color.set(power > data.band[1] ? "#ff6b5a" : power < data.band[0] ? "#8fa3c8" : "#3ed6a5");
    reading.set(`${power.toFixed(0)} fissions/s`);
    reading.at(POWER_METER.x, POWER_METER.y1 + 30, 30);
    count.set(`${state.neutrons.length} neutrons`);
    const share = Math.min(1, state.powered / data.needed);
    windows.forEach((window, i) => (window.material = i < Math.floor(share * 8) ? kit.flat("#ffd23f") : kit.paint("#4a5578")));
    town.set(`Town ${Math.round(share * 100)} % powered`);
    fx(state.fx, 36);
  };
}

export const createReactorView = (options: ViewOptions) => createPlaneView<ReactorState>(options, { plane: "floor", theme: "night", build, events: (state) => state.events });
