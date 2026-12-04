import { createPlaneView, type Kit } from "../../../game-engine/play3d/three/plane";
import type { ViewOptions } from "../../../game-engine/play3d/types";
import { BATCHES, GOLDEN_HIGH, GOLDEN_LOW, KNOB, PAN, kernelSpot, type PopcornState } from "./rules";

const SCALE = Object.freeze({ x: 80, top: 100, bottom: 400 });
const degreeY = (celsius: number) => SCALE.bottom - ((Math.min(350, Math.max(-20, celsius)) + 20) / 370) * (SCALE.bottom - SCALE.top);

function buildScene(kit: Kit, level: number) {
  const batch = BATCHES[level]!;
  const cold = batch.airCelsius < 0;
  kit.ground(440, cold ? "#e9f3ff" : "#7fbf5a");
  // The camp stove, its flames and the pan.
  kit.place(kit.box("#4a5578", 220, 50, 90), PAN.x, PAN.y + 85);
  const flames = [-3, -2, -1, 0, 1, 2, 3].map((i) => {
    const flame = kit.cone(kit.flat(i % 2 ? "#ffd23f" : "#5ab4ff"), 9, 50);
    return { flame, x: PAN.x + i * 26 };
  });
  const metal = kit.own("#5a6478");
  const pan = kit.group();
  kit.box(metal, PAN.width, 26, 80, pan).position.set(0, 0, 0);
  kit.box("#1d2440", 120, 12, 16, pan).position.x = kit.u(PAN.width / 2 + 55);
  const kernels = kit.dots("#f2b31f", 9, batch.kernels);
  // A bowl that fills, and a queue of hungry animals.
  kit.place(kit.can("#ff6b5a", 42, 44, undefined, 66), 700, 400, 20);
  const popped = kit.dots("#fff6d8", 12, batch.kernels);
  const queue = Array.from({ length: Math.max(1, Math.round(batch.needed / 7)) }, (_, i) =>
    kit.place(kit.critter(cold ? "#f2f5fa" : ["#a0522d", "#c98a3c", "#8a6a4a"][i % 3]!, 30), 800 + (i % 2) * 70, 250 + Math.floor(i / 2) * 75, -20),
  );
  // Thermometer with the golden zone.
  kit.rod("#ffffff", 26).span({ x: SCALE.x, y: SCALE.top - 8 }, { x: SCALE.x, y: SCALE.bottom + 8 });
  kit.place(kit.box("#ffd23f", 48, degreeY(GOLDEN_LOW) - degreeY(GOLDEN_HIGH), 8), SCALE.x, (degreeY(GOLDEN_LOW) + degreeY(GOLDEN_HIGH)) / 2, 6);
  const mercury = kit.rod("#e2463b", 14);
  const reading = kit.label("", 20);
  reading.at(150, 76, 40);
  // The flame knob.
  // Controls drawn on the ground are lifted in front of it.
  kit.rod("#e8eeff", 14).span({ x: KNOB.x, y: KNOB.y }, { x: KNOB.x + KNOB.width, y: KNOB.y }, 70);
  const level2 = kit.rod("#ff7a1a", 18);
  const knob = kit.ball("#ffffff", 18);
  const power = kit.label("", 18);
  power.at(KNOB.x + KNOB.width / 2, KNOB.y + 38, 80);
  const bits = kit.bits();

  return ({ current: state, time, reducedMotion }: { current: PopcornState; time: number; reducedMotion: boolean }) => {
    const flicker = reducedMotion ? 1 : 0.9 + 0.1 * Math.sin(time * 23);
    for (const { flame, x } of flames) {
      const height = (0.15 + state.flame) * flicker;
      flame.visible = state.flame > 0.01;
      flame.scale.y = height;
      kit.place(flame, x, PAN.y + 60 - 25 * height, 50);
    }
    const glow = Math.min(1, Math.max(0, (state.pan - 150) / 200));
    metal.color.setRGB(0.1 + 0.8 * glow, 0.13, 0.19 - 0.12 * glow);
    const shake = state.shaking > 0 && !reducedMotion ? Math.sin(state.shaking * 60) * 8 : 0;
    kit.place(pan, PAN.x + shake, PAN.y + 18);
    kernels.set(
      state.order.flatMap((index, place) => {
        if (state.kernels[index]?.status !== "waiting") return [];
        const spot = kernelSpot(place, batch.bottomSlots);
        const hop = state.shaking > 0 && !reducedMotion ? -12 * Math.abs(Math.sin(state.shaking * 20 + place)) : 0;
        return [{ x: spot.x + shake, y: spot.y + hop }];
      }),
      undefined,
      44,
    );
    popped.set(Array.from({ length: state.popped }, (_, i) => ({ x: 655 + (i % 7) * 15 + (Math.floor(i / 7) % 2) * 7, y: 376 - Math.floor(i / 7) * 14 })), undefined, 60);
    queue.forEach((animal, i) => animal.scale.setScalar(state.popped >= ((i + 1) * batch.needed) / queue.length ? 1.15 : 0.9));
    mercury.span({ x: SCALE.x, y: SCALE.bottom }, { x: SCALE.x, y: degreeY(state.pan) }, 14);
    reading.set(`Pan ${Math.round(state.pan)} °C`);
    level2.span({ x: KNOB.x, y: KNOB.y }, { x: KNOB.x + Math.max(1, KNOB.width * state.flame), y: KNOB.y }, 74);
    kit.place(knob, KNOB.x + KNOB.width * state.flame, KNOB.y, 84);
    power.set(`flame ${Math.round(state.flame * 100)} %`);
    bits(state.fx, 60);
  };
}

export const createPopcornView = (options: ViewOptions) => createPlaneView<PopcornState>(options, { plane: "wall", theme: (level) => (BATCHES[level]!.airCelsius < 0 ? "night" : "day"), build: (kit, level) => buildScene(kit, level), events: (state) => state.events });
