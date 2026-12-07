import { POINTER_DOWN, type ArcadeInput, type ArcadeRules } from "../../../game-engine/play3d/arcadeTypes";
import { createTuning, stepTuning, type Knobs, type Tuning } from "../../../game-engine/play3d/stageTune";
import { addSound } from "../../../game-engine/play3d/tuneCase";
import type { SoundEffect } from "../../../services/audio/arcadeAudio";
import { advanceProjectile, launchProjectile, type ProjectileState } from "../../../physics/mechanics";

/**
 * Water Balloon Fight (ROADMAP task 317): drag to set the throwing angle and speed, then lob balloons over fences and
 * onto balconies. Each balloon is a projectile. The ten gardens are those of the 2D game this replaces.
 */
export const THROW_HEIGHT = 1.2;
export const SPLASH = 0.6;
export const STEP = 1 / 120;

interface Platform {
  readonly x0: number;
  readonly x1: number;
  readonly height: number;
}

export interface Garden {
  readonly title: string;
  readonly goal: string;
  readonly targets: readonly number[];
  readonly fence: { readonly x: number; readonly height: number } | null;
  readonly balcony: Platform | null;
  readonly throws: number;
}

export const GARDENS: readonly Garden[] = Object.freeze<Garden[]>([
  { title: "Garden splash", goal: "Splash both buckets, at 5 m and 8 m, with 5 water balloons.", targets: [5, 8], fence: null, balcony: null, throws: 5 },
  { title: "Over the fence", goal: "A 3 m fence stands 3 m away. Lob high to splash the targets behind it.", targets: [6, 7.5], fence: { x: 3, height: 3 }, balcony: null, throws: 5 },
  { title: "Balcony bucket", goal: "Splash the bucket on the 3 m-high balcony, then the one in the garden, over a 2.5 m fence.", targets: [7.2, 10], fence: { x: 4, height: 2.5 }, balcony: { x0: 6.4, x1: 8, height: 3 }, throws: 6 },
  { title: "Close and far", goal: "Three buckets: 3 m, 6 m and 11 m away.", targets: [3, 6, 11], fence: null, balcony: null, throws: 6 },
  { title: "Tall hedge", goal: "A 4 m hedge just 2.5 m away. Throw steep!", targets: [5, 7], fence: { x: 2.5, height: 4 }, balcony: null, throws: 5 },
  { title: "Low wall", goal: "A low 1.5 m wall at 5 m, and buckets on both sides of it.", targets: [4, 9], fence: { x: 5, height: 1.5 }, balcony: null, throws: 5 },
  { title: "Up high", goal: "Splash a bucket on a 2 m balcony, then one far away in the garden.", targets: [6, 12], fence: null, balcony: { x0: 5, x1: 7, height: 2 }, throws: 5 },
  { title: "Four buckets", goal: "Four buckets in a row, with only 6 balloons.", targets: [4, 6, 8, 10], fence: null, balcony: null, throws: 6 },
  { title: "Behind the shed", goal: "A 3.5 m shed at 4 m hides two buckets.", targets: [7, 9.5], fence: { x: 4, height: 3.5 }, balcony: null, throws: 5 },
  { title: "Grand splash", goal: "A fence, a balcony and a far bucket: the grand water fight!", targets: [6.5, 11.5], fence: { x: 3, height: 3 }, balcony: { x0: 5.7, x1: 7.3, height: 3.5 }, throws: 6 },
]);

export const gardenOf = (level: number): Garden => GARDENS[Math.min(GARDENS.length - 1, Math.max(0, level))] as Garden;

/** Height of the ground (or balcony floor) under x. */
export function surfaceAt(garden: Garden, x: number): number {
  return garden.balcony && x >= garden.balcony.x0 && x <= garden.balcony.x1 ? garden.balcony.height : 0;
}

export type Landing = { readonly kind: "fence" | "ground" | "away"; readonly x: number; readonly y: number };

/** Steps the throw until the balloon hits the fence, lands, or leaves the garden. */
export function stepBalloon(garden: Garden, balloon: ProjectileState, dt: number): { balloon: ProjectileState; landing: Landing | null } {
  const next = advanceProjectile(balloon, dt);
  const fence = garden.fence;
  if (fence && balloon.x < fence.x && next.x >= fence.x) {
    const yAtFence = balloon.y + ((next.y - balloon.y) * (fence.x - balloon.x)) / (next.x - balloon.x);
    if (yAtFence <= fence.height) return { balloon: next, landing: { kind: "fence", x: fence.x, y: yAtFence } };
  }
  if (garden.balcony && next.vy < 0 && balloon.x < garden.balcony.x0 && next.x >= garden.balcony.x0 && next.y < garden.balcony.height) {
    return { balloon: next, landing: { kind: "fence", x: garden.balcony.x0, y: next.y } };
  }
  if (next.y <= surfaceAt(garden, next.x)) return { balloon: next, landing: { kind: "ground", x: next.x, y: surfaceAt(garden, next.x) } };
  if (next.x > 14 || next.x < -1) return { balloon: next, landing: { kind: "away", x: next.x, y: next.y } };
  return { balloon: next, landing: null };
}

export function simulateThrow(level: number, speed: number, angle: number): Landing {
  const garden = gardenOf(level);
  let balloon = launchProjectile(0, THROW_HEIGHT, speed, angle);
  for (let i = 0; i < 10_000; i += 1) {
    const result = stepBalloon(garden, balloon, STEP);
    if (result.landing) return result.landing;
    balloon = result.balloon;
  }
  return { kind: "away", x: balloon.x, y: balloon.y };
}

// ---------- the stage: 62 px per metre ----------

export const PX_PER_M = 62;
export const GROUND_Y = 450;
export const stageX = (metres: number) => 70 + metres * PX_PER_M;
export const stageY = (metres: number) => GROUND_Y - metres * PX_PER_M;

export const KNOBS: Knobs<"angle" | "speed"> = {
  angle: { minimum: 5, maximum: 85, step: 1, drag: { y: 0.25 }, keys: [["flatter", "steeper", 1]] },
  speed: { minimum: 2, maximum: 14, step: 0.1, drag: { x: 0.025 }, keys: [["softer", "harder", 0.1]] },
};

export interface WaterState {
  readonly tune: Tuning<"angle" | "speed">;
  readonly balloon: ProjectileState | null;
  readonly trail: readonly { readonly x: number; readonly y: number }[];
  readonly splashed: readonly boolean[];
  readonly thrown: number;
  readonly last: Landing | null;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

export function createFight(level: number): WaterState {
  return { tune: createTuning({ angle: 45, speed: 7 }), balloon: null, trail: [], splashed: gardenOf(level).targets.map(() => false), thrown: 0, last: null, events: [] };
}

export function stepFight(state: WaterState, input: ArcadeInput, dt: number, level: number): WaterState {
  const garden = gardenOf(level);
  if (state.splashed.every(Boolean)) return state;
  // The aim can be changed while a balloon is in the air, ready for the next one.
  const button = input.pressed.has(POINTER_DOWN) && input.pointer && input.pointer.y > 478;
  const tune = stepTuning(KNOBS, state.tune, button ? { ...input, pointer: null } : input, dt);
  if (!state.balloon) {
    if (!input.pressed.has("throw") || state.thrown >= garden.throws) return { ...state, tune };
    const balloon = launchProjectile(0, THROW_HEIGHT, tune.values.speed, tune.values.angle);
    return { ...state, tune, balloon, trail: [{ x: 0, y: THROW_HEIGHT }], thrown: state.thrown + 1, last: null, events: addSound(state.events, "whoosh") };
  }
  const result = stepBalloon(garden, state.balloon, dt);
  const trail = [...state.trail, { x: result.balloon.x, y: result.balloon.y }];
  const landing = result.landing;
  if (!landing) return { ...state, tune, balloon: result.balloon, trail };
  const splashed = state.splashed.map((done, index) => {
    const target = garden.targets[index]!;
    return done || (landing.kind === "ground" && Math.abs(landing.x - target) <= SPLASH && Math.abs(landing.y - surfaceAt(garden, target)) < 0.01);
  });
  const hit = splashed.some((done, index) => done && !state.splashed[index]);
  return { ...state, tune, balloon: null, trail, splashed, last: landing, events: addSound(state.events, hit ? "catch" : "splash") };
}

export function fightVerdict(state: WaterState, level: number): { readonly status: "playing" | "won" | "lost"; readonly message: string } {
  const garden = gardenOf(level);
  if (state.splashed.every(Boolean)) return { status: "won", message: `Splash! Every bucket soaked with ${state.thrown} balloons.` };
  if (!state.balloon && state.thrown >= garden.throws) return { status: "lost", message: "Out of water balloons!" };
  if (state.balloon) return { status: "playing", message: "Wheee…" };
  if (state.last?.kind === "fence") return { status: "playing", message: "Splat! It burst against the wall. Throw higher." };
  if (state.last) return { status: "playing", message: `It landed at ${state.last.x.toFixed(1)} m.` };
  return { status: "playing", message: "Aim, then throw!" };
}

export const waterBalloonFight: ArcadeRules<WaterState> = {
  id: "water-balloon-fight",
  title: "Water Balloon Fight",
  worldId: "everyday",
  host: "pip",
  theme: "day",
  music: "sunny",
  howToPlay: "Drag up or down to tilt your throw and left or right for its speed (keys: Up and Down, Left and Right), then Throw (Space).",
  levels: GARDENS.map((garden, index) => ({ id: `garden-${index + 1}`, title: garden.title, goal: garden.goal })),
  actions: [
    { id: "flatter", label: "Flatter", keys: ["ArrowDown", "s", "S"], hold: true },
    { id: "steeper", label: "Steeper", keys: ["ArrowUp", "w", "W"], hold: true },
    { id: "softer", label: "Softer", keys: ["ArrowLeft", "a", "A"], hold: true },
    { id: "harder", label: "Harder", keys: ["ArrowRight", "d", "D"], hold: true },
    { id: "throw", label: "Throw!", keys: [" ", "Enter"], touchButton: true },
  ],
  timing: { fixedTimeStepSeconds: STEP },
  create: createFight,
  step: stepFight,
  verdict: fightVerdict,
  stars: (state, level) => {
    const extra = state.thrown - gardenOf(level).targets.length;
    return extra <= 0 ? 3 : extra <= 1 ? 2 : 1;
  },
  hud: (state, level) => ({ lives: gardenOf(level).throws - state.thrown, maxLives: gardenOf(level).throws, goal: { done: state.splashed.filter(Boolean).length, total: state.splashed.length, label: "Buckets" } }),
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const garden = gardenOf(level);
    return `Throwing at ${state.tune.values.angle} degrees and ${state.tune.values.speed.toFixed(1)} metres per second. ${state.splashed.filter(Boolean).length} of ${garden.targets.length} buckets splashed, ${garden.throws - state.thrown} balloons left.`;
  },
  science: {
    idea: "Once it leaves your hand, a water balloon moves sideways at a steady speed while gravity pulls it down, so it flies in a curve called a parabola. A steep throw goes high but not far; a flat throw stays low. To clear a tall fence close to you, throw steeply and a bit harder.",
    formula: "x = v cos θ · t,  y = h + v sin θ · t − ½ g t².  On flat ground without air, 45° throws farthest.",
    explain: (state, level) => {
      const garden = gardenOf(level);
      const { angle, speed } = state.tune.values;
      return [
        { label: "Your throw", value: `${speed.toFixed(1)} m/s at ${angle}°` },
        { label: "Buckets", value: garden.targets.map((x, index) => `${x} m ${state.splashed[index] ? "✓" : "○"}`).join(", ") },
        { label: "Last landing", value: state.last ? `${state.last.x.toFixed(1)} m${state.last.kind === "fence" ? " (wall)" : ""}` : "none yet" },
      ];
    },
    assumptions: "No air resistance (a heavy water balloon at a few metres per second is slowed only a little), thrown from 1.2 m high with g = 9.81 m/s², a thin fence, and a splash counting within 0.6 m of a bucket.",
  },
};
