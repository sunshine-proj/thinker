import { createRandom, emitParticles, stepParticles, type Particle } from "../../../game-engine/arcade/art/motion";
import { POINTER_DOWN, POINTER_UP, type ArcadeInput, type ArcadeRules } from "../../../game-engine/arcade/arcadeTypes";
import type { SoundEffect } from "../../../services/audio/arcadeAudio";
import { Vector2 } from "../../../physics/core";
import { traceRay, type OpticalElement, type OpticalScene, type TraceResult } from "../../../physics/optics";

/**
 * Laser Heist (ROADMAP tasks 292 and 293): turn mirrors by dragging to send a laser to its target. Ten museum vaults
 * with guards, where the beam is only shown once you fire, then the ten mazes of Laser Maze, where the beam is always
 * on and bends through glass (src/physics/optics, ray tracing).
 */
export const ROOM = { width: 100, height: 60 } as const;
const MIRROR_LENGTH = 10;
export const GEM_RADIUS = 3;
export const GUARD_RADIUS = 4;

interface Point { readonly x: number; readonly y: number }
interface Vault { readonly title: string; readonly goal: string; readonly laser: Point; readonly mirrors: readonly Point[]; readonly gem: Point; readonly guards: readonly Point[] }
export const VAULTS: readonly Vault[] = [
  { title: "The first vault", goal: "Turn the mirror so the laser bounces up to the gem.", laser: { x: 5, y: 10 }, mirrors: [{ x: 60, y: 10 }], gem: { x: 60, y: 50 }, guards: [{ x: 85, y: 10 }, { x: 25, y: 40 }] },
  { title: "Around the corner", goal: "Two mirrors: guide the beam up, then across to the gem, avoiding the guards.", laser: { x: 5, y: 10 }, mirrors: [{ x: 40, y: 10 }, { x: 40, y: 50 }], gem: { x: 90, y: 50 }, guards: [{ x: 70, y: 10 }, { x: 65, y: 30 }] },
  { title: "The zigzag", goal: "Three mirrors, three guards. Up, across and back down to the gem.", laser: { x: 5, y: 10 }, mirrors: [{ x: 30, y: 10 }, { x: 30, y: 50 }, { x: 70, y: 50 }], gem: { x: 70, y: 10 }, guards: [{ x: 50, y: 10 }, { x: 50, y: 30 }, { x: 90, y: 50 }] },
  { title: "Top shelf", goal: "The gem sits high up on the right. Two mirrors: up, then across.", laser: { x: 5, y: 10 }, mirrors: [{ x: 50, y: 10 }, { x: 50, y: 40 }], gem: { x: 90, y: 40 }, guards: [{ x: 75, y: 10 }, { x: 50, y: 55 }, { x: 25, y: 40 }] },
  { title: "Turn back", goal: "Send the beam up, then back to the left. Watch the guard in the middle!", laser: { x: 5, y: 10 }, mirrors: [{ x: 80, y: 10 }, { x: 80, y: 45 }], gem: { x: 20, y: 45 }, guards: [{ x: 95, y: 10 }, { x: 80, y: 57 }, { x: 50, y: 25 }] },
  { title: "Down the shaft", goal: "Up, across, then straight down into the shaft where the gem hides.", laser: { x: 5, y: 10 }, mirrors: [{ x: 20, y: 10 }, { x: 20, y: 50 }, { x: 60, y: 50 }], gem: { x: 60, y: 25 }, guards: [{ x: 40, y: 10 }, { x: 20, y: 58 }, { x: 85, y: 50 }] },
  { title: "Spiral", goal: "Four mirrors spiral the beam round the room to the gem in the middle.", laser: { x: 5, y: 10 }, mirrors: [{ x: 85, y: 10 }, { x: 85, y: 50 }, { x: 15, y: 50 }, { x: 15, y: 30 }], gem: { x: 50, y: 30 }, guards: [{ x: 95, y: 10 }, { x: 85, y: 58 }, { x: 5, y: 50 }, { x: 15, y: 20 }] },
  { title: "Low corridor", goal: "Up, across, and back down to a gem on the floor at the far end.", laser: { x: 5, y: 10 }, mirrors: [{ x: 35, y: 10 }, { x: 35, y: 45 }, { x: 80, y: 45 }], gem: { x: 80, y: 15 }, guards: [{ x: 60, y: 10 }, { x: 35, y: 56 }, { x: 95, y: 45 }] },
  { title: "Guard patrol", goal: "Guards everywhere! Find the one safe path with three mirrors.", laser: { x: 5, y: 10 }, mirrors: [{ x: 45, y: 10 }, { x: 45, y: 35 }, { x: 75, y: 35 }], gem: { x: 75, y: 55 }, guards: [{ x: 70, y: 10 }, { x: 45, y: 50 }, { x: 20, y: 35 }, { x: 92, y: 35 }, { x: 75, y: 20 }] },
  { title: "The crown jewel", goal: "Four mirrors and five guards stand between you and the crown jewel.", laser: { x: 5, y: 10 }, mirrors: [{ x: 25, y: 10 }, { x: 25, y: 50 }, { x: 65, y: 50 }, { x: 65, y: 25 }], gem: { x: 90, y: 25 }, guards: [{ x: 45, y: 10 }, { x: 25, y: 58 }, { x: 85, y: 50 }, { x: 65, y: 10 }, { x: 45, y: 25 }] },
];

const MAZE_MIRROR_LENGTH = 12;
export const HOLD_SECONDS = 0.6;

interface Maze {
  readonly title: string;
  readonly goal: string;
  readonly source: Vector2;
  readonly direction: Vector2;
  readonly mirrors: readonly Vector2[];
  readonly extras: readonly OpticalElement[];
  readonly target: { readonly center: Vector2; readonly radius: number };
}

/** The mazes of Laser Maze Live, which Laser Heist took in (ROADMAP task 292), in centimetres. */
export const MAZES: readonly Maze[] = [
  { title: "One mirror", goal: "Turn the mirror so the laser bounces up into the target.", source: new Vector2(2, 15), direction: new Vector2(1, 0), mirrors: [new Vector2(60, 15)], extras: [], target: { center: new Vector2(60, 55), radius: 3 } },
  { title: "Two mirrors", goal: "Use both mirrors to send the beam round the wall.", source: new Vector2(2, 10), direction: new Vector2(1, 0), mirrors: [new Vector2(30, 10), new Vector2(30, 50)], extras: [{ kind: "mirror", start: new Vector2(55, 0), end: new Vector2(55, 30) }], target: { center: new Vector2(85, 15), radius: 3 } },
  { title: "Through the glass", goal: "Aim through a glass block (n = 1.5): the beam bends as it enters and leaves.", source: new Vector2(2, 50), direction: new Vector2(1, 0), mirrors: [new Vector2(25, 50)], extras: [{ kind: "block", min: new Vector2(45, 15), max: new Vector2(65, 40), refractiveIndex: 1.5 }], target: { center: new Vector2(90, 12), radius: 2.5 } },
  { title: "Straight down", goal: "Turn the mirror so the laser bounces down into the target below it.", source: new Vector2(2, 45), direction: new Vector2(1, 0), mirrors: [new Vector2(50, 45)], extras: [], target: { center: new Vector2(50, 6), radius: 3 } },
  { title: "Back and up", goal: "Bounce the beam back up to the left, to the target in the far corner.", source: new Vector2(2, 10), direction: new Vector2(1, 0), mirrors: [new Vector2(80, 10)], extras: [], target: { center: new Vector2(20, 50), radius: 3 } },
  { title: "Low road", goal: "Down, then along under the wall to the target.", source: new Vector2(2, 50), direction: new Vector2(1, 0), mirrors: [new Vector2(35, 50), new Vector2(35, 10)], extras: [{ kind: "mirror", start: new Vector2(60, 20), end: new Vector2(60, 60) }], target: { center: new Vector2(90, 10), radius: 3 } },
  { title: "Slanted start", goal: "The laser points up at an angle. Catch it with the mirror and send it to the target.", source: new Vector2(2, 5), direction: new Vector2(1, 1), mirrors: [new Vector2(50, 53)], extras: [], target: { center: new Vector2(90, 10), radius: 3 } },
  { title: "Glass detour", goal: "Bounce the beam up through the glass block to the target above it. The glass bends the beam as it goes in and out.", source: new Vector2(2, 10), direction: new Vector2(1, 0), mirrors: [new Vector2(30, 10)], extras: [{ kind: "block", min: new Vector2(45, 30), max: new Vector2(65, 45), refractiveIndex: 1.5 }], target: { center: new Vector2(75, 55), radius: 3 } },
  { title: "Over the wall", goal: "Up, then over the low wall and down onto the target behind it.", source: new Vector2(2, 10), direction: new Vector2(1, 0), mirrors: [new Vector2(30, 10), new Vector2(30, 50)], extras: [{ kind: "mirror", start: new Vector2(60, 0), end: new Vector2(60, 30) }], target: { center: new Vector2(90, 20), radius: 3 } },
  { title: "Grand maze", goal: "Two mirrors and a glass block between you and a small target.", source: new Vector2(2, 30), direction: new Vector2(1, 0), mirrors: [new Vector2(20, 30), new Vector2(20, 55)], extras: [{ kind: "block", min: new Vector2(45, 40), max: new Vector2(60, 60), refractiveIndex: 1.5 }, { kind: "mirror", start: new Vector2(75, 0), end: new Vector2(75, 35) }], target: { center: new Vector2(90, 45), radius: 2 } },
];

/** Fires the laser through a vault's mirrors at the given angles (degrees from the bottom wall). */
export function fireLaser(level: number, angles: readonly number[]): { trace: TraceResult; spotted: number | null } {
  const vault = VAULTS[level] as Vault;
  const scene: OpticalScene = {
    width: ROOM.width,
    height: ROOM.height,
    target: { center: new Vector2(vault.gem.x, vault.gem.y), radius: GEM_RADIUS },
    elements: vault.mirrors.map((mirror, index) => {
      const half = Vector2.fromAngle(((angles[index] ?? 0) * Math.PI) / 180, MIRROR_LENGTH / 2);
      const centre = new Vector2(mirror.x, mirror.y);
      return { kind: "mirror" as const, start: centre.subtract(half), end: centre.add(half) };
    }),
  };
  const trace = traceRay(scene, new Vector2(vault.laser.x, vault.laser.y), new Vector2(1, 0));
  // The first guard the beam passes (within the guard's radius of any segment) sets off the alarm.
  for (let i = 1; i < trace.points.length; i += 1) {
    const a = trace.points[i - 1] as Vector2;
    const b = trace.points[i] as Vector2;
    const spotted = vault.guards.findIndex((guard) => distanceToSegment(new Vector2(guard.x, guard.y), a, b) < GUARD_RADIUS);
    if (spotted >= 0) return { trace, spotted };
  }
  return { trace, spotted: null };
}

function distanceToSegment(point: Vector2, a: Vector2, b: Vector2): number {
  const edge = b.subtract(a);
  const length = edge.dot(edge);
  const t = length === 0 ? 0 : Math.max(0, Math.min(1, point.subtract(a).dot(edge) / length));
  return point.distanceTo(a.add(edge.scale(t)));
}

export const isMaze = (level: number): boolean => level >= VAULTS.length;
export const vaultOf = (level: number): Vault => VAULTS[Math.min(VAULTS.length - 1, Math.max(0, level))]!;
export const mazeOf = (level: number): Maze => MAZES[Math.min(MAZES.length - 1, Math.max(0, level - VAULTS.length))]!;
export const mirrorsOf = (level: number): readonly Point[] => (isMaze(level) ? mazeOf(level).mirrors : vaultOf(level).mirrors);
export const mirrorLength = (level: number): number => (isMaze(level) ? MAZE_MIRROR_LENGTH : MIRROR_LENGTH);
export const stepDegrees = (level: number): number => (isMaze(level) ? 0.5 : 1);

/** The maze's beam with its mirrors at the given angles. */
export function traceMaze(level: number, angles: readonly number[]): TraceResult {
  const maze = mazeOf(level);
  const mirrors: OpticalElement[] = maze.mirrors.map((center, index) => {
    const half = Vector2.fromAngle(((angles[index] ?? 45) * Math.PI) / 180, MAZE_MIRROR_LENGTH / 2);
    return { kind: "mirror", start: center.subtract(half), end: center.add(half) };
  });
  return traceRay({ elements: [...mirrors, ...maze.extras], width: ROOM.width, height: ROOM.height, target: maze.target }, maze.source, maze.direction);
}

export const initialAngles = (level: number): number[] => mirrorsOf(level).map((_, index) => (isMaze(level) ? (index === 0 ? 30 : 120) : 20));

export interface HeistState {
  /** Whether this level is a maze, where the beam is always on. */
  readonly live: boolean;
  readonly angles: readonly number[];
  readonly selected: number;
  readonly dragging: boolean;
  readonly holdFor: number;
  readonly shots: number;
  /** The last shot in a vault; null before the first. */
  readonly last: ReturnType<typeof fireLaser> | null;
  /** In a maze: seconds the beam has stayed on the target, and how close it passes now. */
  readonly held: number;
  readonly closest: number | null;
  readonly solved: boolean;
  readonly time: number;
  readonly fx: readonly Particle[];
  readonly emissions: number;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

// ---------- the stage: the room seen from above ----------
export const PX_PER_CM = 6;
export const ORIGIN = Object.freeze({ x: 180, y: 440 });
export const toStage = (point: Point) => ({ x: ORIGIN.x + point.x * PX_PER_CM, y: ORIGIN.y - point.y * PX_PER_CM });
const GRAB_PX = 90;
const DEAD_PX = 25;
const HOLD_DELAY = 0.35;
const TURN_PER_SECOND = 30;

const wrap = (degrees: number, step: number) => {
  const snapped = Math.round(degrees / step) * step;
  return +(((snapped % 180) + 180) % 180).toFixed(1);
};

export function createHeist(level: number): HeistState {
  const angles = initialAngles(level);
  return { live: isMaze(level), angles, selected: 0, dragging: false, holdFor: 0, shots: 0, last: null, held: 0, closest: isMaze(level) ? traceMaze(level, angles).closestApproach : null, solved: false, time: 0, fx: [], emissions: 0, events: [] };
}

function addEvent(events: HeistState["events"], effect: SoundEffect): HeistState["events"] {
  const id = (events[events.length - 1]?.id ?? 0) + 1;
  return [...events, { id, effect }].slice(-8);
}

const over = (state: HeistState) => state.solved || (state.last !== null && state.last.spotted !== null);

export function stepHeist(state: HeistState, input: ArcadeInput, dt: number, level: number): HeistState {
  const still = { ...state, time: state.time + dt, fx: stepParticles(state.fx, dt, 0, 1) };
  if (over(state)) return still;
  let { angles, selected, dragging, holdFor, shots, last, held, solved, events, fx, emissions } = still;
  const mirrors = mirrorsOf(level);
  const step = stepDegrees(level);
  const turnTo = (degrees: number) => {
    const next = wrap(degrees, step);
    if (next !== angles[selected]) angles = angles.map((angle, index) => (index === selected ? next : angle));
  };
  if (input.pressed.has("next")) selected = (selected + 1) % mirrors.length;
  if (input.pressed.has("previous")) selected = (selected + mirrors.length - 1) % mirrors.length;
  const down = (id: string) => input.held.has(id) || input.pressed.has(id);
  const turning = (down("left") ? 1 : 0) - (down("right") ? 1 : 0);
  if (turning === 0) holdFor = 0;
  else {
    const repeats = (seconds: number) => (seconds <= HOLD_DELAY ? 0 : Math.floor(((seconds - HOLD_DELAY) * TURN_PER_SECOND) / step));
    const steps = holdFor === 0 ? 1 : repeats(holdFor + dt) - repeats(holdFor);
    turnTo(angles[selected]! + turning * steps * step);
    holdFor += dt;
  }
  const pointer = input.pointer;
  if (input.pressed.has(POINTER_DOWN) && pointer) {
    const distances = mirrors.map((mirror) => Math.hypot(pointer.x - toStage(mirror).x, pointer.y - toStage(mirror).y));
    const nearest = distances.indexOf(Math.min(...distances));
    if (distances[nearest]! <= GRAB_PX) {
      selected = nearest;
      dragging = true;
      events = addEvent(events, "tap");
    }
  }
  if (dragging && pointer?.down) {
    const centre = toStage(mirrors[selected]!);
    // The mirror lies along the line from its middle to the finger.
    if (Math.hypot(pointer.x - centre.x, pointer.y - centre.y) > DEAD_PX) turnTo((Math.atan2(centre.y - pointer.y, pointer.x - centre.x) * 180) / Math.PI);
  }
  if (input.pressed.has(POINTER_UP) || !pointer?.down) dragging = false;
  const celebrate = (at: Point) => {
    solved = true;
    events = addEvent(events, "catch");
    emissions += 1;
    const spot = toStage(at);
    fx = emitParticles(fx, { x: spot.x, y: spot.y, count: 26, speed: 220, direction: 0, spread: Math.PI * 2, life: 1.2, size: 9, colours: ["#63e6be", "#ffd23f", "#ffffff"], shape: "star" }, createRandom(emissions * 7919 + level));
  };
  let closest = still.closest;
  if (isMaze(level)) {
    const trace = traceMaze(level, angles);
    closest = trace.closestApproach;
    held = trace.hitTarget ? held + dt : 0;
    if (held >= HOLD_SECONDS) celebrate(mazeOf(level).target.center);
  } else if (input.pressed.has("fire")) {
    shots += 1;
    last = fireLaser(level, angles);
    if (last.spotted !== null) events = addEvent(events, "lose");
    else if (last.trace.hitTarget) celebrate(vaultOf(level).gem);
    else events = addEvent(events, "tap");
  }
  return { ...still, angles, selected, dragging, holdFor, shots, last, held, closest, solved, events, fx, emissions };
}

function verdict(state: HeistState, level: number) {
  if (isMaze(level)) {
    if (state.solved) return { status: "won" as const, message: "The beam is locked on the target." };
    return { status: "playing" as const, message: state.held > 0 ? "On target, hold it…" : mazeOf(level).goal };
  }
  if (!state.last) return { status: "playing" as const, message: "Aim the mirrors, then fire." };
  if (state.last.spotted !== null) return { status: "lost" as const, message: `Alarm! Guard ${state.last.spotted + 1} saw the beam.` };
  if (state.solved) return { status: "won" as const, message: `The gem sparkles! You reached it with ${state.shots} shot${state.shots === 1 ? "" : "s"}.` };
  return { status: "playing" as const, message: `Missed: the beam passed ${state.last.trace.closestApproach?.toFixed(0)} cm from the gem. Adjust and fire again.` };
}

export const laserHeist: ArcadeRules<HeistState> = {
  id: "laser-heist",
  title: "Laser Heist",
  worldId: "optics",
  host: "ember",
  theme: "night",
  music: "space",
  howToPlay: "Drag around a mirror to turn it (← → turn, ↑ ↓ pick a mirror). In the vaults press Fire (Space), and keep the beam away from the guards. In the mazes the beam is always on: hold it on the target.",
  levels: [...VAULTS.map((vault, index) => ({ id: `vault-${index + 1}`, title: vault.title, goal: vault.goal })), ...MAZES.map((maze, index) => ({ id: `laser-${index + 1}`, title: maze.title, goal: maze.goal }))],
  actions: [
    { id: "left", label: "Turn left", keys: ["ArrowLeft"], hold: true },
    { id: "right", label: "Turn right", keys: ["ArrowRight"], hold: true },
    { id: "next", label: "Next mirror", keys: ["ArrowUp"] },
    { id: "previous", label: "Previous mirror", keys: ["ArrowDown"] },
    { id: "fire", label: "Fire!", keys: [" ", "Enter"], touchButton: true },
  ],
  timing: { fixedTimeStepSeconds: 1 / 60 },
  create: createHeist,
  step: stepHeist,
  verdict,
  stars: (state, level) => {
    if (!isMaze(level)) return state.shots <= 1 ? 3 : state.shots <= 3 ? 2 : 1;
    const ratio = (state.closest ?? 1) / mazeOf(level).target.radius;
    return ratio <= 0.25 ? 3 : ratio <= 0.6 ? 2 : 1;
  },
  hud: (state, level) => (isMaze(level) ? { meter: { label: "On target", value: Math.min(1, state.held / HOLD_SECONDS), text: `${state.held.toFixed(1)} s` } } : {}),
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const angles = state.angles.map((angle, index) => `mirror ${index + 1} at ${angle} degrees${index === state.selected ? " (picked)" : ""}`).join(", ");
    if (isMaze(level)) return `${angles}. The beam ${state.held > 0 || state.solved ? "hits the target" : `passes ${state.closest?.toFixed(0) ?? "far"} centimetres from the target`}.`;
    const shot = !state.last ? "Not fired yet." : state.last.spotted !== null ? `The beam passes guard ${state.last.spotted + 1}.` : state.last.trace.hitTarget ? "The beam reaches the gem." : "The beam misses the gem.";
    return `${angles}. ${shot}`;
  },
  science: {
    idea: "Light travels in straight lines until it hits something. A flat mirror sends it off at the same angle it came in. Turn a mirror by some angle and the reflected beam turns by twice that. Going into glass, light slows and bends; coming out, it bends back.",
    formula: "Reflection: θ in = θ out (from the normal).  Refraction: n₁ sin θ₁ = n₂ sin θ₂.",
    explain: (state, level) => {
      const trace = isMaze(level) ? traceMaze(level, state.angles) : (state.last?.trace ?? null);
      return [
        { label: "Mirrors", value: state.angles.map((angle) => `${angle}°`).join(", ") },
        { label: "Reflections and refractions", value: trace ? String(trace.events.length) : "not fired yet" },
        { label: "Closest the beam came", value: trace?.closestApproach === null || !trace ? "—" : `${trace.closestApproach.toFixed(1)} cm from the target's middle` },
      ];
    },
    assumptions: "Flat, perfectly reflecting double-sided mirrors, a thin beam in a 100 cm × 60 cm room seen from above, glass of refractive index 1.5, no diffraction and no light lost at surfaces. A guard notices the beam within 4 cm of their middle.",
  },
};
