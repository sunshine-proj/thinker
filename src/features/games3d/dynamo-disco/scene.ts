import { createPlaneView, type Kit } from "../../../game-engine/play3d/three/plane";
import type { ViewOptions } from "../../../game-engine/play3d/types";
import { APPLIANCES, APPLIANCE_SPOTS, PARTIES, WORKING_MAX, WORKING_MIN, voltageOf, type DiscoState } from "./rules";

const FLOOR = 430;
const COLOURS = ["#ffd23f", "#ff8fb1", "#3ed6a5", "#7fd0ff"];

function build(kit: Kit, level: number) {
  const party = PARTIES[level]!;
  kit.ground(FLOOR, "#1f3a4a", 240);
  for (const [x, size] of [[40, 220], [130, 260], [900, 240], [985, 200]] as const) kit.tree(x, FLOOR, size, -90, "#1f5a3a");

  // Fairy lights strung between the trees.
  const wire = (t: number) => ({ x: 120 + 760 * t, y: 90 + 160 * t * (1 - t) });
  for (let i = 0; i < 17; i += 1) kit.rod("#4a5578", 2).span(wire(i / 17), wire((i + 1) / 17), -30);
  const bulbs = Array.from({ length: 18 }, (_, i) => {
    const bulb = kit.ball("#3b3f66", 8);
    const at = wire(i / 17);
    return kit.place(bulb, at.x, at.y + 9, -30);
  });
  kit.rod("#8fa3c8", 2).span({ x: 700, y: -40 }, { x: 700, y: 120 });
  const mirror = kit.own("#8fa3c8");
  const mirrorBall = kit.ball(mirror, 30);
  kit.place(mirrorBall, 700, 150);
  const spots = kit.dots("#ffffff", 5, 14);
  const speaker = kit.place(kit.box("#1d2440", 64, 110, 60), 842, 335);
  const cones = [315, 362].map((y, i) => kit.place(kit.ball("#3b3f66", 17 + i * 4), 842, y, 24));
  const smoker = kit.place(kit.box("#3b3f66", 80, 44, 50), 640, 392);
  kit.place(kit.box("#1d2440", 26, 14, 20), 682, 386);

  const wheels = [170, 300].map((x) => {
    const wheel = kit.group();
    kit.ring("#e9f3ff", 38, 4, wheel);
    for (let s = 0; s < 3; s += 1) kit.turn(kit.box("#e9f3ff", 72, 2.5, 3, wheel), (s * Math.PI) / 3);
    return kit.place(wheel, x, 390);
  });
  const frame = (a: [number, number], b: [number, number]) => kit.rod("#ff6b5a", 7).span({ x: a[0], y: a[1] }, { x: b[0], y: b[1] }, 8);
  frame([170, 390], [235, 340]);
  frame([235, 340], [300, 390]);
  frame([235, 340], [220, 390]);
  frame([220, 390], [170, 390]);
  kit.place(kit.box("#ffd23f", 24, 18, 20), 200, 346, 14);
  kit.rod("#ffd23f", 2.5).span({ x: 212, y: 346 }, { x: 420, y: 424 }, 14, 40);
  kit.rod("#ffd23f", 2.5).span({ x: 420, y: 424 }, { x: 602, y: 400 }, 40, 20);
  const pip = kit.group();
  kit.can("#2d6a9f", 16, 40, pip);
  kit.critter("#ffcf99", 22, pip).position.y = kit.u(40);
  kit.cone("#e2463b", 18, 20, pip).position.y = kit.u(68);

  const names = APPLIANCES.map((_, index) => {
    const spot = APPLIANCE_SPOTS[index]!;
    const label = kit.label("", 19);
    label.at(spot.x, spot.y + (index === 0 ? -50 : 60), 50);
    return label;
  });
  const fx = kit.bits();

  return ({ current: state, time, reducedMotion }: { current: DiscoState; time: number; reducedMotion: boolean }) => {
    const voltage = voltageOf(state);
    const working = (index: number) => state.on[index] === true && voltage >= WORKING_MIN && voltage <= WORKING_MAX;
    const glow = (index: number) => (state.on[index] ? Math.min(1.3, (voltage / 12) ** 2) : 0);
    const flicker = voltage > WORKING_MAX && !reducedMotion ? 0.5 + 0.5 * Math.sin(time * 60) : 1;
    const lights = glow(0) * flicker;
    bulbs.forEach((bulb, i) => {
      bulb.material = lights > 0.3 ? kit.flat(COLOURS[i % 4]!) : kit.paint("#3b3f66");
      bulb.scale.setScalar(0.8 + 0.35 * Math.min(1, lights));
    });
    mirror.color.set(working(1) ? "#e9f3ff" : "#8fa3c8");
    mirror.emissive.set(glow(1) * flicker > 0.3 ? "#6a7aa8" : "#000000");
    spots.mesh.visible = glow(1) > 0.3;
    spots.set(Array.from({ length: 14 }, (_, i) => {
      const angle = i * 0.9 + (reducedMotion ? 0 : state.wheel * 0.02);
      return { x: 700 + Math.cos(angle) * (90 + i * 18), y: 300 + Math.sin(angle) * 60 };
    }), () => flicker, -50);
    const pulse = working(2) && !reducedMotion ? 1 + 0.1 * Math.sin(time * 14) : 1;
    speaker.material = kit.paint("#1d2440");
    for (const cone of cones) {
      cone.material = kit.paint(state.on[2] ? "#7b5cff" : "#3b3f66");
      cone.scale.set(pulse, pulse, 0.5);
    }
    smoker.material = kit.paint(state.on[3] ? "#5ab4ff" : "#3b3f66");
    for (const wheel of wheels) kit.turn(wheel, reducedMotion ? 0 : state.wheel);
    kit.place(pip, 235, 320 - (state.sinceStroke < 0.2 && !reducedMotion ? 5 : 0), 8);
    names.forEach((label, index) => {
      label.set(`${APPLIANCES[index]!.key} · ${APPLIANCES[index]!.name}: ${state.on[index] ? (working(index) ? "ON ✓" : "ON") : "off"}${party.needs.includes(index) ? " ★" : ""}`);
    });
    fx(state.fx, 50);
  };
}

export const createDiscoView = (options: ViewOptions) => createPlaneView<DiscoState>(options, { plane: "wall", theme: "night", build, events: (state) => state.events });
