import { createPlaneView, type Kit, type StagePoint } from "../../../game-engine/play3d/three/plane";
import type { FrameView, ViewOptions } from "../../../game-engine/play3d/types";
import { calculateEchoDelay } from "../../../physics/waves";
import { ECHO_SHOW, RULER, THERMOMETER_WALL, answerFor, huntDone, huntOf, mothEcho, rulerX, soundSpeedAt, type BatState } from "./rules";

const BAT = Object.freeze({ x: RULER.x0, y: 280 });
const delayText = (seconds: number) => (seconds < 0.2 ? `${(seconds * 1000).toFixed(1)} ms` : `${seconds.toFixed(3)} s`);

function bat(kit: Kit) {
  const body = kit.group();
  kit.critter("#8b6fd6", 24, body);
  for (const side of [-1, 1]) {
    const ear = kit.cone("#8b6fd6", 8, 20, body);
    ear.position.set(kit.u(side * 13), kit.u(25), 0);
    ear.rotation.z = -side * 0.35;
  }
  const wings = [-1, 1].map((side) => {
    const wing = kit.group(body);
    for (const [dx, h] of [[26, 34], [46, 26]] as const) {
      const flap = kit.cone("#5b44a8", 14, h, wing);
      flap.position.set(kit.u(side * dx), kit.u(-6), kit.u(-8));
      flap.rotation.z = Math.PI + side * 0.25;
      flap.scale.z = 0.25;
    }
    return { side, wing };
  });
  return { body, wings };
}

function moth(kit: Kit) {
  const body = kit.group();
  kit.critter("#ffd98a", 14, body);
  for (const side of [-1, 1]) {
    const wing = kit.ball("#fff2cf", 13, body);
    wing.scale.set(1, 0.7, 0.2);
    wing.position.set(kit.u(side * 20), kit.u(7), kit.u(-4));
  }
  return body;
}

function buildScene(kit: Kit, level: number) {
  const hunt = huntOf(level);
  const cave = hunt.kind === "cave";
  const thermometer = hunt.kind === "thermometer";
  const { minimum, maximum } = hunt.scale;
  kit.ground(RULER.y + 74, "#2c2650");
  if (cave) {
    for (let i = 0; i < 12; i += 1) {
      const spike = kit.cone("#3a3366", 20 + (i % 3) * 8, 44 + ((i * 7) % 4) * 14);
      spike.rotation.z = Math.PI;
      kit.place(spike, 20 + i * 86, 22, -80);
    }
    if (hunt.wall !== null) {
      const x = rulerX(level, hunt.wall);
      kit.place(kit.box("#6a5a8c", 26, 190, 60), x + 14, RULER.y - 95, -20);
      kit.label("Cave wall", 22).at(x - 20, RULER.y - 206, 40);
    }
  } else {
    // The canyon: the cliff you stand on. The far side is what you are looking for.
    kit.place(kit.box("#a8653c", 150, 180, 80), BAT.x - 95, RULER.y, -40);
    if (thermometer) {
      kit.place(kit.box("#6a5a8c", 30, 190, 60), 905, RULER.y - 95, -50);
      kit.label(`Wall ${THERMOMETER_WALL} m away`, 24).at(800, RULER.y - 212, 20);
    }
  }

  // The ruler: metres, or degrees on the thermometer.
  kit.rod(kit.flat("#e9e2ff"), 7).span({ x: RULER.x0, y: RULER.y }, { x: RULER.x1, y: RULER.y }, 0);
  const every = cave ? 5 : thermometer ? 10 : 100;
  const first = cave ? 0 : Math.ceil(minimum / every) * every;
  for (let value = first; value <= maximum; value += every) {
    const x = rulerX(level, value);
    kit.place(kit.box(kit.flat("#e9e2ff"), 3, 20, 4), x, RULER.y, 4);
    kit.label(`${value}${thermometer ? " °C" : " m"}`, 22).at(x, RULER.y + 30, 30);
  }
  if (cave) for (let value = 0; value <= maximum; value += 1) kit.place(kit.box(kit.flat("#8f86c0"), 2, 11, 4), rulerX(level, value), RULER.y, 3);

  const flyer = bat(kit);
  kit.place(flyer.body, BAT.x, BAT.y, 20);
  const chirp = kit.dots("#e9e2ff", 2.6, 80);

  const pointer = kit.rod(kit.flat("#ff8fd0"), 6);
  const target = kit.ring(kit.flat("#ff8fd0"), thermometer ? 12 : 22, 3);
  const value = kit.label("", 28);
  const found = hunt.moths.map((_, index) => {
    if (cave) return moth(kit);
    const flag = kit.group();
    kit.box(kit.flat("#3ed6a5"), 14, 150, 14, flag);
    flag.visible = index < 0;
    return flag;
  });
  const clock = kit.label("", 30, "#ffffff", "rgb(30 20 70 / 94%)");
  const clockNote = kit.label("", 22, "#e9e2ff", "rgb(30 20 70 / 80%)");
  const timeBar = kit.box(kit.flat("#ffd23f"), 1, 8, 6);
  const sparks = kit.bits();

  return ({ current: state, time, reducedMotion }: FrameView<BatState>) => {
    const t = reducedMotion ? 0 : time;
    flyer.body.position.y = kit.pos(BAT.x, BAT.y + Math.sin(t * 4) * 4).y;
    for (const { side, wing } of flyer.wings) wing.rotation.z = side * Math.sin(t * 11) * 0.22;

    const x = rulerX(level, state.marker);
    pointer.span({ x, y: 230 }, { x, y: RULER.y }, 10);
    kit.place(target, x, 208, 10);
    value.set(`${state.marker.toFixed(thermometer || cave ? 1 : 0)}${thermometer ? " °C" : " m"}`);
    value.at(Math.min(870, Math.max(150, x)), 178, 40);

    // Only what has already been found is shown: where the next one hides is for the echo to tell.
    found.forEach((object, index) => {
      object.visible = index < state.caught;
      if (!object.visible) return;
      const at = answerFor(level, index);
      kit.place(object, rulerX(level, at), cave ? 305 - (index % 2) * 34 : RULER.y - 75, -6);
    });

    const waiting = state.clickedAt !== null && !huntDone(state, level);
    const age = waiting ? state.time - state.clickedAt! : 0;
    const rings: StagePoint[] = [];
    if (waiting && age < 0.7) {
      for (let ring = 0; ring < 3; ring += 1) {
        const r = 36 + ((age * 90 + ring * 18) % 60);
        for (let i = 0; i <= 14; i += 1) {
          const angle = (i / 14 - 0.5) * 1.5;
          rings.push({ x: BAT.x + r * Math.cos(angle), y: BAT.y + r * Math.sin(angle) });
        }
      }
    }
    chirp.set(rings, undefined, 20);
    const part = Math.min(1, age / ECHO_SHOW);
    if (!waiting) {
      clock.set("Echo clock: press Click");
      clockNote.set("");
    } else {
      const delays = [mothEcho(level, state.caught), ...(hunt.wall !== null ? [calculateEchoDelay(hunt.wall, soundSpeedAt(level))] : [])].sort((a, b) => a - b);
      clock.set(part < 1 ? "Listening…" : `Echo${delays.length > 1 ? "es" : ""} after ${delays.map(delayText).join(" and ")}`);
      clockNote.set(part < 1 || delays.length < 2 ? "" : "The moth is nearer than the wall");
    }
    clock.at(480, 100, 40);
    clockNote.at(480, 138, 40);
    timeBar.visible = waiting && part < 1;
    timeBar.scale.x = Math.max(0.01, part * 260);
    kit.place(timeBar, 350 + (part * 260) / 2, 130, 40);
    sparks(state.fx, 60);
  };
}

export const createBatView = (options: ViewOptions) =>
  createPlaneView<BatState>(options, { plane: "wall", theme: (level) => (huntOf(level).kind === "cave" ? "night" : huntOf(level).celsius < 0 ? "snow" : "evening"), build: (kit, level) => buildScene(kit, level), events: (state) => state.events });
