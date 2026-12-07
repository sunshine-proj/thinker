import { POINTER_DOWN, type ArcadeInput, type ArcadeRules } from "../../../game-engine/play3d/arcadeTypes";
import type { SoundEffect } from "../../../services/audio/arcadeAudio";
import { advanceGlide, applyImpulse, type GlideState } from "../../../physics/mechanics";

/**
 * Space Hockey (ROADMAP task 281): a puck on a frictionless rink in space. Each thruster puff is the same short
 * impulse, so it changes the velocity by Δv = J / m and nothing ever slows the puck but another puff. Two rinks add a
 * sled to push off from, taken over from Ice Puck Pilot: both get equal and opposite impulses (third law).
 *
 * The rink is 20 m × 12 m, x to the right and y up; the stage shows it at 45 px per metre.
 */
export const WIDTH = 20;
export const HEIGHT = 12;
export const PUFF_IMPULSE = 1;
export const GATE_RADIUS = 0.9;
export const STOP_SPEED = 0.3;
export const TIME_LIMIT = 150;
/** How close the puck and sled must be to push against each other, m. */
export const PUSH_REACH = 2;
export const PX_PER_M = 45;
export const toStage = (x: number, y: number) => ({ x: 30 + x * PX_PER_M, y: 540 - y * PX_PER_M });
const fromStage = (x: number, y: number) => ({ x: (x - 30) / PX_PER_M, y: (540 - y) / PX_PER_M });

interface Spot {
  readonly x: number;
  readonly y: number;
}

export interface Rink {
  readonly title: string;
  readonly goal: string;
  readonly massKg: number;
  readonly gates: readonly Spot[];
  readonly goalAt: Spot;
  readonly puffs: number;
  readonly start?: Spot;
  /** A sled just left of the puck, which must glide into its dock no faster than `maxSpeed`. */
  readonly sled?: { readonly massKg: number; readonly dockAt: number; readonly maxSpeed: number };
}

export const RINKS: readonly Rink[] = Object.freeze([
  { title: "First glide", goal: "Puff through the star, then stop in the goal circle.", massKg: 2, gates: [{ x: 10, y: 6 }], goalAt: { x: 17, y: 3 }, puffs: 30 },
  { title: "Star slalom", goal: "Pass through all three stars in order, then stop in the goal.", massKg: 2, gates: [{ x: 6, y: 9 }, { x: 11, y: 3 }, { x: 15, y: 9 }], goalAt: { x: 18, y: 6 }, puffs: 40 },
  { title: "Heavy puck", goal: "This puck is twice as heavy, so each puff changes its speed by half as much.", massKg: 4, gates: [{ x: 7, y: 3 }, { x: 13, y: 9 }], goalAt: { x: 18, y: 3 }, puffs: 60 },
  { title: "Zig-zag", goal: "Down, up, down: three stars, then the goal.", massKg: 2, gates: [{ x: 5, y: 3 }, { x: 9, y: 9 }, { x: 13, y: 3 }], goalAt: { x: 17, y: 9 }, puffs: 50 },
  { title: "Light puck", goal: "A light 1 kg puck: every puff changes its speed by a whole metre per second. Gentle!", massKg: 1, gates: [{ x: 8, y: 8 }, { x: 14, y: 4 }], goalAt: { x: 18, y: 8 }, puffs: 40 },
  { title: "Few puffs", goal: "Only 8 puffs of fuel. Push, glide all the way, then brake.", massKg: 2, gates: [{ x: 10, y: 6 }], goalAt: { x: 18, y: 6 }, puffs: 8 },
  { title: "Big loop", goal: "Loop round the rink and come back to stop in the goal near the start.", massKg: 2, gates: [{ x: 10, y: 10 }, { x: 16, y: 6 }, { x: 10, y: 2 }], goalAt: { x: 4, y: 2 }, puffs: 50 },
  { title: "Tight corners", goal: "A 3 kg puck round three corners. Brake before each turn!", massKg: 3, gates: [{ x: 4, y: 10 }, { x: 16, y: 10 }, { x: 16, y: 2 }], goalAt: { x: 4, y: 2 }, puffs: 70 },
  { title: "Heavy slalom", goal: "The heavy puck again, through four stars.", massKg: 4, gates: [{ x: 5, y: 9 }, { x: 9, y: 3 }, { x: 13, y: 9 }, { x: 17, y: 3 }], goalAt: { x: 18, y: 9 }, puffs: 90 },
  { title: "Grand tour", goal: "Four stars all over the rink, then stop in the middle.", massKg: 2.5, gates: [{ x: 5, y: 10 }, { x: 10, y: 2 }, { x: 15, y: 10 }, { x: 18, y: 4 }], goalAt: { x: 10, y: 6 }, puffs: 80 },
  { title: "Push off", goal: "Push off the heavy sled: it must drift into its dock gently while you fly to the goal.", massKg: 2, start: { x: 10, y: 6 }, sled: { massKg: 6, dockAt: 3, maxSpeed: 0.6 }, gates: [], goalAt: { x: 17, y: 6 }, puffs: 30 },
  { title: "Light sled", goal: "Now the sled is the light one, so it flies off fastest. Dock it gently, then take the star.", massKg: 4, start: { x: 10, y: 3 }, sled: { massKg: 1, dockAt: 3, maxSpeed: 2.5 }, gates: [{ x: 13, y: 6 }], goalAt: { x: 17, y: 9 }, puffs: 60 },
]);

const DIRECTIONS = { left: [-1, 0], right: [1, 0], up: [0, 1], down: [0, -1] } as const;

export interface HockeyState {
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly sled: (GlideState & { readonly docked: boolean }) | null;
  readonly next: number;
  readonly puffs: number;
  readonly pushes: number;
  readonly time: number;
  readonly problem: string | null;
  readonly trail: readonly Spot[];
  /** The direction of the last puff and when it was fired, for the flame. */
  readonly flame: { readonly dx: number; readonly dy: number; readonly at: number } | null;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

export const rinkOf = (level: number): Rink => RINKS[Math.min(RINKS.length - 1, Math.max(0, level))] as Rink;

export function createRink(level: number): HockeyState {
  const rink = rinkOf(level);
  const start = rink.start ?? { x: 2, y: 6 };
  return { ...start, vx: 0, vy: 0, sled: rink.sled ? { x: start.x - 1, y: start.y, vx: 0, vy: 0, docked: false } : null, next: 0, puffs: rink.puffs, pushes: 0, time: 0, problem: null, trail: [start], flame: null, events: [] };
}

function addEvent(events: HockeyState["events"], effect: SoundEffect): HockeyState["events"] {
  return [...events, { id: (events.at(-1)?.id ?? 0) + 1, effect }].slice(-8);
}

export const canPush = (state: HockeyState): boolean => state.sled !== null && !state.sled.docked && Math.hypot(state.x - state.sled.x, state.y - state.sled.y) <= PUSH_REACH;

export function stepRink(state: HockeyState, input: ArcadeInput, dt: number, level: number): HockeyState {
  const rink = rinkOf(level);
  if (state.problem) return state;
  let puck: GlideState = { x: state.x, y: state.y, vx: state.vx, vy: state.vy };
  let { puffs, pushes, flame, events, sled } = state;
  const puffs0 = puffs;
  const puff = (dx: number, dy: number) => {
    if (puffs <= 0) return;
    puck = applyImpulse(puck, dx * PUFF_IMPULSE, dy * PUFF_IMPULSE, rink.massKg);
    puffs -= 1;
    flame = { dx, dy, at: state.time };
  };
  for (const [id, [dx, dy]] of Object.entries(DIRECTIONS)) if (input.pressed.has(id)) puff(dx, dy);
  // A tap on the rink puffs the puck towards the finger.
  if (input.pressed.has(POINTER_DOWN) && input.pointer) {
    const to = fromStage(input.pointer.x, input.pointer.y);
    const away = Math.hypot(to.x - puck.x, to.y - puck.y);
    if (away > 0.2) puff((to.x - puck.x) / away, (to.y - puck.y) / away);
  }
  if (puffs < puffs0) events = addEvent(events, "tap");
  if (input.pressed.has("push") && sled && canPush(state)) {
    puck = applyImpulse(puck, PUFF_IMPULSE, 0, rink.massKg);
    sled = { ...applyImpulse(sled, -PUFF_IMPULSE, 0, rink.sled!.massKg), docked: false };
    pushes += 1;
    events = addEvent(events, "bounce");
  }
  const moved = advanceGlide(puck, dt);
  let problem: string | null = null;
  if (moved.x < 0 || moved.x > WIDTH || moved.y < 0 || moved.y > HEIGHT) problem = "Bonk! The puck hit the wall. Puff against the motion to slow down.";
  if (sled && !sled.docked) {
    const slid = advanceGlide(sled, dt);
    const speed = Math.hypot(slid.vx, slid.vy);
    sled = { ...slid, docked: false };
    if (Math.abs(slid.x - rink.sled!.dockAt) <= GATE_RADIUS / 2 && speed > 0) {
      if (speed <= rink.sled!.maxSpeed + 1e-9) {
        sled = { x: rink.sled!.dockAt, y: slid.y, vx: 0, vy: 0, docked: true };
        events = addEvent(events, "catch");
      } else problem = `The sled hit its dock at ${speed.toFixed(2)} m/s; it can take ${rink.sled!.maxSpeed} m/s. Push fewer times.`;
    }
  }
  const gate = rink.gates[state.next];
  const next = gate && Math.hypot(moved.x - gate.x, moved.y - gate.y) <= GATE_RADIUS ? state.next + 1 : state.next;
  if (next > state.next) events = addEvent(events, "star");
  const time = state.time + dt;
  const trail = Math.floor(time * 4) > Math.floor(state.time * 4) ? [...state.trail.slice(-120), { x: moved.x, y: moved.y }] : state.trail;
  return { ...moved, sled, next, puffs, pushes, time, problem, trail, flame, events };
}

export function rinkVerdict(state: HockeyState, level: number) {
  const rink = rinkOf(level);
  if (state.problem) return { status: "lost" as const, message: state.problem };
  const speed = Math.hypot(state.vx, state.vy);
  const inGoal = Math.hypot(state.x - rink.goalAt.x, state.y - rink.goalAt.y) <= GATE_RADIUS;
  const passed = state.next >= rink.gates.length;
  const docked = !state.sled || state.sled.docked;
  if (passed && docked && inGoal && speed < STOP_SPEED) return { status: "won" as const, message: `Parked in the goal with ${state.puffs} puffs to spare!` };
  if (state.time > TIME_LIMIT) return { status: "lost" as const, message: "Time is up." };
  let message = state.next < rink.gates.length ? `Head for star ${state.next + 1}.` : inGoal ? "In the goal: now stop! Puff against the motion." : rink.gates.length ? "All stars passed. Now stop in the goal." : "Stop in the goal.";
  if (state.sled && state.pushes === 0) message = "Press Push off: you and the sled get the same push, in opposite directions.";
  else if (!docked && passed && inGoal) message = "Wait in the goal for the sled to dock.";
  return { status: "playing" as const, message };
}

/** Where the puck of this rink would be this long after a single puff to the right from rest. */
const GUESS_SECONDS = 8;

export const spaceHockey: ArcadeRules<HockeyState> = {
  id: "space-hockey",
  title: "Space Hockey",
  worldId: "mechanics",
  host: "pip",
  theme: "space",
  music: "space",
  howToPlay: "Tap the rink to puff the puck towards your finger, or use the arrow keys (or W A S D). To stop, puff against the motion! On sled rinks, Space pushes off.",
  levels: RINKS.map((rink, index) => ({ id: `rink-${index + 1}`, title: rink.title, goal: rink.goal })),
  actions: [
    { id: "left", label: "Puff ◀", keys: ["ArrowLeft", "a", "A"], touchButton: true },
    { id: "up", label: "Puff ▲", keys: ["ArrowUp", "w", "W"], touchButton: true },
    { id: "down", label: "Puff ▼", keys: ["ArrowDown", "s", "S"], touchButton: true },
    { id: "right", label: "Puff ▶", keys: ["ArrowRight", "d", "D"], touchButton: true },
    { id: "push", label: "Push off", keys: [" ", "Enter"], touchButton: true },
  ],
  guess: {
    prompt: `After one puff to the right and nothing else, where will the puck be ${GUESS_SECONDS} seconds later? Tap the spot.`,
    start: toStage(10, 6),
    goodWithin: 60,
    answer: (state, level) => toStage(Math.min(WIDTH, (rinkOf(level).start?.x ?? 2) + (PUFF_IMPULSE / rinkOf(level).massKg) * GUESS_SECONDS), rinkOf(level).start?.y ?? state.y),
  },
  timing: { fixedTimeStepSeconds: 1 / 60 },
  create: createRink,
  step: stepRink,
  verdict: rinkVerdict,
  stars: (state, level, goodGuess) => {
    const rink = rinkOf(level);
    const used = rink.puffs - state.puffs;
    const budget = 6 + 4 * Math.max(1, rink.gates.length) * (rink.massKg / 2);
    const earned = used <= budget ? 3 : used <= budget * 1.6 ? 2 : 1;
    return Math.min(3, earned + (goodGuess ? 1 : 0)) as 1 | 2 | 3;
  },
  hud: (state, level) => ({ ...(rinkOf(level).gates.length > 0 && { goal: { done: state.next, total: rinkOf(level).gates.length, label: "Stars" } }), meter: { label: "Puffs left", value: state.puffs / rinkOf(level).puffs, text: String(state.puffs) } }),
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const rink = rinkOf(level);
    const target = rink.gates[state.next] ?? rink.goalAt;
    const sled = state.sled ? (state.sled.docked ? " The sled is docked." : ` The sled is at ${state.sled.x.toFixed(1)} metres across, moving at ${Math.hypot(state.sled.vx, state.sled.vy).toFixed(2)} metres per second; its dock is ${rink.sled!.dockAt} metres across.`) : "";
    return `Puck at ${state.x.toFixed(1)} metres across and ${state.y.toFixed(1)} up, moving ${state.vx.toFixed(2)} m/s across and ${state.vy.toFixed(2)} m/s up. Next target at ${target.x}, ${target.y}. ${state.next} of ${rink.gates.length} stars passed; ${state.puffs} puffs left.${sled}`;
  },
  science: {
    idea: "With no force, a puck keeps gliding in a straight line at the same speed, forever (Newton's first law). A puff is a force for a short time and changes the velocity by Δv = J / m, so a heavier puck needs more puffs for the same change (second law). Pushing off a sled gives both the same push in opposite directions (third law).",
    formula: "Δv = F Δt / m = J / m.   Push off: m₁v₁ + m₂v₂ = 0.",
    explain: (state, level) => {
      const rink = rinkOf(level);
      const items = [
        { label: "Puck mass", value: `${rink.massKg} kg` },
        { label: "Each puff changes its speed by", value: `${(PUFF_IMPULSE / rink.massKg).toFixed(2)} m/s` },
        { label: "Speed now", value: `${Math.hypot(state.vx, state.vy).toFixed(2)} m/s` },
        { label: "Puffs used", value: String(rink.puffs - state.puffs) },
      ];
      if (rink.sled) items.push({ label: "Sled", value: `${rink.sled.massKg} kg: each push changes its speed by ${(PUFF_IMPULSE / rink.sled.massKg).toFixed(2)} m/s` });
      return items;
    },
    assumptions: "No friction or air; every puff and every push is an instant impulse of 1 N·s on a flat 20 m × 12 m rink; the sled slides only along its own line and stops dead in its dock; stars and goal are counted when the puck's centre is within 0.9 m. Puck and sled are drawn larger than their centres and pass through the stars.",
  },
};
