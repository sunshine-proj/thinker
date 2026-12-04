import { createPlaneView, type Kit } from "../../../game-engine/play3d/three/plane";
import type { ViewOptions } from "../../../game-engine/play3d/types";
import { pinAt } from "./game";
import { FIELDS, PIN_MAX, PIN_MIN, PUMPKIN_RADIUS, START_ANGLE, TREBUCHET_BASE, specFor, toStage, type PumpkinState } from "./rules";

const GROUND = toStage(0, 0).y;
const PX = toStage(1, 0).x - toStage(0, 0).x;

function pumpkin(kit: Kit) {
  const body = kit.group();
  kit.ball("#ff8c2a", PUMPKIN_RADIUS * PX + 3, body).scale.set(1.15, 0.9, 1.15);
  kit.can("#4f7a2a", 2, 7, body).position.y = kit.u(PUMPKIN_RADIUS * PX + 3);
  return body;
}

function build(kit: Kit, level: number) {
  const field = FIELDS[level]!;
  kit.ground(GROUND, "#5cb86a");
  for (let metres = 5; metres <= 30; metres += 5) {
    const mark = toStage(metres, 0);
    kit.place(kit.box("#ffffff", 3, 8, 8), mark.x, GROUND + 3, 64);
    kit.label(`${metres} m`, 17).at(mark.x, GROUND + 22, 70);
  }
  for (const [x, size] of [[40, 70], [900, 90], [840, 60], [360, 48]] as const) kit.tree(x, GROUND, size, -130);

  for (const wall of field.walls) {
    const centre = toStage(wall.x, wall.height / 2);
    kit.place(kit.box("#2f7a3a", wall.width * PX, wall.height * PX, 70), centre.x, centre.y);
    for (let y = 8; y < wall.height * PX; y += 18) kit.place(kit.ball("#3f9c4f", 7), centre.x - 6 + (y % 36) / 3, GROUND - y, 36);
  }

  const forts = field.forts.map((fort) => {
    const centre = toStage(fort.x, fort.height / 2);
    const width = fort.width * PX;
    const height = fort.height * PX;
    const crate = kit.group();
    kit.box("#c98a3c", width, height, 52, crate);
    for (let x = -width / 2 + 6; x < width / 2; x += 12) kit.box("#8b5a2b", 3, height + 2, 55, crate).position.x = kit.u(x);
    kit.place(crate, centre.x, centre.y);
    // A scarecrow keeps watch on top.
    const guard = kit.group();
    kit.can("#8b5a2b", 3, 30, guard).position.y = kit.u(15);
    kit.box("#4b6bd6", 24, 18, 12, guard).position.y = kit.u(24);
    kit.box("#8b5a2b", 40, 4, 4, guard).position.y = kit.u(30);
    kit.critter("#f2d9a0", 11, guard).position.y = kit.u(44);
    kit.cone("#c2410c", 16, 14, guard).position.y = kit.u(59);
    return { crate, guard, centre, width, height };
  });

  const pivot = toStage(0, TREBUCHET_BASE.pivotHeight);
  for (const depth of [-16, 16]) {
    kit.rod("#7a4a1a", 8).span({ x: pivot.x - 34, y: GROUND }, pivot, depth);
    kit.rod("#7a4a1a", 8).span({ x: pivot.x + 34, y: GROUND }, pivot, depth);
  }
  kit.rod("#1d2440", 9).span(pivot, pivot, -22, 22);
  const arm = kit.rod("#a86b32", 9);
  const weight = kit.group();
  const size = 18 + (Math.max(...field.weights) / 600) * 26;
  kit.box("#4a5578", size, size, size, weight);
  const weightLabel = kit.label("", 17);
  const loaded = pumpkin(kit);
  const flying = pumpkin(kit);

  const arc = kit.dots("#5a2a10", 2.4, 24);
  arc.set(Array.from({ length: 24 }, (_, i) => pinAt(PIN_MIN + ((PIN_MAX - PIN_MIN) * i) / 23)));
  const pin = kit.ball(kit.flat("#e2261b"), 10);
  const tangent = kit.arrow("#e2261b", 5);
  const trail = kit.dots("#1d2440", 2.6, 40);
  const splats = kit.bits();

  return ({ current: state, reducedMotion }: { current: PumpkinState; reducedMotion: boolean }) => {
    const spec = specFor(field, state.weightIndex);
    const angle = state.phase === "ready" ? START_ANGLE : state.arm.angle;
    const tip = toStage(spec.longArm * Math.cos(angle), spec.pivotHeight + spec.longArm * Math.sin(angle));
    const back = toStage(-spec.shortArm * Math.cos(angle), spec.pivotHeight - spec.shortArm * Math.sin(angle));
    arm.span(back, tip);
    const hung = 18 + (spec.counterweightMass / 600) * 26;
    kit.place(weight, back.x, back.y + hung / 2);
    weight.scale.setScalar(hung / size);
    weightLabel.set(`${spec.counterweightMass} kg`);
    weightLabel.at(back.x, back.y + hung / 2, 40);

    const ready = state.phase === "ready";
    arc.mesh.visible = pin.visible = ready;
    if (ready) {
      const flag = pinAt(state.pin);
      kit.place(pin, flag.x, flag.y, 12);
      // The pumpkin will leave along the tangent, at right angles to the arm.
      const launch = state.pin - Math.PI / 2;
      tangent.span(flag, { x: flag.x + 46 * Math.cos(launch), y: flag.y - 46 * Math.sin(launch) }, 12);
    } else {
      tangent.object.visible = false;
    }

    loaded.visible = state.phase === "ready" || state.phase === "swinging";
    kit.place(loaded, tip.x, tip.y, 6);
    flying.visible = state.pumpkin !== null;
    if (state.pumpkin) {
      const at = toStage(state.pumpkin.x, state.pumpkin.y);
      kit.place(flying, at.x, at.y);
      kit.turn(flying, reducedMotion ? 0 : state.spin);
    }
    trail.set(state.trail.filter((_, i) => i % 2 === 0).map((point) => toStage(point.x, point.y)));
    forts.forEach(({ crate, guard, centre, width, height }, index) => {
      const down = state.knocked[index] === true;
      crate.scale.y = down ? 0.65 : 1;
      kit.place(crate, centre.x, down ? GROUND - height * 0.325 : centre.y);
      kit.place(guard, centre.x + (down ? Math.min(30, width / 2) : 0), down ? GROUND - height * 0.65 - 8 : GROUND - height, 0);
      kit.turn(guard, down ? Math.PI / 2 : 0);
    });
    splats(state.splats);
  };
}

export const createPumpkinView = (options: ViewOptions) => createPlaneView<PumpkinState>(options, { plane: "wall", theme: "day", build, events: (state) => state.events });
