import { createPlaneView, type Kit } from "../../../game-engine/play3d/three/plane";
import type { ViewOptions } from "../../../game-engine/play3d/types";
import { BAND, DIAL, MAX_WATTS, START, nightOf } from "./nights";
import { DAYS, PALACE, SLOTS, SLOT_SPOTS, isNight, palaceAir, palaceHeat, windSide, type DefenceId, type PalaceState, type Slot } from "./rules";

type Frame = { current: PalaceState; time: number; reducedMotion: boolean };

function startButton(kit: Kit, x: number, y: number) {
  const button = kit.group();
  kit.ball("#2bd98a", 40, button).scale.z = 0.3;
  const text = kit.label("Start ▶", 22, "#1d2440", "rgb(255 255 255 / 92%)", button);
  text.sprite.position.z = kit.u(30);
  kit.place(button, x, y, 75);
  return button;
}

function defence(kit: Kit, slot: Slot, id: DefenceId) {
  const spot = SLOT_SPOTS[slot];
  const made = kit.group();
  if (id === "parasol") {
    kit.place(kit.cone("#ff6b5a", 130, 60, made), spot.x, spot.y - 20, 40);
    kit.rod("#7a4a1a", 8, made).span({ x: spot.x, y: spot.y - 10 }, { x: spot.x, y: spot.y + 50 }, 40);
  } else if (id === "foil") {
    for (const side of [-1, 1]) kit.rod("#dfe8f5", 14, made).span({ x: spot.x + side * 120, y: spot.y + 50 }, { x: spot.x, y: spot.y - 20 }, 60);
  } else if (id === "snow-wall") {
    for (let row = 0; row < 4; row += 1) for (let column = 0; column < 2; column += 1) kit.place(kit.box("#ffffff", 26, 28, 50, made), spot.x - 14 + column * 28 + (row % 2) * 6, spot.y + 90 - row * 30, 20);
  } else if (id === "fan") {
    kit.rod("#4a5578", 10, made).span({ x: spot.x, y: spot.y }, { x: spot.x, y: spot.y + 110 }, 20);
    const rotor = kit.group(made);
    for (let blade = 0; blade < 3; blade += 1) {
      const arm = kit.group(rotor);
      arm.rotation.z = (blade * 2 * Math.PI) / 3;
      kit.box("#4dabf7", 44, 14, 6, arm).position.x = kit.u(24);
    }
    kit.place(rotor, spot.x, spot.y, 40);
    return { made, rotor };
  } else {
    kit.place(kit.box("#e8c15a", 260, 18, 130, made), spot.x, spot.y - 6, 20);
  }
  return { made, rotor: null };
}

function buildDay(kit: Kit, level: number) {
  const day = DAYS[level]!;
  kit.ground(450, day.groundCelsius > 10 ? "#a8c66c" : "#eef6ff");
  if (day.cave) {
    const x = day.cave.side === "west" ? 70 : 890;
    kit.place(kit.ball("#cfe6ff", 80), x, 450, -60);
    kit.place(kit.ball("#1f3a6a", 34), x, 440, 20);
    kit.label(`cave ${day.cave.celsius} °C`, 18).at(x, 340, 40);
  }
  const sun = kit.ball(kit.flat("#ffd23f"), 30);
  const palace = kit.group();
  for (const [dx, width, height] of [[-100, 40, 150], [-50, 50, 200], [0, 60, 250], [50, 50, 200], [100, 40, 150]] as const) {
    kit.box("#bfe9ff", width, height, width, palace).position.set(kit.u(dx), kit.u(height / 2), 0);
    kit.cone("#6fc3f5", width * 0.62, 40, palace).position.set(kit.u(dx), kit.u(height + 20), 0);
  }
  const puddle = kit.place(kit.box("#5ab4ff", 340, 6, 120), 480, 449);
  const spots = SLOTS.map((slot) => {
    const marker = kit.ring("#ffffff", 28, 4);
    kit.place(marker, SLOT_SPOTS[slot].x, SLOT_SPOTS[slot].y, 90);
    const made = new Map<DefenceId, ReturnType<typeof defence>>();
    for (const id of ["parasol", "foil", "snow-wall", "fan", "straw"] as const) made.set(id, defence(kit, slot, id));
    const name = kit.label("", 17);
    name.at(SLOT_SPOTS[slot].x, SLOT_SPOTS[slot].y + (slot === "floor" ? 40 : -52), 100);
    return { slot, marker, made, name };
  });
  const arrows = { sun: kit.arrow("#ffb000", 10), air: kit.arrow("#ff7a1a", 10), cold: kit.arrow("#3aa0ff", 10), ground: kit.arrow("#e2463b", 10) };
  const watts = { sun: kit.label("", 18), air: kit.label("", 18), ground: kit.label("", 18) };
  watts.sun.at(320, 135, 40);
  watts.ground.at(630, 510, 100);
  const start = startButton(kit, 860, 470);
  const bits = kit.bits();

  return ({ current: state, time, reducedMotion }: Frame) => {
    const progress = state.phase === "setup" ? 0.5 : state.day;
    const sunX = 860 - 760 * progress;
    const sunY = 240 - 180 * Math.sin(Math.PI * progress);
    kit.place(sun, sunX, sunY, -40);
    const scale = Math.cbrt(Math.max(0.001, state.ice / PALACE.massKilograms));
    kit.place(palace, 480, 450);
    palace.scale.setScalar(scale);
    puddle.scale.x = 1.25 - 0.25 * scale;
    for (const { slot, marker, made, name } of spots) {
      const placed = state.placed[slot];
      marker.visible = placed === null;
      name.set(placed ? placed.replace("-", " ") : `❄ ${slot}`);
      for (const [id, item] of made) {
        item.made.visible = placed === id;
        if (item.rotor && !reducedMotion) item.rotor.rotation.z = time * 14;
      }
    }
    const heat = palaceHeat(level, state.placed, progress);
    const reach = (value: number) => Math.min(1, Math.sqrt(Math.abs(value)) / 45);
    // Arrows are as long as their share of heat; one pointing away carries heat out.
    const draw = (arrow: (typeof arrows)["sun"], from: { x: number; y: number }, to: { x: number; y: number }, value: number) => {
      const [a, b] = value >= 0 ? [from, to] : [to, from];
      const share = reach(value);
      arrow.object.visible = Math.abs(value) >= 5;
      if (arrow.object.visible) arrow.span({ x: b.x - (b.x - a.x) * share, y: b.y - (b.y - a.y) * share }, b, 110);
    };
    draw(arrows.sun, { x: sunX, y: sunY + 30 }, { x: 480, y: 440 - 230 * scale }, heat.sun);
    const air = palaceAir(day, state.placed, progress);
    const side = (["west", "east"] as const).find((candidate) => state.placed[candidate] === "fan") ?? windSide(day, progress);
    const from = { x: side === "west" ? 150 : 810, y: 270 };
    const to = { x: side === "west" ? 390 : 570, y: 270 };
    arrows.air.object.visible = arrows.cold.object.visible = false;
    draw(air.celsius < 0 ? arrows.cold : arrows.air, from, to, heat.air);
    draw(arrows.ground, { x: 560, y: 535 }, { x: 560, y: 455 }, heat.ground);
    watts.sun.set(`sun ${Math.round(heat.sun)} W`);
    watts.air.set(`air ${Math.round(heat.air)} W`);
    watts.air.at(side === "west" ? 190 : 770, 232, 100);
    watts.ground.set(`ground ${Math.round(heat.ground)} W`);
    start.visible = state.phase === "setup";
    bits(state.fx, 80);
  };
}

const gauge = (celsius: number) => 430 - ((Math.min(30, Math.max(10, celsius)) - 10) / 20) * 300;

function buildNight(kit: Kit) {
  kit.ground(450, "#dbe9fb");
  kit.place(kit.box("#8b5a2b", 280, 170, 80), 420, 365);
  for (const side of [-1, 1]) kit.rod("#5c3a1e", 22).span({ x: 420 + side * 165, y: 290 }, { x: 420, y: 190 }, 30);
  const glass = kit.flat("#ffd23f");
  kit.place(kit.box(glass, 90, 70, 6), 360, 350, 44);
  const keeper = kit.place(kit.critter("#ffd8a8", 24), 480, 390, 60);
  const flame = kit.cone(kit.flat("#ff7a1a"), 18, 50);
  // The cabin's thermometer with the comfort band.
  kit.rod("#ffffff", 26).span({ x: 130, y: 120 }, { x: 130, y: 440 });
  kit.place(kit.box("#2bd98a", 50, gauge(BAND.low) - gauge(BAND.high), 8), 130, (gauge(BAND.low) + gauge(BAND.high)) / 2, 6);
  const mercury = kit.rod("#e2463b", 14);
  const inside = kit.label("", 22);
  inside.at(250, 140, 40);
  const outside = kit.label("", 20);
  outside.at(480, 140, 40);
  const clock = kit.label("", 20);
  clock.at(480, 172, 40);
  // The heater dial: drag it up and down.
  kit.rod("#39415c", 16).span({ x: DIAL.x, y: DIAL.bottom - DIAL.height }, { x: DIAL.x, y: DIAL.bottom }, 20);
  const filled = kit.rod("#ff7a1a", 20);
  const knob = kit.ball("#ffffff", 22);
  const dial = kit.label("", 20);
  dial.at(DIAL.x - 140, 150, 40);
  const start = startButton(kit, START.x, START.y);

  return ({ current: state, time, reducedMotion }: Frame) => {
    const cabin = state.cabin!;
    const y = DIAL.bottom - (cabin.heaterWatts / MAX_WATTS) * DIAL.height;
    filled.span({ x: DIAL.x, y: DIAL.bottom }, { x: DIAL.x, y: Math.min(DIAL.bottom - 1, y) }, 22);
    kit.place(knob, DIAL.x, y, 34);
    dial.set(`heater ${Math.round(cabin.heaterWatts)} W`);
    mercury.span({ x: 130, y: 440 }, { x: 130, y: gauge(cabin.temperature) }, 14);
    inside.set(`cabin ${cabin.temperature.toFixed(1)} °C`);
    clock.set(`${(cabin.seconds / 3600).toFixed(1)} h of 6`);
    const heat = cabin.heaterWatts / MAX_WATTS;
    flame.visible = heat > 0.02;
    flame.scale.y = heat * (reducedMotion ? 1 : 0.9 + 0.1 * Math.sin(time * 17)) + 0.2;
    kit.place(flame, 540, 440 - 25 * flame.scale.y, 60);
    keeper.scale.setScalar(cabin.temperature < BAND.low ? 0.85 : 1);
    start.visible = !cabin.running;
    return outside;
  };
}

function buildScene(kit: Kit, level: number) {
  if (!isNight(level)) return buildDay(kit, level);
  const night = nightOf(level - DAYS.length);
  const update = buildNight(kit);
  return (frame: Frame) => update(frame).set(`outside ${night.outside(frame.current.cabin!.seconds).toFixed(1)} °C${night.conductance(frame.current.cabin!.seconds) > night.conductance(0) ? " · wind!" : ""}`);
}

export const createPalaceView = (options: ViewOptions) => createPlaneView<PalaceState>(options, { plane: "wall", theme: (level) => (isNight(level) ? "night" : "snow"), build: (kit, level) => buildScene(kit, level), events: (state) => state.events });
