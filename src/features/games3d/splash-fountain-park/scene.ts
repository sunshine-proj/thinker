import { createPlaneView, type Kit } from "../../../game-engine/play3d/three/plane";
import type { FrameView, ViewOptions } from "../../../game-engine/play3d/types";
import { STANDARD_GRAVITY } from "../../../physics/core";
import { DIVER_TARGET_ATM, type PressureCase } from "./pressure";
import { caseOf, jetOf, landingAt, nozzleSpot, parkOf, toStage, type ParkState } from "./rules";

const GROUND = 480;

function buildPark(kit: Kit, level: number) {
  const park = parkOf(level);
  kit.ground(GROUND, "#5cb86a", 200, 20);
  for (const target of park.targets) {
    if (target.kind === "picnic") {
      const left = toStage(target.from, 0);
      const right = toStage(target.to, 0);
      kit.place(kit.box("#ff6b5a", right.x - left.x, 8, 40), (left.x + right.x) / 2, GROUND - 4, 20);
      kit.label("picnic: keep dry", 15).at((left.x + right.x) / 2, GROUND - 28, 40);
    } else if (target.kind === "visitor") {
      const spot = toStage(target.x, target.base);
      kit.place(kit.critter("#7b5cff", 17), spot.x, spot.y - 18, 20);
      kit.label(target.name, 15).at(spot.x, spot.y - 52, 40);
    } else {
      const spot = toStage(park.nozzles[target.nozzle]!.x, target.height);
      if (target.kind === "bell") kit.place(kit.cone("#ffd23f", 13, 20), spot.x, spot.y - 8, 10);
      else {
        kit.place(kit.box("#8b5a2b", 30, 9, 18), spot.x, spot.y - 6, 10);
        for (const side of [-6, 6]) kit.place(kit.ball("#fff6d8", 5), spot.x + side, spot.y - 14, 12);
      }
      kit.label(`${target.kind} ${target.height} m`, 14).at(spot.x + 62, spot.y - 8, 40);
    }
  }
  // Hills under nozzles and visitors.
  for (const block of [...park.nozzles, ...park.targets.flatMap((t) => (t.kind === "visitor" ? [t] : []))]) {
    if (block.base <= 0) continue;
    const top = toStage(block.x, block.base);
    kit.place(kit.box("#c9a26b", 52, GROUND - top.y, 40), top.x, (GROUND + top.y) / 2, 0);
  }
  const legs = [kit.rod("#8b5a2b", 7), kit.rod("#8b5a2b", 7)];
  const pipe = kit.rod("#3f7fd1", 6);
  const tank = kit.group();
  kit.box("#e9f3ff", 54, 52, 44, tank);
  kit.box("#5ab4ff", 56, 34, 46, tank).position.y = -kit.u(9);
  const tankText = kit.label("", 17);
  const waterLine = kit.dots("#3f5a8c", 2, 60);
  const nozzles = park.nozzles.map((nozzle) => {
    const spot = nozzleSpot(nozzle);
    const body = kit.own("#3a3f5c");
    kit.place(kit.box(body, 20, 20, 24), spot.x, spot.y - 8, 20);
    if (nozzle.aim !== "up") kit.rod("#3a3f5c", 8).span({ x: spot.x, y: spot.y - 14 }, { x: spot.x + (nozzle.aim === "right" ? 14 : -14), y: spot.y - 28 }, 22);
    const mark = kit.ring(kit.flat("#ffd23f"), 18, 3);
    kit.place(mark, spot.x, spot.y - 10, 34);
    const text = kit.label("", 14);
    text.at(spot.x, spot.y + 26, 70);
    return { body, mark, text, water: kit.dots("#5ab4ff", 4.5, 60) };
  });
  const say = kit.caption(600, 80, 58, 17);
  const sparks = kit.bits();

  return ({ current: state }: FrameView<ParkState>) => {
    const spot = toStage(1, state.tank);
    kit.place(tank, spot.x, spot.y + 12, 0);
    legs.forEach((leg, i) => leg.span({ x: spot.x + (i ? 20 : -20), y: spot.y + 36 }, { x: spot.x + (i ? 20 : -20), y: GROUND }, 0));
    pipe.span({ x: spot.x, y: spot.y + 36 }, { x: spot.x, y: GROUND }, 10);
    tankText.set(`tank ${state.tank.toFixed(2)} m`);
    tankText.at(spot.x + 20, spot.y - 32, 40);
    waterLine.set(Array.from({ length: 60 }, (_, i) => ({ x: spot.x + 40 + i * 15, y: spot.y })).filter((p) => p.x < 950), undefined, -20);
    const flowing = state.phase !== "editing";
    park.nozzles.forEach((nozzle, index) => {
      const view = nozzles[index]!;
      const choice = state.pipes[index]!;
      view.body.color.set(choice === "cap" ? "#9aa9c9" : "#3a3f5c");
      view.mark.visible = index === state.selected && !flowing;
      view.text.set(choice === "cap" ? "capped" : `${choice} pipe`);
      const jet = flowing ? jetOf(nozzle, choice, state.tank) : null;
      const base = nozzleSpot(nozzle);
      let points: { x: number; y: number }[] = [];
      if (jet && jet.speed > 0 && nozzle.aim === "up") {
        points = Array.from({ length: 60 }, (_, i) => ({ x: base.x, y: base.y - 16 + ((toStage(nozzle.x, jet.top!).y - base.y + 16) * i) / 59 }));
      } else if (jet && jet.speed > 0) {
        const vx = (nozzle.aim === "right" ? 1 : -1) * jet.speed * Math.SQRT1_2;
        const vy = jet.speed * Math.SQRT1_2;
        const total = Math.abs(((landingAt(nozzle, jet, 0) ?? nozzle.x) - nozzle.x) / vx);
        points = Array.from({ length: 60 }, (_, i) => {
          const t = (total * i) / 59;
          return toStage(nozzle.x + vx * t, nozzle.base + vy * t - 0.5 * STANDARD_GRAVITY * t * t);
        });
      }
      view.water.set(points, choice === "narrow" ? () => 0.6 : undefined, 26);
    });
    say(state.judgement?.problem ?? (state.won ? "Splashtastic!" : park.goal));
    sparks(state.fx, 40);
  };
}

/** A tall pane of water or air with the thing that is dragged up and down it. */
function buildPressure(kit: Kit, entry: PressureCase) {
  const tower = entry.kind === "tower";
  const [low, high] = [entry.knobs.value.minimum, entry.knobs.value.maximum];
  const yOf = (value: number) => (tower ? 450 - (value / high) * 360 : 110 + ((value - low) / (high - low)) * 340);
  if (tower) {
    kit.ground(450, "#5cb86a", 200, 20);
    kit.place(kit.box("#e8a07a", 90, 70, 50), 640, 415, 0);
    kit.label("tap: 300 kPa", 17).at(640, 362, 30);
  } else {
    // An opaque back to the tank, so the scenery does not show through the water.
    kit.place(kit.box(kit.flat("#8ccbee"), 620, 380, 10), 400, 296, -65);
    kit.place(kit.box(kit.own("#2e7fb8", 0.55), 620, 380, 30), 400, 296, -40);
    kit.place(kit.box("#bfe9ff", 620, 5, 32), 400, 106, -40);
    kit.label(entry.kind === "diver" ? `wanted: ${DIVER_TARGET_ATM} atmospheres` : "window breaks above 50 kN", 18).at(560, 80, 20);
  }
  const mover = kit.group();
  if (tower) {
    kit.box("#e9f3ff", 80, 52, 50, mover);
    kit.box("#5ab4ff", 82, 34, 52, mover).position.y = -kit.u(9);
  } else if (entry.kind === "diver") {
    kit.critter("#ffb02e", 22, mover);
  } else {
    kit.ball("#f2c94c", 30, mover).scale.set(2, 1, 1);
    kit.disc(kit.flat("#bfe9ff"), 14, mover).position.z = kit.u(32);
  }
  const stem = kit.rod("#4a5578", 5);
  const text = kit.label("", 22);
  const say = kit.caption(835, 200, 24, 17);

  return ({ current: state }: FrameView<ParkState>) => {
    const value = state.lab!.tune.values.value;
    const y = yOf(value);
    kit.place(mover, 360, y, 20);
    if (tower) stem.span({ x: 360, y: y + 26 }, { x: 360, y: 450 }, 10);
    else stem.span({ x: 360, y: 106 }, { x: 360, y: y - 28 }, 10);
    text.set(entry.text(value));
    text.at(470, y, 60);
    say(state.lab!.judged?.message ?? entry.goal);
  };
}

export const createParkView = (options: ViewOptions) =>
  createPlaneView<ParkState>(options, { plane: "wall", theme: "day", build: (kit, level) => { const found = caseOf(level); return found ? buildPressure(kit, found) : buildPark(kit, level); }, events: (state) => state.events });
