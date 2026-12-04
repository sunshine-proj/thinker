import { createPlaneView, type Kit } from "../../../game-engine/play3d/three/plane";
import type { ViewOptions } from "../../../game-engine/play3d/types";
import { SHAPE_NAMES } from "../../../physics/mechanics";
import { ARM_PX, PX_PER_M, SKATER, SKATER_AT, lanesOf, laneSpot, lengthOf, rackSpot, raceOf, rolled, skaterSpin, type RaceState, type Racer } from "./rules";

const COLOURS = { hoop: "#e03131", "hollow-sphere": "#f08c00", disc: "#2f9e44", "solid-sphere": "#1971c2" } as const;

/** A shape that can be seen turning: each has a pale mark off its axle. */
function makeShape(kit: Kit, who: Racer, parent?: Parameters<Kit["group"]>[0]) {
  const holder = kit.group(parent);
  const radius = who.radius * PX_PER_M;
  const colour = COLOURS[who.shape];
  if (who.shape === "hoop") {
    kit.ring(colour, radius - 4, 4, holder);
    kit.rod(colour, 3, holder).span({ x: 480, y: 540 - radius }, { x: 480, y: 540 + radius });
  } else if (who.shape === "disc") {
    kit.can(colour, radius, 22, holder).rotation.x = Math.PI / 2;
  } else {
    kit.ball(who.shape === "solid-sphere" ? colour : kit.own(colour, 0.6), radius, holder);
    if (who.shape === "hollow-sphere") kit.ring("#ffffff", radius * 0.55, 2, holder).position.z = kit.u(radius * 0.85);
  }
  kit.ball(kit.flat("#fff9db"), 4, holder).position.set(0, kit.u(radius * 0.7), kit.u(radius + 2));
  return holder;
}

function buildSkater(kit: Kit, level: number) {
  const { spec } = raceOf(level);
  if (spec.kind !== "skater") return () => {};
  kit.ground(470, "#d0ebff");
  const skater = kit.group();
  kit.place(skater, SKATER_AT.x, SKATER_AT.y);
  kit.can("#7048e8", 30, 110, skater, 20).position.y = kit.u(-10);
  kit.critter("#ffd8a8", 26, skater).position.y = kit.u(70);
  const arms = [-1, 1].map((side) => {
    const arm = kit.box("#ffd8a8", 100, 12, 12, skater);
    const hand = kit.ball("#495057", 18, skater);
    return { side, arm, hand };
  });
  const box = kit.group();
  kit.place(box, 700, 330);
  kit.can("#f08c00", 70, 30, box);
  const flag = kit.group(box);
  kit.box("#fff9db", 120, 12, 12, flag).position.y = kit.u(34);
  kit.label(`MUSIC BOX ${spec.targetSpin} rev/s`, 20).at(700, 230, 20);
  const reading = kit.label("", 22);
  reading.at(SKATER_AT.x, 120, 20);
  let angle = 0;
  let target = 0;
  let last = 0;

  return ({ current: state, time }: { current: RaceState; time: number }) => {
    const dt = Math.min(0.05, Math.max(0, time - last));
    last = time;
    const spin = state.phase === "setting" ? SKATER.momentumSpin : skaterSpin(spec.startArms, state.value);
    angle += 2 * Math.PI * spin * dt;
    target += 2 * Math.PI * spec.targetSpin * dt;
    skater.rotation.y = angle;
    flag.rotation.y = target;
    const reach = (state.phase === "setting" ? spec.startArms : state.value) * ARM_PX;
    for (const { side, arm, hand } of arms) {
      arm.scale.x = reach / 100;
      arm.position.set(kit.u((side * reach) / 2), kit.u(20), 0);
      hand.position.set(kit.u(side * reach), kit.u(20), 0);
    }
    reading.set(state.phase === "setting" ? `now 1.00 rev/s · arms will move to ${state.value.toFixed(2)} m` : `${spin.toFixed(2)} rev/s`);
  };
}

function build(kit: Kit, level: number) {
  const { spec } = raceOf(level);
  if (spec.kind === "skater") return buildSkater(kit, level);
  kit.ground(600, "#c9a36a");
  const count = lanesOf(level, spec.kind === "pace" ? 6 : 0).length;
  const lanes = Array.from({ length: count }, (_, i) => ({ ramp: kit.rod("#a5754a", 12), finish: kit.rod("#1d2440", 5), tag: kit.label("", 17), mark: kit.ring(kit.flat("#ffd23f"), 8, 3), index: i }));
  // The rivals never change; your racer is swapped when another is picked from the rack.
  const mineChoices: readonly Racer[] = spec.kind === "pick" ? spec.rack : [spec.mine];
  const rivals = lanesOf(level, 0).slice(0, -1).map((lane) => makeShape(kit, lane.racer));
  const mine = mineChoices.map((choice) => makeShape(kit, choice));
  const rack =
    spec.kind === "pick"
      ? spec.rack.map((choice, i) => {
          const spot = rackSpot(i);
          kit.place(makeShape(kit, { ...choice, radius: choice.radius * 0.8 }), spot.x, spot.y - 20, 80);
          kit.label(`${SHAPE_NAMES[choice.shape]} ${choice.kg} kg`, 15).at(spot.x, spot.y + 22, 110);
          const ring = kit.ring(kit.flat("#1d2440"), 40, 3);
          kit.place(ring, spot.x, spot.y - 20, 70);
          return ring;
        })
      : [];

  return ({ current: state }: { current: RaceState }) => {
    const set = lanesOf(level, state.value);
    const length = lengthOf(level);
    lanes.forEach(({ ramp, finish, tag, mark, index }) => {
      const lane = set[index]!;
      const top = laneSpot(level, set, index, 0);
      const end = laneSpot(level, set, index, length);
      ramp.span({ x: top.x, y: top.y + 8 }, { x: end.x, y: end.y + 8 });
      finish.span({ x: end.x, y: end.y + 8 }, { x: end.x, y: end.y - 50 });
      tag.set(`${lane.mine ? "YOURS" : "RIVAL"} · ${SHAPE_NAMES[lane.racer.shape]} · ${lane.slope.toFixed(1)}°`);
      // Under the ramp, clear of the rolling shapes and of the readouts along the top.
      const under = laneSpot(level, set, index, 0.45);
      tag.at(under.x, under.y + 32, 40);
      const start = laneSpot(level, set, index, lane.head);
      kit.place(mark, start.x, start.y + 8, 30);
    });
    mine.forEach((shape, i) => {
      shape.visible = spec.kind !== "pick" || i === Math.round(state.value);
    });
    rack.forEach((ring, i) => {
      ring.visible = i === Math.round(state.value);
    });
    set.forEach((lane, index) => {
      const shape = lane.mine ? mine[spec.kind === "pick" ? Math.round(state.value) : 0]! : rivals[index]!;
      const metres = state.phase === "setting" ? 0 : rolled(level, lane, state.time);
      const at = laneSpot(level, set, index, lane.head + metres);
      const radius = lane.racer.radius * PX_PER_M;
      kit.place(shape, at.x, at.y - radius + 2, 0);
      kit.turn(shape, metres / lane.racer.radius);
    });
  };
}

export const createRaceView = (options: ViewOptions) => createPlaneView<RaceState>(options, { plane: "wall", theme: "day", build, events: (state) => state.events });
