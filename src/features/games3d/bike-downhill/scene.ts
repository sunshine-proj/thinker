import { createPlaneView, type Kit } from "../../../game-engine/play3d/three/plane";
import type { FrameView, ViewOptions } from "../../../game-engine/play3d/types";
import { CADENCE, FRONT_TEETH } from "./cases";
import { HILLS, RUNOUT_SLOPE, SLOPE_FOOT, SNOW_PX, ZONE, ZONE_HALF, cornerLimit, hillLength, profileOf, roadSpot, sledAt, sledRange, slopeSpot, snowOf, caseOf, type BikeState } from "./rules";

function buildSnow(kit: Kit, level: number) {
  const kind = snowOf(level)!.kind;
  kit.ground(SLOPE_FOOT.y + 4, "#e7f5ff");
  const slope = kit.rod("#a5d8ff", 12);
  const post = kit.rod("#74c0fc", 8);
  if (kind === "run-out") {
    const x = SLOPE_FOOT.x + ZONE * SNOW_PX;
    kit.place(kit.box(kit.flat("#51cf66"), 2 * ZONE_HALF * SNOW_PX, 6, 80), x, SLOPE_FOOT.y);
    kit.label("ZONE", 18).at(x, SLOPE_FOOT.y - 50, 30);
    for (let metres = 10; metres <= 40; metres += 10) kit.label(`${metres} m`, 13).at(SLOPE_FOOT.x + metres * SNOW_PX, SLOPE_FOOT.y + 34, 80);
  }
  const sled = kit.group();
  kit.box("#e03131", 38, 10, 30, sled).position.y = kit.u(8);
  kit.box("#1d2440", 44, 4, 34, sled);
  kit.critter("#ffd8a8", 12, sled).position.y = kit.u(24);
  const reading = kit.label("", 20);

  return ({ current: state }: { current: BikeState }) => {
    const angle = kind === "slip" ? state.setting : RUNOUT_SLOPE;
    const length = kind === "slip" ? 12 : sledRange(kind).high;
    const top = slopeSpot(angle, length);
    slope.span({ x: top.x, y: top.y + 8 }, { x: SLOPE_FOOT.x, y: SLOPE_FOOT.y + 8 });
    post.span(top, { x: top.x, y: SLOPE_FOOT.y }, -20);
    const start = kind === "slip" ? 12 : state.setting;
    const at = state.released ? sledAt(kind, state.setting, state.time) : { down: 0, flat: 0 };
    const onSlope = at.down < start || at.flat === 0;
    const where = onSlope ? slopeSpot(angle, start - at.down) : { x: SLOPE_FOOT.x + at.flat * SNOW_PX, y: SLOPE_FOOT.y };
    kit.place(sled, where.x, where.y - 4, 6);
    // Stage angles run clockwise on screen, and the slope falls to the right.
    kit.turn(sled, onSlope ? (angle * Math.PI) / 180 : 0);
    reading.set(kind === "slip" ? `${state.setting.toFixed(1)}°` : `${state.setting.toFixed(1)} m up the slope`);
    reading.at(160, 120, 40);
  };
}

function build(kit: Kit, level: number) {
  if (caseOf(level)) return buildGears(kit, level);
  if (snowOf(level)) return buildSnow(kit, level);
  const hill = HILLS[level]!;
  kit.ground(520, "#8ce99a");
  const points = profileOf(hill);
  hill.pieces.forEach((piece, i) => {
    const a = roadSpot(hill, points[i]!.s);
    const b = roadSpot(hill, points[i + 1]!.s);
    kit.rod(piece.cornerRadius ? "#e03131" : "#495057", 12).span(a, b);
    // Posts holding the road up.
    kit.rod("#adb5bd", 5).span(a, { x: a.x, y: 520 }, -24);
    if (piece.cornerRadius) kit.label(`bend ≤ ${cornerLimit(hill.grip, piece.cornerRadius).toFixed(1)} m/s`, 15, "#ffffff", "rgb(201 42 42 / 92%)").at(a.x, a.y - 52 - (i % 4) * 12, 40);
  });
  const end = roadSpot(hill, hillLength(hill));
  kit.rod("#1d2440", 5).span(end, { x: end.x, y: end.y - 70 });
  kit.label("FINISH", 15).at(end.x - 20, end.y - 82, 20);

  const bike = kit.group();
  const wheels = [-1, 1].map((side) => {
    const wheel = kit.group(bike);
    wheel.position.set(kit.u(side * 15), kit.u(11), 0);
    kit.ring("#1d2440", 10, 2.5, wheel);
    kit.rod("#868e96", 2, wheel).span({ x: 480, y: 530 }, { x: 480, y: 550 });
    return wheel;
  });
  kit.box("#1971c2", 32, 5, 6, bike).position.y = kit.u(18);
  kit.critter("#ffd8a8", 9, bike).position.y = kit.u(40);
  kit.box("#f08c00", 12, 18, 12, bike).position.y = kit.u(27);
  const brake = kit.label("BRAKE", 15, "#ffffff", "rgb(201 42 42 / 92%)", bike);
  brake.sprite.position.y = kit.u(64);

  return ({ current: state }: { current: BikeState }) => {
    const at = roadSpot(hill, state.distance);
    kit.place(bike, at.x, at.y - 6, 14);
    const ahead = roadSpot(hill, state.distance + 5);
    const behind = roadSpot(hill, state.distance - 5);
    kit.turn(bike, Math.atan2(ahead.y - behind.y, ahead.x - behind.x));
    if (state.crashed) bike.rotation.z = Math.PI / 2;
    // The wheels are 2.1 m round.
    for (const wheel of wheels) wheel.rotation.z = -(state.distance / 2.1) * 2 * Math.PI;
    brake.sprite.visible = state.braking;
  };
}

/** The three gearing levels: the chain drive, the climb and the time-trial tuck. */
function buildGears(kit: Kit, level: number) {
  const entry = caseOf(level)!;
  kit.ground(470, "#8ce99a", 200, -40);
  const value = kit.label("", 26);
  const note = kit.caption(480, 70, 62);
  const read = (state: BikeState) => {
    value.set(entry.text(state.lab!.tune.values.value));
    value.at(480, 160, 60);
    note(state.lab!.judged?.message ?? "");
    return state.lab!.tune.values.value;
  };

  if (entry.id === "choose-the-gear") {
    const cog = (colour: string, x: number) => {
      const holder = kit.place(kit.group(), x, 320, 0);
      const ring = kit.ring(colour, 100, 7, holder);
      const spokes = [0, 1, 2].map((i) => {
        const spoke = kit.box(colour, 190, 8, 8, holder);
        spoke.rotation.z = (i * Math.PI) / 3;
        return spoke;
      });
      return { holder, size: (teeth: number) => { const k = teeth / FRONT_TEETH; ring.scale.setScalar(k); for (const spoke of spokes) spoke.scale.x = k; return 100 * k; } };
    };
    const front = cog("#495057", 620);
    const rear = cog("#e8590c", 300);
    const chain = [kit.rod("#1d2440", 5), kit.rod("#1d2440", 5)];
    kit.label(`${FRONT_TEETH} teeth, ${CADENCE} turns a minute`, 17).at(620, 450, 20);
    return ({ current: state, time, reducedMotion }: FrameView<BikeState>) => {
      const teeth = read(state);
      const r1 = rear.size(teeth);
      const r2 = front.size(FRONT_TEETH);
      chain[0]!.span({ x: 300, y: 320 - r1 }, { x: 620, y: 320 - r2 }, 6);
      chain[1]!.span({ x: 300, y: 320 + r1 }, { x: 620, y: 320 + r2 }, 6);
      // Slowed ten times: the small sprocket spins faster than the chainring by the gear ratio.
      const turn = reducedMotion ? 0 : (time * CADENCE * 2 * Math.PI) / 600;
      front.holder.rotation.z = -turn;
      rear.holder.rotation.z = -turn * (FRONT_TEETH / teeth);
    };
  }

  const climb = entry.id === "up-the-hill";
  const bike = kit.group();
  const wheels = [-1, 1].map((side) => {
    const wheel = kit.group(bike);
    wheel.position.set(kit.u(side * 60), kit.u(40), 0);
    kit.ring("#1d2440", 40, 6, wheel);
    kit.box("#868e96", 74, 3, 3, wheel);
    kit.box("#868e96", 3, 74, 3, wheel);
    return wheel;
  });
  kit.box("#1971c2", 120, 12, 14, bike).position.y = kit.u(70);
  const body = kit.box("#f08c00", 26, 80, 30, bike);
  const head = kit.critter("#ffd8a8", 24, bike);
  const angle = climb ? Math.atan(0.06) * 3 : 0;
  const ground = kit.rod("#495057", 14);
  const wind = climb ? null : kit.dots("#a5d8ff", 5, 30);
  ground.span({ x: 160, y: 430 + 320 * Math.tan(angle) }, { x: 800, y: 430 - 320 * Math.tan(angle) });
  kit.place(bike, 480, 424, 10);
  kit.turn(bike, -angle);
  if (climb) kit.label("6 % hill (drawn steeper) · 200 W", 17).at(480, 490, 20);

  return ({ current: state, time, reducedMotion }: FrameView<BikeState>) => {
    const set = read(state);
    // A smaller drag area is a lower tuck.
    const lean = climb ? 0.45 : 1.45 - (set - 0.15) * 3;
    body.rotation.z = -lean;
    body.position.set(kit.u(-20 + 40 * Math.sin(lean)), kit.u(80 + 40 * Math.cos(lean)), 0);
    head.position.set(kit.u(-20 + 100 * Math.sin(lean)), kit.u(82 + 100 * Math.cos(lean)), 0);
    const speed = climb ? set / 3.6 : 40 / 3.6;
    const moved = reducedMotion ? 0 : time * speed;
    for (const wheel of wheels) wheel.rotation.z = -(moved / 2.1) * 2 * Math.PI;
    wind?.set(Array.from({ length: 30 }, (_, i) => ({ x: 820 - ((moved * 40 + i * 53) % 640), y: 220 + ((i * 37) % 180) })), () => 0.5 + set, -30);
  };
}

export const createBikeView = (options: ViewOptions) => createPlaneView<BikeState>(options, { plane: "wall", theme: (level) => (snowOf(level) ? "snow" : "day"), build, events: (state) => state.events });
