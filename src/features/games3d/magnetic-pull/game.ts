import { POINTER_DOWN, POINTER_UP } from "../../../game-engine/play3d/arcadeTypes";
import type { GameDefinition3D, Input3D, PlanPoint, Sound3D } from "../../../game-engine/play3d/types";
import { BALL_RADIUS, forceSign, magneticForce, stepCoilHeat, stepMagneticBody, type Body2, type Coil, type FacePole, type Pole } from "../../../physics/electromagnetism/magneticPull";
import { COURSES, HEIGHT, WIDTH, courseOf, type Course } from "./courses";

/**
 * Magnetic Pull (ROADMAP tasks 263–267): guide a ball through courses by holding electromagnets on, switching their
 * poles and placing them. Forces, motion and coil heat come from `src/physics/electromagnetism/magneticPull.ts`.
 * The play plane is upright: plan x runs along the course and plan y is the height.
 */
export const FIXED_STEP = 1 / 60;
/** The course plays slowed down so there is time to react; the physics is unchanged. */
export const PLAYBACK = 0.6;
/** Seconds a pointer must be held before the magnet comes on; a quicker press is a tap that switches the pole. */
export const HOLD_DELAY = 0.18;
export const GRAB_RADIUS = 1.1;
export const MOVE_SPEED = 3;
export const PLACE_STEP = 0.25;

export interface MagnetState {
  readonly x: number;
  readonly y: number;
  readonly pole: Pole;
  readonly current: number;
  readonly mobile: "place" | "crane" | null;
  /** Coil temperature, share of its limit. */
  readonly heat: number;
  readonly cutOut: boolean;
}

export interface PullState {
  readonly course: number;
  readonly ball: Body2;
  readonly magnets: readonly MagnetState[];
  readonly selected: number;
  /** True while field lines are drawn. */
  readonly fieldLines: boolean;
  /** Index of the magnet that is on, or -1. */
  readonly on: number;
  readonly released: boolean;
  /** Seconds of simulated time since the ball was released. */
  readonly clock: number;
  /** Seconds of magnet use left. */
  readonly battery: number;
  readonly rings: readonly boolean[];
  readonly press: { readonly magnet: number; readonly seconds: number; readonly moved: boolean } | null;
  /** Seconds the ball has been still with nothing energised. */
  readonly still: number;
  readonly status: "playing" | "won" | "lost";
  readonly message: string;
  readonly trail: readonly PlanPoint[];
  readonly events: readonly Sound3D[];
}

export function createPull(level: number): PullState {
  const course = courseOf(level);
  return {
    course: level,
    ball: { x: course.start.x, y: course.start.y, vx: course.start.vx ?? 0, vy: 0 },
    magnets: course.magnets.map((magnet) => ({ x: magnet.x, y: magnet.y, pole: magnet.pole, current: magnet.current ?? 1, mobile: magnet.mobile ?? null, heat: 0, cutOut: false })),
    selected: 0,
    fieldLines: false,
    on: -1,
    released: false,
    clock: 0,
    battery: course.battery,
    rings: course.rings.map(() => false),
    press: null,
    still: 0,
    status: "playing",
    message: course.goal,
    trail: [],
    events: [],
  };
}

function sound(events: readonly Sound3D[], effect: Sound3D["effect"], at: PlanPoint, gain = 1, vibrate?: number): readonly Sound3D[] {
  const id = (events[events.length - 1]?.id ?? 0) + 1;
  return [...events, { id, effect, at: { x: at.x, y: 0 }, gain, vibrate }].slice(-8);
}

export const canMove = (state: Pick<PullState, "magnets" | "released">, index: number): boolean => {
  const mobile = state.magnets[index]?.mobile;
  return mobile === "crane" || (mobile === "place" && !state.released);
};

const place = (magnet: MagnetState, x: number, y: number): MagnetState => ({ ...magnet, x: Math.min(WIDTH - 0.6, Math.max(0.6, x)), y: Math.min(HEIGHT - 0.6, Math.max(1.6, y)) });

const nearest = (state: PullState, point: PlanPoint): number => {
  let best = -1;
  let distance = GRAB_RADIUS;
  state.magnets.forEach((magnet, i) => {
    const d = Math.hypot(magnet.x - point.x, magnet.y - point.y);
    if (d <= distance) {
      best = i;
      distance = d;
    }
  });
  return best;
};

const flipped = (magnets: readonly MagnetState[], index: number): readonly MagnetState[] => magnets.map((magnet, i) => (i === index ? { ...magnet, pole: magnet.pole === "N" ? ("S" as const) : ("N" as const) } : magnet));

/** Player input: choosing, switching, moving and energising. Returns the state before the world moves. */
function control(state: PullState, input: Input3D, dt: number): PullState {
  const count = state.magnets.length;
  let { selected, magnets, press, released, events, message } = state;
  if (input.pressed.has("next")) selected = (selected + 1) % count;
  if (input.pressed.has("previous")) selected = (selected + count - 1) % count;
  for (let i = 0; i < count; i += 1) if (input.pressed.has(`magnet-${i + 1}`)) selected = i;
  let flip = input.pressed.has("flip") ? selected : -1;

  const pointer = input.pointer;
  if (input.pressed.has(POINTER_DOWN) && pointer?.claimed && pointer.ground) {
    const found = nearest(state, pointer.ground);
    if (found >= 0) {
      selected = found;
      press = { magnet: found, seconds: 0, moved: false };
    }
  }
  let pointerOn = -1;
  if (press) {
    const magnet = magnets[press.magnet]!;
    const to = pointer?.ground;
    if (to && pointer.down && canMove(state, press.magnet) && (press.moved || Math.hypot(to.x - magnet.x, to.y - magnet.y) > GRAB_RADIUS)) {
      magnets = magnets.map((item, i) => (i === press!.magnet ? place(item, to.x, to.y) : item));
      press = { ...press, moved: true };
    }
    if (input.pressed.has(POINTER_UP) || !pointer?.down) {
      if (!press.moved && press.seconds < HOLD_DELAY) flip = press.magnet;
      press = null;
    } else {
      press = { ...press, seconds: press.seconds + dt };
      // A crane magnet stays on while it is dragged; a magnet being placed does not switch on.
      if (press.seconds >= HOLD_DELAY && (!press.moved || magnets[press.magnet]!.mobile === "crane")) pointerOn = press.magnet;
    }
  }
  if (flip >= 0) {
    magnets = flipped(magnets, flip);
    message = `Magnet ${flip + 1} now shows its ${magnets[flip]!.pole === "N" ? "north" : "south"} pole.`;
    events = sound(events, "tap", magnets[flip]!);
  }
  const dx = (input.held.has("move-right") ? 1 : 0) - (input.held.has("move-left") ? 1 : 0);
  const dy = (input.held.has("move-up") ? 1 : 0) - (input.held.has("move-down") ? 1 : 0);
  if ((dx || dy) && canMove(state, selected)) magnets = magnets.map((magnet, i) => (i === selected ? place(magnet, magnet.x + dx * MOVE_SPEED * dt, magnet.y + dy * MOVE_SPEED * dt) : magnet));

  const wanted = input.held.has("energise") ? selected : pointerOn;
  const on = wanted >= 0 && state.battery > 0 && !magnets[wanted]!.cutOut ? wanted : -1;
  if (input.pressed.has("release")) released = true;
  if (on >= 0) {
    released = true;
    if (on !== state.on) events = sound(events, "pop", magnets[on]!, 0.6, 15);
  }
  return { ...state, selected, magnets, press, released, on, events, message };
}

/** The pole faces whose field lines are drawn: the live magnet (or the chosen one), and what it faces on the ball. */
export function fieldPoles(state: Pick<PullState, "magnets" | "on" | "selected" | "ball" | "course">): readonly FacePole[] {
  const magnet = state.magnets[state.on >= 0 ? state.on : state.selected]!;
  const coil: FacePole = { x: magnet.x, y: magnet.y, sign: magnet.pole === "N" ? 1 : -1, strength: magnet.current };
  const material = courseOf(state.course).material;
  if (material === "aluminium") return [coil];
  // A magnet ball shows its north pole; steel is magnetised so that the face towards the coil is the opposite pole.
  const sign = material === "magnet" ? 1 : (-coil.sign as 1 | -1);
  return [coil, { x: state.ball.x, y: state.ball.y, sign, strength: magnet.current / 2 }];
}

export const activeCoils = (state: Pick<PullState, "magnets" | "on">): readonly Coil[] => (state.on >= 0 ? [state.magnets[state.on]!] : []);

function lose(state: PullState, message: string): PullState {
  return { ...state, status: "lost", on: -1, message, events: sound(state.events, "splash", state.ball, 1, 80) };
}

function physics(state: PullState, course: Course, dt: number): PullState {
  const heated = state.magnets.map((magnet, i) => {
    if (!course.heating) return magnet;
    const heat = stepCoilHeat(magnet.heat, magnet.current, i === state.on, dt);
    return { ...magnet, heat, cutOut: heat >= 1 || (magnet.cutOut && heat > 0.5) };
  });
  let next: PullState = { ...state, magnets: heated, battery: state.on >= 0 ? Math.max(0, state.battery - dt) : state.battery };
  if (state.on >= 0 && heated[state.on]!.cutOut) next = { ...next, on: -1, message: "The coil overheated and cut out. Let it cool.", events: sound(next.events, "bounce", heated[state.on]!) };
  if (!next.released) return next;
  const step = stepMagneticBody(next.ball, { mass: course.mass, material: course.material, coils: activeCoils(next), solids: next.magnets, segments: course.walls, rope: course.rope }, dt);
  const ball = { x: step.x, y: step.y, vx: step.vx, vy: step.vy };
  const clock = next.clock + dt;
  let events = step.impact > 2.5 ? sound(next.events, "bounce", ball, Math.min(1, step.impact / 10)) : next.events;
  let message = next.message;
  const rings = next.rings.map((got, i) => {
    if (got || Math.hypot(ball.x - course.rings[i]!.x, ball.y - course.rings[i]!.y) > 0.9) return got;
    events = sound(events, "star", ball, 1, 20);
    message = "Ring collected!";
    return true;
  });
  const speed = Math.hypot(ball.vx, ball.vy);
  const still = speed < 0.15 && next.on < 0 ? next.still + dt : 0;
  const trail = Math.floor(clock * 20) > Math.floor(next.clock * 20) ? [...next.trail, { x: ball.x, y: ball.y }].slice(-120) : next.trail;
  next = { ...next, ball, clock, rings, events, message, still, trail };
  if (course.hazards.some((zone) => ball.x >= zone.x && ball.x <= zone.x + zone.w && ball.y - BALL_RADIUS <= zone.y + zone.h && ball.y + BALL_RADIUS >= zone.y)) return lose(next, "The ball fell into the danger zone.");
  if (ball.y < -2 || ball.x < -1 || ball.x > WIDTH + 1) return lose(next, "The ball left the course.");
  const cup = course.cup;
  if (Math.hypot(ball.x - cup.x, ball.y - cup.y) <= cup.radius) {
    if (rings.some((got) => !got)) next = { ...next, message: "Collect the rings first." };
    else if (cup.catchSpeed !== undefined && (speed > cup.catchSpeed || next.on >= 0)) next = { ...next, message: next.on >= 0 ? "Switch the magnet off to set it down." : `Too fast to catch: ${speed.toFixed(1)} m/s.` };
    else return { ...next, status: "won", on: -1, message: `In the cup after ${clock.toFixed(1)} s!`, events: sound(next.events, "catch", ball, 1, 60) };
  }
  if (next.battery <= 0 && still > 1.5) return lose(next, "The battery is flat and the ball has stopped.");
  if (clock >= 90) return lose(next, "The ball wandered too long. Try a new plan.");
  return next;
}

export function stepPull(state: PullState, input: Input3D, dt: number): PullState {
  if (state.status !== "playing") return state;
  const controlled = control(input.pressed.has("field") ? { ...state, fieldLines: !state.fieldLines } : state, input, dt);
  return physics(controlled, courseOf(state.course), dt * PLAYBACK);
}

export const usedBattery = (state: PullState): number => courseOf(state.course).battery - state.battery;

export function restart(level: number): PullState {
  return createPull(level);
}

const poleName = (pole: Pole) => (pole === "N" ? "north" : "south");

export const magneticPull: GameDefinition3D<PullState> = {
  id: "magnetic-pull",
  title: "Magnetic Pull",
  worldId: "electromagnetism",
  host: "pip",
  music: "night",
  howToPlay: "Press and hold a magnet to switch it on; tap it to switch its pole; drag magnets marked with arrows. Keys: 1 to 6 or Left and Right choose a magnet, hold Space to switch it on, F switches its pole, I J K L move a movable magnet, Enter lets the ball go, V shows field lines.",
  levels: COURSES.map((course) => ({ id: course.id, title: course.title, goal: course.goal })),
  actions: [
    { id: "previous", label: "◀ Magnet", keys: ["ArrowLeft", "a", "A"], touchButton: true },
    { id: "next", label: "Magnet ▶", keys: ["ArrowRight", "d", "D"], touchButton: true },
    { id: "flip", label: "Switch pole", keys: ["f", "F"], touchButton: true },
    { id: "energise", label: "Hold: power", keys: [" "], hold: true, touchButton: true },
    { id: "release", label: "Let go", keys: ["Enter"], touchButton: true },
    { id: "field", label: "Field lines", keys: ["v", "V"], touchButton: true },
    { id: "move-left", label: "← Move", keys: ["j", "J"], hold: true, touchButton: true },
    { id: "move-right", label: "→ Move", keys: ["l", "L"], hold: true, touchButton: true },
    { id: "move-up", label: "↑ Move", keys: ["i", "I"], hold: true, touchButton: true },
    { id: "move-down", label: "↓ Move", keys: ["k", "K"], hold: true, touchButton: true },
    ...[1, 2, 3, 4, 5, 6].map((n) => ({ id: `magnet-${n}`, label: `Magnet ${n}`, keys: [`${n}`] })),
  ],
  actionLabel: (state, action) => (action === "field" ? (state.fieldLines ? "Hide lines" : "Field lines") : null),
  available: (state, action) => (action.startsWith("move-") ? canMove(state, state.selected) : action === "release" ? !state.released : action === "previous" || action === "next" ? state.magnets.length > 1 : true),
  timing: { fixedTimeStepSeconds: FIXED_STEP },
  create: createPull,
  step: stepPull,
  verdict: (state) => ({ status: state.status, message: state.message }),
  stars: (state) => {
    const used = usedBattery(state) / courseOf(state.course).battery;
    return used <= 0.35 ? 3 : used <= 0.65 ? 2 : 1;
  },
  hud: (state) => {
    const course = courseOf(state.course);
    return {
      goal: course.rings.length ? { done: state.rings.filter(Boolean).length, total: course.rings.length, label: "Rings" } : undefined,
      meter: { label: "Battery", value: state.battery / course.battery, text: `${state.battery.toFixed(1)} s` },
    };
  },
  pills: (state) => {
    const magnet = state.magnets[state.selected]!;
    const heat = courseOf(state.course).heating ? ` · coil heat ${Math.round(Math.min(1, magnet.heat) * 100)}%${magnet.cutOut ? " (cut out)" : ""}` : "";
    return [`Magnet ${state.selected + 1}: ${poleName(magnet.pole)} face${state.on === state.selected ? ", ON" : ", off"}${heat}`];
  },
  describe: (state) => {
    const course = courseOf(state.course);
    const cup = course.cup;
    return `${course.title}. A ${course.material === "magnet" ? "magnet ball showing its north pole" : course.material === "steel" ? "steel ball" : "aluminium ball"} at ${state.ball.x.toFixed(1)}, ${state.ball.y.toFixed(1)} metres. The cup is at ${cup.x}, ${cup.y}${cup.catchSpeed ? `, catching below ${cup.catchSpeed} metres per second` : ""}. ${state.magnets.map((magnet, i) => `Magnet ${i + 1} at ${magnet.x.toFixed(1)}, ${magnet.y.toFixed(1)}, ${poleName(magnet.pole)}${magnet.mobile ? ", movable" : ""}${state.on === i ? ", on" : ""}`).join(". ")}. ${course.hazards.length ? `${course.hazards.length} danger zones.` : ""}`;
  },
  sounds: (state) => state.events,
  claimsPointer: (state, ground) => nearest(state, ground) >= 0,
  focus: (state) => ({ target: { x: WIDTH / 2, y: 0, height: HEIGHT / 2 - 0.5 }, heading: -Math.PI / 2, pitch: 0.1, range: 5.6, moving: state.released, whole: true }),
  framing: () => ({ center: { x: WIDTH / 2, y: 0, height: HEIGHT / 2 - 1 }, radius: 8.2, heading: -Math.PI / 2, pitch: 0.1 }),
  controlHint: (state, level) => {
    if (level !== 0 || state.released || state.press) return null;
    const magnet = state.magnets[0]!;
    return { text: "Press and hold the magnet to pull the ball!", from: { x: magnet.x, y: magnet.y }, to: { x: magnet.x, y: magnet.y } };
  },
  hint: (level) => courseOf(level).hint,
  scienceView: (state) => {
    const course = courseOf(state.course);
    const magnet = state.magnets[state.selected]!;
    const { fx, fy } = magneticForce(state.ball, course.material, activeCoils(state));
    const sign = forceSign(course.material, magnet.pole);
    return [
      { label: "Ball speed", value: `${Math.hypot(state.ball.vx, state.ball.vy).toFixed(2)} m/s` },
      { label: "Distance to chosen magnet", value: `${Math.hypot(magnet.x - state.ball.x, magnet.y - state.ball.y).toFixed(2)} m` },
      { label: "Chosen magnet would", value: sign > 0 ? "pull" : sign < 0 ? "push" : "do nothing" },
      { label: "Magnetic force now", value: `${Math.hypot(fx, fy).toFixed(1)} N` },
      { label: "Weight", value: `${(course.mass * 9.80665).toFixed(1)} N` },
      { label: "Momentum", value: `${(course.mass * Math.hypot(state.ball.vx, state.ball.vy)).toFixed(2)} kg·m/s` },
    ];
  },
  // Losses replay too: watching again shows where the ball went wrong.
  worthReplaying: (state) => state.status !== "playing" && state.released,
  replayKey: (state) => (state.released ? 1 : 0),
  science: {
    idea: "An electromagnet is only a magnet while current flows. Opposite poles pull and like poles push; unmagnetised steel is pulled by either. The force grows very quickly as things get closer. Once you switch off, momentum keeps the ball going and gravity bends its path.",
    formula: "|F| = 3 K I r / (r² + a²)^{5/2} ≈ 3 K I / r⁴ far away.  Coil heating P = I² R.  Momentum p = m v.",
    explain: (state) => {
      const course = courseOf(state.course);
      return [
        { label: "Time taken", value: `${state.clock.toFixed(1)} s` },
        { label: "Magnet time used", value: `${usedBattery(state).toFixed(1)} of ${course.battery} s` },
        { label: "Ball mass", value: `${course.mass} kg` },
        { label: "Final speed", value: `${Math.hypot(state.ball.vx, state.ball.vy).toFixed(2)} m/s` },
        { label: "Rings", value: `${state.rings.filter(Boolean).length} of ${course.rings.length}` },
        { label: "Ball material", value: course.material === "magnet" ? "permanent magnet" : course.material },
      ];
    },
    assumptions: "The course is flat and upright; its depth is scenery. Each magnet and the ball act as two small dipoles with a softened force, only one coil is on at a time, current switches instantly, the ball cannot turn its poles away, and rolling, air and bounce losses are single numbers. The magnets are far stronger than kitchen magnets, and the course plays in slow motion. Field lines are a sketch of direction and polarity: each facing pole is drawn as a single point pole, so their spacing does not follow the force used for motion.",
  },
  cosmetics: [
    { id: "red", group: "Ball", title: "Cherry", stars: 0, colour: "#e0452f" },
    { id: "blue", group: "Ball", title: "Sky", stars: 15, colour: "#3d8bfd" },
    { id: "green", group: "Ball", title: "Mint", stars: 32, colour: "#2bb673" },
    { id: "gold", group: "Ball", title: "Gold", stars: 52, colour: "#e0a91b" },
  ],
};
