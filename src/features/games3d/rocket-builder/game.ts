import { POINTER_DOWN, POINTER_UP } from "../../../game-engine/play3d/arcadeTypes";
import type { GameDefinition3D, Input3D, PlanPoint, Sound3D } from "../../../game-engine/play3d/types";
import {
  CHUTE_RIP_SPEED,
  PARTS,
  activeEngine,
  craftAt,
  createStack,
  downrangeOf,
  gravityAtHeight,
  heightOf,
  isStable,
  localVelocity,
  massProperties,
  orbitOf,
  separate,
  stageCount,
  stageDeltaV,
  stageEnd,
  stageFuel,
  stepCraft,
  thrustOf,
  thrustToWeight,
  type World,
  type Craft,
} from "../../../physics/astronomy/launch";
import { ATMOSPHERIC_PRESSURE } from "../../../physics/core";
import { SODA_BOTTLE_ROCKET, advanceWaterRocket, calculatePumpedPressure, createWaterRocket, type WaterRocketLaunch, type WaterRocketState } from "../../../physics/fluids/waterRocket";
import { SEA_LEVEL_AIR_DENSITY, calculateDragForce } from "../../../physics/mechanics/drag";
import { MISSIONS, missionOf, worldOf, type DropMission, type Mission, type WaterMission } from "./missions";

/**
 * Rocket Builder & Launcher (ROADMAP tasks 258–262): build a rocket from parts, then launch, steer and stage it; or
 * land a ready-built craft, fire a bottle rocket, or drop a capsule. Flight comes from
 * `src/physics/astronomy/launch.ts`, bottle rockets from `waterRocket.ts` and the capsule's drag from `drag.ts`.
 * The play plane is upright: in the hangar, plan x runs sideways and plan y is the height.
 */
export const FIXED_STEP = 1 / 60;
export const THROTTLE_STEP = 0.1;
/** Radians of wanted lean per second of holding a steering key. */
export const TILT_RATE = (25 * Math.PI) / 180;
export const WARPS = [1, 4, 16] as const;
export const SAFE_SPEED = 4;
export const SAFE_SPEED_LEGS = 8;
export const SAFE_SPEED_CHUTE = 12;
export const SAFE_LEAN = (25 * Math.PI) / 180;
export const TIME_LIMIT = 3000;
/** Seconds between the pieces of engine noise. */
export const RUMBLE_EVERY = 0.28;
/** Below this height (m) the launch camera watches from beside the pad. */
export const LAUNCH_CAMERA_HEIGHT = 60;
/** Where the orbit camera looks: the scene draws the whole world there. */
export const ORBIT_VIEW_HEIGHT = 300;
/** The tray of parts in the hangar, and where the stack stands. */
export const TRAY_X = -5;
export const TRAY_STEP = 1.5;

export const WATER_STEP = 0.1;
export const WATER_MIN = 0.2;
export const WATER_MAX = 1.6;
export const PUMP_VOLUME = 0.0004;
export const MAX_PUMPS = 30;
export const ANGLE_STEP = 1;

export const CANOPIES = [
  { name: "Small canopy", area: 8 },
  { name: "Large canopy", area: 24 },
] as const;
export const CAPSULE_MASS = 90;
export const CAPSULE_DRAG_AREA = 0.6;
export const DROP_SAFE_SPEED = 8;

export interface BottleState {
  /** litres */
  readonly water: number;
  readonly pumps: number;
  /** degrees above the horizontal */
  readonly angle: number;
  readonly flight: WaterRocketState | null;
  readonly left: number;
}

export interface DropState {
  readonly canopy: number;
  readonly open: boolean;
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
}

export interface RocketState {
  readonly mission: number;
  readonly phase: "hangar" | "ready" | "flight" | "done";
  /** Part ids in the hangar, bottom up. */
  readonly build: readonly string[];
  /** The part chosen in the tray. */
  readonly choice: number;
  readonly drag: { readonly part: string; readonly at: PlanPoint } | null;
  readonly craft: Craft | null;
  readonly throttle: number;
  readonly wanted: number;
  readonly warp: number;
  /** True while the orbit camera is chosen instead of the camera that follows the craft. */
  readonly orbitView: boolean;
  /** Seconds the engine has burned, which paces its sound. */
  readonly burn: number;
  readonly clock: number;
  readonly best: number;
  /** True once the climb target of a "recover" mission has been reached. */
  readonly climbed: boolean;
  readonly landed: boolean;
  readonly bottle: BottleState | null;
  readonly drop: DropState | null;
  readonly won: boolean;
  readonly shots: number;
  readonly message: string;
  readonly trail: readonly PlanPoint[];
  readonly events: readonly Sound3D[];
}

export function createRocket(level: number): RocketState {
  const mission = missionOf(level);
  const world = worldOf(mission);
  const craft = mission.kind === "lander" ? craftAt(world, createStack(mission.parts, mission.fuelShare), mission.height, 0, mission.up, mission.along) : null;
  return {
    mission: level,
    phase: mission.kind === "launch" ? "hangar" : "ready",
    build: [],
    choice: 0,
    drag: null,
    craft,
    throttle: 0,
    wanted: 0,
    warp: 0,
    orbitView: false,
    burn: 0,
    clock: 0,
    best: mission.kind === "lander" ? mission.height : mission.kind === "drop" ? mission.height : 0,
    climbed: false,
    landed: false,
    bottle: mission.kind === "water" ? { water: 0.5, pumps: 8, angle: 60, flight: null, left: mission.bottles } : null,
    drop: mission.kind === "drop" ? { canopy: 0, open: false, x: 0, y: mission.height, vx: 0, vy: 0 } : null,
    won: false,
    shots: 0,
    message: mission.goal,
    trail: [],
    events: [],
  };
}

function sound(events: readonly Sound3D[], effect: Sound3D["effect"], gain = 1, vibrate?: number): readonly Sound3D[] {
  const id = (events[events.length - 1]?.id ?? 0) + 1;
  return [...events, { id, effect, gain, vibrate }].slice(-8);
}

const say = (state: RocketState, message: string, effect: Sound3D["effect"] = "tap"): RocketState => ({ ...state, message, events: sound(state.events, effect) });

// ---------- the hangar ----------

export const buildHeights = (parts: readonly string[]): readonly number[] => {
  let height = 0;
  return parts.map((id) => {
    const at = height;
    height += PARTS[id]!.length;
    return at;
  });
};

export const buildHeight = (parts: readonly string[]): number => parts.reduce((sum, id) => sum + PARTS[id]!.length, 0);

export const trayPoint = (index: number): PlanPoint => ({ x: TRAY_X, y: 0.7 + index * TRAY_STEP });

export function addPart(state: RocketState, id: string, at = state.build.length): RocketState {
  const mission = missionOf(state.mission);
  if (mission.kind !== "launch") return state;
  if (state.build.length >= mission.maxParts) return say(state, `No room: ${mission.maxParts} parts at most. Remove one first.`, "bounce");
  const build = [...state.build.slice(0, at), id, ...state.build.slice(at)];
  return say({ ...state, build }, `${PARTS[id]!.name} fitted. ${buildSummary(build)}`, "pop");
}

export function removePart(state: RocketState, at = state.build.length - 1): RocketState {
  if (at < 0 || at >= state.build.length) return state;
  const build = state.build.filter((_, i) => i !== at);
  return say({ ...state, build }, `${PARTS[state.build[at]!]!.name} removed. ${buildSummary(build)}`);
}

/** What is wrong with a build, in words; null when it can be launched. */
export function buildProblem(parts: readonly string[]): string | null {
  if (parts.length === 0) return "The pad is empty. Start with an engine.";
  if (PARTS[parts[0]!]!.kind !== "engine") return "The bottom part must be an engine.";
  const stack = createStack(parts);
  if (stageFuel(stack) <= 0) return "The first stage needs a tank.";
  if (thrustToWeight(stack, worldOf(MISSIONS[0]!)) <= 1) return "Too heavy: the thrust is less than the weight.";
  return null;
}

export function buildSummary(parts: readonly string[]): string {
  const problem = buildProblem(parts);
  if (problem) return problem;
  const stack = createStack(parts);
  return `Ready: thrust is ${thrustToWeight(stack, worldOf(MISSIONS[0]!)).toFixed(1)} times the weight, ${isStable(massProperties(stack)) ? "stable" : "unstable in air"}.`;
}

/** The hangar's thrust and balance cues in words, matching the arrows and markers in the scene. */
export function balanceCues(parts: readonly string[], world: World): readonly string[] {
  if (parts.length === 0) return [];
  const stack = createStack(parts);
  const lift = activeEngine(stack) && stageFuel(stack) > 0 ? `Thrust ${thrustToWeight(stack, world).toFixed(1)}× weight` : "No thrust yet";
  return [lift, isStable(massProperties(stack)) ? "● mass above ◆ air: stable" : "◆ air above ● mass: may tumble"];
}

export function toPad(state: RocketState): RocketState {
  const mission = missionOf(state.mission);
  if (state.phase !== "hangar" || mission.kind !== "launch") return state;
  const problem = buildProblem(state.build);
  if (problem) return say(state, problem, "bounce");
  const craft = craftAt(worldOf(mission), createStack(state.build), 0);
  return say({ ...state, phase: "ready", craft, drag: null }, "On the pad. Open the throttle or press Go to lift off.", "pop");
}

function hangarStep(state: RocketState, input: Input3D): RocketState {
  const mission = missionOf(state.mission);
  if (mission.kind !== "launch") return state;
  let next = state;
  const count = mission.parts.length;
  if (input.pressed.has("left")) next = { ...next, choice: (next.choice + count - 1) % count };
  if (input.pressed.has("right")) next = { ...next, choice: (next.choice + 1) % count };
  if (next.choice !== state.choice) next = say(next, `${PARTS[mission.parts[next.choice]!]!.name} chosen.`);
  if (input.pressed.has("up")) next = addPart(next, mission.parts[next.choice]!);
  if (input.pressed.has("down")) next = removePart(next);
  const pointer = input.pointer;
  if (input.pressed.has(POINTER_DOWN) && pointer?.claimed && pointer.ground) {
    const at = pointer.ground;
    const tray = mission.parts.findIndex((_, i) => Math.hypot(at.x - trayPoint(i).x, at.y - trayPoint(i).y) <= 0.75);
    if (tray >= 0) next = { ...next, choice: tray, drag: { part: mission.parts[tray]!, at } };
    else {
      const heights = buildHeights(next.build);
      const found = next.build.findIndex((id, i) => Math.abs(at.x) <= 1.6 && at.y >= heights[i]! && at.y <= heights[i]! + Math.max(0.4, PARTS[id]!.length));
      if (found >= 0) next = { ...removePart(next, found), drag: { part: next.build[found]!, at } };
    }
  }
  if (next.drag) {
    const at = pointer?.ground ?? next.drag.at;
    if (input.pressed.has(POINTER_UP) || !pointer?.down) {
      const dropped = next.drag.part;
      next = { ...next, drag: null };
      // Dropped near the stack, a part slots in at that height; anywhere else it goes back to the tray.
      if (pointer?.ground && Math.abs(at.x) <= 2.5) {
        const heights = buildHeights(next.build);
        const index = next.build.filter((id, i) => heights[i]! + PARTS[id]!.length / 2 < at.y).length;
        next = addPart(next, dropped, index);
      }
    } else next = { ...next, drag: { ...next.drag, at } };
  }
  return input.pressed.has("go") ? toPad(next) : next;
}

// ---------- flight ----------

const safeSpeed = (craft: Craft): number => (craft.chute ? SAFE_SPEED_CHUTE : craft.stack.parts.includes("legs") ? SAFE_SPEED_LEGS : SAFE_SPEED);

function finish(state: RocketState, won: boolean, message: string): RocketState {
  return { ...state, phase: "done", won, throttle: 0, message, events: sound(state.events, won ? "catch" : "splash", 1, won ? 40 : 90) };
}

const km = (metres: number) => (Math.abs(metres) >= 2000 ? `${(metres / 1000).toFixed(1)} km` : `${metres.toFixed(0)} m`);

function touchdown(state: RocketState, mission: Mission, craft: Craft): RocketState {
  const world = worldOf(mission);
  const velocity = localVelocity(craft);
  const speed = Math.hypot(velocity.up, velocity.along);
  const limit = safeSpeed(craft);
  const lean = craft.chute ? 0 : Math.abs(craft.tilt);
  const landed: RocketState = { ...state, craft, landed: true };
  if (speed > limit) return finish(landed, false, `Crash! You hit the ground at ${speed.toFixed(1)} m/s; this craft survives ${limit} m/s.${Math.abs(velocity.along) > Math.abs(velocity.up) ? " Most of it was sideways speed." : ""}`);
  if (lean > SAFE_LEAN) return finish(landed, false, "The craft came down leaning and tipped over. Stand upright before touching down.");
  if (mission.kind === "lander") {
    const at = downrangeOf(world, craft);
    if (mission.pad && Math.abs(at - mission.pad.at) > mission.pad.halfWidth) return finish(landed, false, `Soft, but ${Math.abs(at - mission.pad.at).toFixed(0)} m ${at > mission.pad.at ? "past" : "short of"} the pad.`);
    return finish(landed, true, `Touchdown at ${speed.toFixed(1)} m/s!`);
  }
  if (mission.kind === "launch" && mission.target.type === "recover") {
    return state.climbed ? finish(landed, true, `Home safe at ${speed.toFixed(1)} m/s after reaching ${km(state.best)}!`) : finish(landed, false, `Back on the ground, but you only reached ${km(state.best)}.`);
  }
  return finish(landed, false, `Down in one piece, but the mission goal was not reached. Highest: ${km(state.best)}.`);
}

function judge(state: RocketState, mission: Mission, craft: Craft): RocketState {
  const world = worldOf(mission);
  const height = heightOf(world, craft);
  let next: RocketState = { ...state, craft, best: Math.max(state.best, height) };
  if (mission.kind === "launch") {
    const target = mission.target;
    if (target.type === "height" && height >= target.height) return finish(next, true, `You reached ${km(target.height)}!`);
    if (target.type === "recover" && !next.climbed && height >= target.height) next = say({ ...next, climbed: true }, `${km(target.height)} reached. Now bring it home safely.`, "star");
    if ((target.type === "orbit" || target.type === "escape") && height > world.airTop) {
      const orbit = orbitOf(world, craft);
      if (target.type === "escape" && orbit.energy >= 0) return finish(next, true, "Escape speed reached: you will never fall back!");
      if (target.type === "orbit" && orbit.energy < 0 && orbit.periapsis > world.airTop) return finish(next, true, `In orbit, between ${km(orbit.periapsis)} and ${km(orbit.apoapsis)} up!`);
    }
  }
  if (next.clock >= TIME_LIMIT) return finish(next, false, "Mission control lost patience: the flight ran too long.");
  return next;
}

/** Adds engine noise while the engine burns; louder with more throttle. */
function engineSound(state: RocketState, dt: number): RocketState {
  if (state.phase !== "flight" || state.throttle === 0 || stageFuel(state.craft!.stack) <= 0) return state;
  const burn = state.burn + dt;
  const due = state.burn === 0 || Math.floor(burn / RUMBLE_EVERY) > Math.floor(state.burn / RUMBLE_EVERY);
  return { ...state, burn, events: due ? sound(state.events, "rumble", 0.35 + 0.5 * state.throttle) : state.events };
}

function flightStep(state: RocketState, input: Input3D, dt: number): RocketState {
  const mission = missionOf(state.mission);
  const world = worldOf(mission);
  let next = state;
  let craft = state.craft!;
  let { throttle, wanted, warp } = state;
  if (input.pressed.has("up")) throttle = Math.min(1, Math.round((throttle + THROTTLE_STEP) * 10) / 10);
  if (input.pressed.has("down")) throttle = Math.max(0, Math.round((throttle - THROTTLE_STEP) * 10) / 10);
  if (input.pressed.has("full")) throttle = throttle > 0 ? 0 : 1;
  if (input.held.has("steer-left")) wanted -= TILT_RATE * dt;
  if (input.held.has("steer-right")) wanted += TILT_RATE * dt;
  if (input.pressed.has("upright")) wanted = 0;
  wanted = Math.max(-Math.PI, Math.min(Math.PI, wanted));
  if (input.pressed.has("warp")) {
    warp = (warp + 1) % WARPS.length;
    next = say(next, `Time runs at ${WARPS[warp]}×.`);
  }
  if (input.pressed.has("stage") && next.phase === "flight") {
    const stack = separate(craft.stack);
    if (stack !== craft.stack) {
      craft = { ...craft, stack };
      next = say(next, activeEngine(stack) ? `Stage dropped. ${activeEngine(stack)!.name} ready.` : "Stage dropped. No engine left above it.", "pop");
    } else next = say(next, "There is no stage left to drop.", "bounce");
  }
  if (input.pressed.has("chute") && !craft.chute) {
    if (!craft.stack.parts.includes("chute")) next = say(next, "This craft carries no parachute.", "bounce");
    else if (Math.hypot(craft.vx, craft.vy) > CHUTE_RIP_SPEED) next = say(next, "Too fast: the canopy would rip. Slow down first.", "bounce");
    else {
      craft = { ...craft, chute: true };
      throttle = 0;
      next = say(next, "Parachute open!", "whoosh");
    }
  }
  if (next.phase === "ready") {
    if (input.pressed.has("go")) throttle = throttle || 1;
    // A lander is already falling: time starts at the first Go or throttle. A rocket waits for thrust on the pad.
    if (throttle === 0) return { ...next, craft, throttle, wanted, warp };
    next = { ...next, phase: "flight", events: sound(next.events, "whoosh", 1, 60), message: mission.kind === "lander" ? "Descending…" : "Lift-off!" };
  }
  next = { ...next, throttle, wanted, warp, craft };
  for (let i = 0; i < WARPS[warp]!; i += 1) {
    const before = next.craft!;
    const hadFuel = stageFuel(before.stack) > 0;
    let moved = stepCraft(world, before, { throttle: next.throttle, tilt: next.wanted }, dt);
    const clock = next.clock + dt;
    let height = heightOf(world, moved);
    const onPad = mission.kind === "launch" && next.best < 1;
    if (height <= 0) {
      if (onPad) {
        // Held by the pad until thrust beats weight.
        moved = { ...craftAt(world, moved.stack, 0), chute: moved.chute };
        height = 0;
        if (stageFuel(moved.stack) <= 0 || clock > 20) return finish({ ...next, craft: moved, clock }, false, `The rocket never left the pad: thrust ${(thrustOf(moved.stack, world, 0, 1) / 1000).toFixed(0)} kN against its weight.`);
      } else return touchdown({ ...next, clock }, mission, moved);
    }
    next = judge({ ...next, clock }, mission, moved);
    if (next.phase === "done") return next;
    if (hadFuel && stageFuel(next.craft!.stack) <= 0) next = say(next, stageEnd(next.craft!.stack) < next.craft!.stack.parts.length ? "Tank empty. Press Stage!" : "Out of propellant.", "bounce");
    if (Math.floor(clock * 2) > Math.floor(state.clock * 2) && i === 0) next = { ...next, trail: [...next.trail, { x: downrangeOf(world, next.craft!), y: height }].slice(-200) };
  }
  return engineSound(next, dt);
}

// ---------- the bottle rocket ----------

export function bottleLaunch(bottle: Pick<BottleState, "water" | "pumps" | "angle">): WaterRocketLaunch {
  const waterVolume = bottle.water / 1000;
  return { waterVolume, pressure: calculatePumpedPressure(SODA_BOTTLE_ROCKET.bottleVolume - waterVolume, PUMP_VOLUME, bottle.pumps), angle: (bottle.angle * Math.PI) / 180 };
}

/** Where a bottle with these settings lands, m. */
export function bottleRange(bottle: Pick<BottleState, "water" | "pumps" | "angle">): number {
  const launch = bottleLaunch(bottle);
  let flight = createWaterRocket(SODA_BOTTLE_ROCKET, launch);
  while (flight.phase !== "landed" && flight.time < 30) flight = advanceWaterRocket(SODA_BOTTLE_ROCKET, launch, flight, 0.05);
  return flight.x;
}

function bottleStep(state: RocketState, mission: WaterMission, input: Input3D, dt: number): RocketState {
  const bottle = state.bottle!;
  if (state.phase === "ready") {
    let { water, pumps, angle } = bottle;
    if (input.pressed.has("up")) pumps += 1;
    if (input.pressed.has("down")) pumps -= 1;
    if (input.held.has("steer-left")) angle += 25 * dt;
    if (input.held.has("steer-right")) angle -= 25 * dt;
    if (input.pressed.has("left")) angle += ANGLE_STEP;
    if (input.pressed.has("right")) angle -= ANGLE_STEP;
    if (input.pressed.has("more-water")) water += WATER_STEP;
    if (input.pressed.has("less-water")) water -= WATER_STEP;
    let go = input.pressed.has("go");
    const pointer = input.pointer;
    let drag = state.drag;
    if (input.pressed.has(POINTER_DOWN) && pointer?.claimed) drag = { part: "bottle", at: pointer.ground ?? { x: 0, y: 0 } };
    if (drag) {
      // Pull back from the bottle: the direction sets the angle and the distance the number of pumps.
      const to = pointer?.ground ?? drag.at;
      const dx = -to.x;
      const dy = 1 - to.y;
      const pull = Math.hypot(dx, dy);
      if (pull > 0.8) {
        angle = (Math.atan2(dy, dx) * 180) / Math.PI;
        pumps = Math.round(pull * 3);
      }
      if (input.pressed.has(POINTER_UP) || !pointer?.down) {
        drag = null;
        if (pull > 1) go = true;
      } else drag = { part: "bottle", at: to };
    }
    const next: BottleState = { ...bottle, water: Math.round(Math.min(WATER_MAX, Math.max(WATER_MIN, water)) * 10) / 10, pumps: Math.min(MAX_PUMPS, Math.max(1, Math.round(pumps))), angle: Math.min(85, Math.max(15, Math.round(angle * 4) / 4)) };
    if (!go) return { ...state, drag, bottle: next };
    return { ...state, drag: null, phase: "flight", bottle: { ...next, flight: createWaterRocket(SODA_BOTTLE_ROCKET, bottleLaunch(next)), left: next.left - 1 }, shots: state.shots + 1, message: "Release!", trail: [], events: sound(state.events, "whoosh", 1, 40) };
  }
  const launch = bottleLaunch(bottle);
  const flight = advanceWaterRocket(SODA_BOTTLE_ROCKET, launch, bottle.flight!, dt);
  const clock = state.clock + dt;
  const next: RocketState = { ...state, clock, bottle: { ...bottle, flight }, best: Math.max(state.best, flight.y), trail: [...state.trail, { x: flight.x, y: flight.y }].slice(-300) };
  if (flight.phase !== "landed") return next;
  const miss = flight.x - mission.pad.at;
  if (Math.abs(miss) <= mission.pad.halfWidth) return finish(next, true, `On the pad, ${flight.x.toFixed(0)} m away!`);
  const text = `Landed ${Math.abs(miss).toFixed(0)} m ${miss > 0 ? "past" : "short of"} the pad.`;
  if (bottle.left === 0) return finish(next, false, `${text} That was your last bottle.`);
  return { ...next, phase: "ready", message: `${text} ${bottle.left} ${bottle.left === 1 ? "bottle" : "bottles"} left.`, bottle: { ...bottle, flight: null }, events: sound(next.events, "splash") };
}

// ---------- the parachute drop ----------

function dropStep(state: RocketState, mission: DropMission, input: Input3D, dt: number): RocketState {
  let drop = state.drop!;
  let next = state;
  if (state.phase === "ready") {
    if (input.pressed.has("left") || input.pressed.has("right")) drop = { ...drop, canopy: 1 - drop.canopy };
    if (drop !== state.drop) return say({ ...state, drop }, `${CANOPIES[drop.canopy]!.name} packed.`);
    return input.pressed.has("go") ? say({ ...state, phase: "flight" }, "Dropped! Open the canopy when you judge it right.", "whoosh") : state;
  }
  if (input.pressed.has("chute") && !drop.open) {
    drop = { ...drop, open: true };
    next = say(next, "Canopy open!", "whoosh");
  }
  const clock = next.clock + dt;
  // The canopy moves with the air, so drag acts on the velocity relative to the wind.
  const wind = drop.open ? mission.wind : 0;
  const rx = drop.vx - wind;
  const speed = Math.hypot(rx, drop.vy);
  const area = CAPSULE_DRAG_AREA + (drop.open ? CANOPIES[drop.canopy]!.area : 0);
  const k = speed > 0 ? calculateDragForce(SEA_LEVEL_AIR_DENSITY, 1, area, speed) / (CAPSULE_MASS * speed) : 0;
  const damp = 1 / (1 + k * dt);
  const vx = wind + rx * damp;
  const vy = (drop.vy - 9.80665 * dt) * damp;
  drop = { ...drop, vx, vy, x: drop.x + vx * dt, y: Math.max(0, drop.y + vy * dt) };
  next = { ...next, clock, drop, trail: Math.floor(clock * 4) > Math.floor(state.clock * 4) ? [...next.trail, { x: drop.x, y: drop.y }].slice(-200) : next.trail };
  if (drop.y > 0) return next;
  const down = Math.hypot(vx - wind, vy);
  const miss = drop.x - mission.pad.at;
  if (down > DROP_SAFE_SPEED) return finish({ ...next, landed: true }, false, `Too hard: ${down.toFixed(1)} m/s. Open sooner or pack the larger canopy.`);
  if (Math.abs(miss) > mission.pad.halfWidth) return finish({ ...next, landed: true }, false, `Soft, but ${Math.abs(miss).toFixed(0)} m ${miss > 0 ? "past" : "short of"} the pad. ${miss > 0 ? "Open later." : "Open sooner."}`);
  return finish({ ...next, landed: true }, true, `A soft landing on the pad at ${down.toFixed(1)} m/s!`);
}

export function stepRocket(state: RocketState, input: Input3D, dt: number): RocketState {
  if (state.phase === "done") return state;
  if (state.phase === "hangar") return hangarStep(state, input);
  const mission = missionOf(state.mission);
  if (mission.kind === "water") return bottleStep(state, mission, input, dt);
  if (mission.kind === "drop") return dropStep(state, mission, input, dt);
  const viewed = input.pressed.has("view") ? say({ ...state, orbitView: !state.orbitView }, state.orbitView ? "Following the craft." : "Orbit camera: the whole world and your path.") : state;
  return flightStep(viewed, input, dt);
}

export function rocketStars(state: RocketState): 1 | 2 | 3 {
  const mission = missionOf(state.mission);
  if (mission.kind === "water") return state.shots <= 1 ? 3 : state.shots <= 3 ? 2 : 1;
  if (mission.kind === "drop") return Math.abs(state.drop!.x - mission.pad.at) <= mission.pad.halfWidth / 3 ? 3 : Math.abs(state.drop!.x - mission.pad.at) <= (mission.pad.halfWidth * 2) / 3 ? 2 : 1;
  if (mission.kind === "lander") {
    const left = stageFuel(state.craft!.stack) / (500 * mission.fuelShare);
    return left >= 0.4 ? 3 : left >= 0.15 ? 2 : 1;
  }
  const spare = mission.maxParts - state.build.length;
  const fuel = state.craft!.stack.fuel.reduce((sum, value) => sum + value, 0);
  return spare >= 1 || fuel > 300 ? 3 : fuel > 50 ? 2 : 1;
}

const flightView = (state: RocketState) => {
  const mission = missionOf(state.mission);
  if (mission.kind !== "launch" && mission.kind !== "lander") return null;
  const craft = state.craft!;
  const world = worldOf(mission);
  return { world, craft, height: heightOf(world, craft), velocity: localVelocity(craft), orbit: orbitOf(world, craft) };
};

/** Heights are squeezed far from the ground so both the pad and space fit the scene. */
export const squeeze = (metres: number): number => {
  const size = Math.abs(metres);
  return Math.sign(metres) * (size < 20 ? size : 20 + 20 * Math.log(size / 20));
};

export function describeRocket(state: RocketState): string {
  const mission = missionOf(state.mission);
  if (state.phase === "hangar" && mission.kind === "launch") {
    return `${mission.title}. Hangar. Parts available: ${mission.parts.map((id) => PARTS[id]!.name).join(", ")}. Chosen: ${PARTS[mission.parts[state.choice]!]!.name}. Rocket from the bottom: ${state.build.length ? state.build.map((id) => PARTS[id]!.name).join(", ") : "empty"}. ${buildSummary(state.build)}`;
  }
  if (mission.kind === "water") {
    const b = state.bottle!;
    return `${mission.title}. Pad ${mission.pad.at} metres away. Water ${b.water.toFixed(1)} litres, ${b.pumps} pumps, angle ${b.angle} degrees, ${b.left} bottles left.${b.flight ? ` In flight at ${b.flight.x.toFixed(0)} metres, ${b.flight.y.toFixed(0)} metres up.` : ""}`;
  }
  if (mission.kind === "drop") {
    const d = state.drop!;
    return `${mission.title}. Pad ${mission.pad.at} metres downwind, wind ${mission.wind} metres per second. Capsule ${d.y.toFixed(0)} metres up, ${d.x.toFixed(0)} metres along, falling at ${Math.abs(d.vy).toFixed(0)} metres per second. ${CANOPIES[d.canopy]!.name}, ${d.open ? "open" : "closed"}.`;
  }
  const view = flightView(state)!;
  const pad = mission.kind === "lander" && mission.pad ? ` Pad ${(mission.pad.at - downrangeOf(view.world, view.craft)).toFixed(0)} metres ahead.` : "";
  return `${mission.title}. Height ${km(view.height)}, climbing at ${view.velocity.up.toFixed(0)} and moving sideways at ${view.velocity.along.toFixed(0)} metres per second. Throttle ${Math.round(state.throttle * 100)} percent, lean ${Math.round((view.craft.tilt * 180) / Math.PI)} degrees. Propellant in this stage ${stageFuel(view.craft.stack).toFixed(0)} kilograms.${pad}`;
}

const inFlight = (state: RocketState) => (state.phase === "ready" || state.phase === "flight") && state.craft !== null;

export const rocketBuilder: GameDefinition3D<RocketState> = {
  id: "rocket-builder",
  title: "Rocket Builder & Launcher",
  worldId: "astronomy",
  host: "nova",
  music: "space",
  howToPlay: "In the hangar drag parts onto the pad (or choose with Left and Right and fit with Up; Down removes). Press Enter to go. In flight Up and Down set the throttle, hold A and D to lean, Space drops a stage, G opens the parachute, W speeds up time, V switches to the orbit camera.",
  levels: MISSIONS.map((mission) => ({ id: mission.id, title: mission.title, goal: mission.goal })),
  actions: [
    { id: "left", label: "◀ Choose", keys: ["ArrowLeft"], touchButton: true },
    { id: "right", label: "Choose ▶", keys: ["ArrowRight"], touchButton: true },
    { id: "up", label: "▲ Add / more", keys: ["ArrowUp"], touchButton: true },
    { id: "down", label: "▼ Remove / less", keys: ["ArrowDown"], touchButton: true },
    { id: "less-water", label: "− Water", keys: ["j", "J"], touchButton: true },
    { id: "more-water", label: "+ Water", keys: ["l", "L"], touchButton: true },
    { id: "full", label: "Throttle on/off", keys: ["f", "F"], touchButton: true },
    { id: "steer-left", label: "⟲ Lean", keys: ["a", "A"], hold: true, touchButton: true },
    { id: "steer-right", label: "Lean ⟳", keys: ["d", "D"], hold: true, touchButton: true },
    { id: "upright", label: "Upright", keys: ["s", "S"], touchButton: true },
    { id: "stage", label: "Stage", keys: [" "], touchButton: true },
    { id: "chute", label: "Parachute", keys: ["g", "G"], touchButton: true },
    { id: "warp", label: "Time ×", keys: ["w", "W"], touchButton: true },
    { id: "view", label: "Orbit view", keys: ["v", "V"], touchButton: true },
    { id: "go", label: "Go!", keys: ["Enter"], touchButton: true },
  ],
  available: (state, action) => {
    const mission = missionOf(state.mission);
    if (state.phase === "done") return false;
    if (state.phase === "hangar") return ["left", "right", "up", "down", "go"].includes(action);
    if (mission.kind === "water") return state.phase === "ready" && ["left", "right", "up", "down", "less-water", "more-water", "go"].includes(action);
    if (mission.kind === "drop") return state.phase === "ready" ? ["left", "right", "go"].includes(action) : action === "chute" && !state.drop!.open;
    if (action === "stage") return state.phase === "flight" && stageCount(state.craft!.stack.parts) > 1;
    if (action === "chute") return state.craft!.stack.parts.includes("chute") && !state.craft!.chute;
    if (action === "go") return state.phase === "ready";
    return ["up", "down", "full", "steer-left", "steer-right", "upright", "warp", "view"].includes(action);
  },
  actionLabel: (state, action) => {
    const mission = missionOf(state.mission);
    if (state.phase === "hangar") return action === "up" ? "▲ Add part" : action === "down" ? "▼ Remove" : null;
    if (mission.kind === "water") return ({ left: "◀ Steeper", right: "Flatter ▶", up: "▲ Pump", down: "▼ Let air out" } as Record<string, string>)[action] ?? null;
    if (mission.kind === "drop") return null;
    if (action === "view") return state.orbitView ? "Follow view" : "Orbit view";
    return action === "up" ? "▲ Throttle" : action === "down" ? "▼ Throttle" : null;
  },
  timing: { fixedTimeStepSeconds: FIXED_STEP },
  create: createRocket,
  step: stepRocket,
  verdict: (state) => ({ status: state.phase !== "done" ? "playing" : state.won ? "won" : "lost", message: state.message }),
  stars: rocketStars,
  hud: (state) => {
    if (!inFlight(state)) return {};
    const full = state.craft!.stack.parts.slice(0, stageEnd(state.craft!.stack)).reduce((sum, id) => sum + PARTS[id]!.propellant, 0);
    return { meter: { label: "Fuel", value: full ? stageFuel(state.craft!.stack) / full : 0, text: `${stageFuel(state.craft!.stack).toFixed(0)} kg` } };
  },
  pills: (state) => {
    const mission = missionOf(state.mission);
    if (state.phase === "hangar" && mission.kind === "launch") return [`Chosen: ${PARTS[mission.parts[state.choice]!]!.name}`, `${state.build.length} of ${mission.maxParts} parts`, ...balanceCues(state.build, worldOf(mission))];
    if (mission.kind === "water") return [`Pad ${mission.pad.at} m`, `${state.bottle!.water.toFixed(1)} L water · ${state.bottle!.pumps} pumps · ${state.bottle!.angle}°`, `${state.bottle!.left} bottles`];
    if (mission.kind === "drop") return [`Pad ${(mission.pad.at - state.drop!.x).toFixed(0)} m ahead · wind ${mission.wind} m/s`, `Height ${state.drop!.y.toFixed(0)} m · falling ${Math.abs(state.drop!.vy).toFixed(0)} m/s`, `${CANOPIES[state.drop!.canopy]!.name} ${state.drop!.open ? "open" : "packed"}`];
    const view = flightView(state)!;
    const extra =
      mission.kind === "lander"
        ? mission.pad ? [`Pad ${(mission.pad.at - downrangeOf(view.world, view.craft)).toFixed(0)} m ahead`] : []
        : mission.target.type === "orbit" || mission.target.type === "escape"
          ? [`Path: ${view.orbit.energy >= 0 ? "escaping" : `high ${km(view.orbit.apoapsis)}, low ${km(view.orbit.periapsis)}`}`]
          : [];
    return [`Height ${km(view.height)}`, `Up ${view.velocity.up.toFixed(0)} · side ${view.velocity.along.toFixed(0)} m/s`, `Throttle ${Math.round(state.throttle * 100)}% · lean ${Math.round((view.craft.tilt * 180) / Math.PI)}° (aim ${Math.round((state.wanted * 180) / Math.PI)}°) · ${WARPS[state.warp]}×`, ...extra];
  },
  describe: describeRocket,
  sounds: (state) => state.events,
  claimsPointer: (state, ground) => {
    const mission = missionOf(state.mission);
    if (state.phase === "hangar" && mission.kind === "launch") {
      return mission.parts.some((_, i) => Math.hypot(ground.x - trayPoint(i).x, ground.y - trayPoint(i).y) <= 0.75) || (Math.abs(ground.x) <= 1.6 && ground.y >= 0 && ground.y <= buildHeight(state.build));
    }
    return mission.kind === "water" && state.phase === "ready" && Math.hypot(ground.x, ground.y - 1) <= 2.5;
  },
  focus: (state) => {
    const mission = missionOf(state.mission);
    const side = { heading: -Math.PI / 2, pitch: 0.08 };
    // Aimed low, so the pad stays above the buttons along the bottom of the screen.
    if (state.phase === "hangar") return { ...side, target: { x: -1.5, y: 0, height: 3.4 }, range: 6.8, moving: false };
    if (mission.kind === "water") {
      const flight = state.bottle!.flight;
      return flight ? { ...side, target: { x: squeeze(flight.x), y: 0, height: Math.max(5, squeeze(flight.y)) }, range: 8, moving: true } : { ...side, target: { x: squeeze(mission.pad.at) / 2, y: 0, height: 7 }, range: squeeze(mission.pad.at) / 3 + 2.5, moving: false };
    }
    if (mission.kind === "drop") return { ...side, target: { x: squeeze(state.drop!.x), y: 0, height: Math.max(5, squeeze(state.drop!.y)) }, range: 9, moving: state.phase === "flight" };
    const world = worldOf(mission);
    if (state.orbitView) return { ...side, target: { x: 0, y: 0, height: ORBIT_VIEW_HEIGHT }, pitch: 0.05, range: 12.5, moving: false };
    const x = squeeze(downrangeOf(world, state.craft!));
    const height = heightOf(world, state.craft!);
    // The launch camera stands beside the pad at a slant; once clear of it the camera follows side-on.
    if (mission.kind === "launch" && height < LAUNCH_CAMERA_HEIGHT) return { target: { x, y: 0, height: squeeze(height) + 3 }, heading: -Math.PI / 2 + 0.55, pitch: 0.03, range: 5, moving: state.phase === "flight" };
    return { ...side, target: { x, y: 0, height: squeeze(height) + 2 }, range: 6.5, moving: state.phase === "flight" };
  },
  framing: (level) => {
    const mission = missionOf(level);
    const radius = mission.kind === "launch" ? 14 : 38;
    return { center: { x: mission.kind === "launch" ? 0 : 20, y: 0, height: mission.kind === "launch" ? 8 : 30 }, radius, heading: -Math.PI / 2, pitch: 0.12 };
  },
  overviewLabel: "Wide view",
  controlHint: (state, level) => {
    if (level !== 0 || state.phase !== "hangar" || state.build.length > 0 || state.drag) return null;
    return { text: "Drag a part onto the pad: engine first!", from: trayPoint(0), to: { x: 0, y: 0.6 } };
  },
  aimPreview: (state, level) => {
    const mission = missionOf(level);
    if (mission.kind !== "water" || state.phase !== "ready") return [];
    const b = state.bottle!;
    const launch = bottleLaunch(b);
    let flight = createWaterRocket(SODA_BOTTLE_ROCKET, launch);
    const points: PlanPoint[] = [];
    // Only the start of the path is shown, less of it on the later mission.
    for (let i = 0; i < (level < 3 ? 14 : 7) && flight.phase !== "landed"; i += 1) {
      flight = advanceWaterRocket(SODA_BOTTLE_ROCKET, launch, flight, 0.07);
      points.push({ x: squeeze(flight.x), y: squeeze(flight.y) });
    }
    return points;
  },
  hint: (level) => missionOf(level).hint,
  scienceView: (state) => {
    const mission = missionOf(state.mission);
    if (state.phase === "hangar") {
      const stack = createStack(state.build);
      const m = massProperties(stack);
      return [
        { label: "Mass", value: `${m.mass.toFixed(0)} kg` },
        { label: "Thrust ÷ weight", value: state.build.length ? thrustToWeight(stack, worldOf(mission)).toFixed(2) : "—" },
        { label: "Δv by stage", value: state.build.length ? stageDeltaV(state.build).map((v) => `${v.toFixed(0)} m/s`).join(" + ") : "—" },
        { label: "Centre of mass", value: `${m.centreOfMass.toFixed(2)} m up` },
        { label: "Centre of pressure", value: `${m.centreOfPressure.toFixed(2)} m up` },
      ];
    }
    if (mission.kind === "water") {
      const b = state.bottle!;
      return [
        { label: "Air pressure", value: `${((bottleLaunch(b).pressure - ATMOSPHERIC_PRESSURE) / 1000).toFixed(0)} kPa above outside` },
        { label: "Water", value: `${b.water.toFixed(1)} kg` },
        { label: "Speed", value: b.flight ? `${Math.hypot(b.flight.vx, b.flight.vy).toFixed(1)} m/s` : "—" },
      ];
    }
    if (mission.kind === "drop") {
      const d = state.drop!;
      return [
        { label: "Falling speed", value: `${Math.abs(d.vy).toFixed(1)} m/s` },
        { label: "Sideways speed", value: `${d.vx.toFixed(1)} m/s` },
        { label: "Drag area", value: `${(CAPSULE_DRAG_AREA + (d.open ? CANOPIES[d.canopy]!.area : 0)).toFixed(1)} m²` },
      ];
    }
    const view = flightView(state)!;
    const m = massProperties(view.craft.stack);
    return [
      { label: "Mass", value: `${m.mass.toFixed(0)} kg` },
      { label: "Thrust", value: `${(thrustOf(view.craft.stack, view.world, view.height, state.throttle) / 1000).toFixed(1)} kN` },
      { label: "Gravity", value: `${gravityAtHeight(view.world, view.height).toFixed(2)} m/s²` },
      { label: "Speed", value: `${Math.hypot(view.craft.vx, view.craft.vy).toFixed(0)} m/s` },
      { label: "Highest point of path", value: view.orbit.energy >= 0 ? "none: escaping" : km(view.orbit.apoapsis) },
      { label: "Lowest point of path", value: km(view.orbit.periapsis) },
      { label: "Balance", value: isStable(m) ? "stable" : "unstable in air" },
    ];
  },
  // Failures replay too: watching one again shows what went wrong.
  worthReplaying: (state) => state.phase === "done",
  replayKey: (state) => (state.phase === "hangar" || state.phase === "ready" ? 0 : 1 + state.shots),
  science: {
    idea: "A rocket pushes gas backwards, and the gas pushes the rocket forwards. As propellant burns the rocket gets lighter and speeds up faster. Dropping empty tanks means less to push. Gravity weakens with height, air thins out, and to stay in orbit you need great sideways speed, not just height.",
    formula: "Δv = I_sp g₀ ln(m₀ / m₁).  Gravity g = μ / r².  Drag F = ½ ρ C_d A v².  Orbit speed √(μ / r); escape speed √(2 μ / r).",
    explain: (state) => {
      const mission = missionOf(state.mission);
      if (mission.kind === "water") {
        const b = state.bottle!;
        return [
          { label: "Water", value: `${b.water.toFixed(1)} L` },
          { label: "Pump strokes", value: `${b.pumps}` },
          { label: "Angle", value: `${b.angle}°` },
          { label: "Bottles used", value: `${state.shots}` },
        ];
      }
      if (mission.kind === "drop") {
        return [
          { label: "Canopy", value: CANOPIES[state.drop!.canopy]!.name },
          { label: "Capsule mass", value: `${CAPSULE_MASS} kg` },
          { label: "Wind", value: `${mission.wind} m/s` },
          { label: "Fall time", value: `${state.clock.toFixed(1)} s` },
        ];
      }
      const parts = mission.kind === "lander" ? mission.parts : state.build;
      return [
        { label: "Rocket", value: parts.length ? parts.map((id) => PARTS[id]!.name).join(", ") : "not built yet" },
        { label: "Δv by stage", value: parts.length ? stageDeltaV(parts).map((v) => `${v.toFixed(0)} m/s`).join(" + ") : "—" },
        { label: "Highest point", value: km(state.best) },
        { label: "Flight time", value: `${state.clock.toFixed(0)} s` },
        { label: "World radius", value: km(worldOf(mission).radius) },
        { label: "Surface gravity", value: `${worldOf(mission).gravity.toFixed(2)} m/s²` },
      ];
    },
    assumptions: "Flight is flat (two dimensions) around round worlds that are much smaller than the real ones, so reaching orbit takes minutes; they do not spin. Engines have constant efficiency (space engines are weak in thick air), parts are rigid, staging is instant, and there is no heating, lift or wind in rocket flight. The scene squeezes great heights and distances so they fit the screen. Bottle rockets and the capsule use their own simpler drag models.",
  },
  cosmetics: [
    { id: "white", group: "Rocket paint", title: "White", stars: 0, colour: "#eef0f6" },
    { id: "orange", group: "Rocket paint", title: "Sunset", stars: 10, colour: "#ff8a3d" },
    { id: "teal", group: "Rocket paint", title: "Lagoon", stars: 24, colour: "#19b5b0" },
    { id: "gold", group: "Rocket paint", title: "Gold", stars: 38, colour: "#e0a91b" },
  ],
};
