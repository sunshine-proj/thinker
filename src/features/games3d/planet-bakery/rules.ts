import { createRandom, emitParticles, stepParticles, type Particle } from "../../../game-engine/arcade/art/motion";
import type { ArcadeInput, ArcadeRules } from "../../../game-engine/arcade/arcadeTypes";
import { holdSteps } from "../../../game-engine/play3d/holdSteps";
import { dragged, stageDrag, type StageGrip } from "../../../game-engine/play3d/stageDrag";
import { calculatePlanetPropertiesFromEarthUnits, type PlanetProperties } from "../../../physics/astronomy";
import type { SoundEffect } from "../../../services/audio/arcadeAudio";

/**
 * Planet Bakery (ROADMAP tasks 301, 302): bake worlds to order. Drag up and down to knead mass in or out, and left
 * and right to make the planet smaller or bigger; everything else follows from those two numbers
 * (src/physics/astronomy/planets.ts). The last three orders come from Planet Designer.
 */

/** Take-off speed of a good standing jump, m/s: about 0.2 m high on Earth. */
export const JUMP_SPEED = 2;
export const BAKES = 6;

export interface Range {
  readonly minimum: number;
  readonly maximum: number;
  readonly start: number;
}

export interface Recipe {
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  readonly jump?: readonly [number, number];
  readonly gravity?: readonly [number, number];
  readonly density?: readonly [number, number];
  readonly escape?: readonly [number, number];
  readonly minRadius?: number;
  /** Mass in Earths; a single number when the order fixes it. */
  readonly mass?: Range | number;
  readonly radius?: Range;
}

const MASS: Range = { minimum: 0.005, maximum: 10, start: 1 };
const RADIUS: Range = { minimum: 0.1, maximum: 3, start: 1 };

export const RECIPES: readonly Recipe[] = Object.freeze([
  { id: "recipe-1", title: "Bouncy planet", goal: "Bake a planet where the astronaut jumps 1–1.5 m high. Drag up or down for mass, left or right for size.", jump: [1, 1.5] },
  { id: "recipe-2", title: "Super-Earth", goal: "At least 1.5 times as wide as Earth, with Earth-like gravity (8.8–10.8 m/s²), and made of rock (3–6 g/cm³).", gravity: [8.8, 10.8], density: [3000, 6000], minRadius: 1.5 },
  { id: "recipe-3", title: "Rocket port", goal: "Rockets should escape at under 5 km/s, but astronauts need at least 3 m/s² of gravity, and it must be rocky (3–6 g/cm³).", gravity: [3, 100], density: [3000, 6000], escape: [0, 5000] },
  { id: "recipe-4", title: "Moon twin", goal: "A world like our Moon: gravity 1.4–1.8 m/s², made of rock (3–4 g/cm³).", gravity: [1.4, 1.8], density: [3000, 4000] },
  { id: "recipe-5", title: "Moon jumper", goal: "A planet where the astronaut jumps 5–8 m high!", jump: [5, 8] },
  { id: "recipe-6", title: "Heavy world", goal: "Gravity 20–26 m/s², more than twice Earth's, and still rocky (3–6 g/cm³).", gravity: [20, 26], density: [3000, 6000] },
  { id: "recipe-7", title: "Iron planet", goal: "A planet made mostly of iron: 7–9 g/cm³, and at least half as wide as Earth.", density: [7000, 9000], minRadius: 0.5 },
  { id: "recipe-8", title: "Easy escape", goal: "Rockets must escape at under 2 km/s, yet walking needs at least 1 m/s² of gravity. Rocky, please.", gravity: [1, 100], density: [3000, 6000], escape: [0, 2000] },
  { id: "recipe-9", title: "Big and gentle", goal: "At least 2.5 times as wide as Earth, but with gentle gravity of 5–8 m/s².", gravity: [5, 8], minRadius: 2.5 },
  { id: "recipe-10", title: "Perfect home", goal: "Earth-like: gravity 9.5–10.1 m/s², 4.8–5.8 g/cm³, at least 1.1 times as wide as Earth, escape under 13 km/s.", gravity: [9.5, 10.1], density: [4800, 5800], minRadius: 1.1, escape: [0, 13_000] },
  { id: "twice-the-dough", title: "Twice the dough", goal: "Two Earths of mass, no more and no less. Choose the size that gives Earth's gravity, 9.82 m/s² (within 0.5).", gravity: [9.32, 10.32], mass: 2, radius: { minimum: 0.8, maximum: 2, start: 1 } },
  { id: "holds-its-air", title: "Holds its air", goal: "Comfortable gravity (8–12 m/s²) and an escape speed of at least 13 km/s, so the air can't leak away.", gravity: [8, 12], escape: [13_000, 1e9], mass: { minimum: 0.3, maximum: 5, start: 1 }, radius: { minimum: 0.5, maximum: 2, start: 1 } },
  { id: "light-giant", title: "Lighter than water", goal: "A gas giant: density 0.6–0.8 g/cm³ and escape speed 33–39 km/s.", density: [600, 800], escape: [33_000, 39_000], mass: { minimum: 5, maximum: 120, start: 50 }, radius: { minimum: 2, maximum: 12, start: 6 } },
]);

export const recipeOf = (level: number): Recipe => RECIPES[Math.min(RECIPES.length - 1, Math.max(0, level))] as Recipe;
export const massRange = (recipe: Recipe): Range => (typeof recipe.mass === "number" ? { minimum: recipe.mass, maximum: recipe.mass, start: recipe.mass } : recipe.mass ?? MASS);
export const radiusRange = (recipe: Recipe): Range => recipe.radius ?? RADIUS;

export const jumpHeight = (planet: PlanetProperties) => JUMP_SPEED ** 2 / (2 * planet.surfaceGravity);

export function judgePlanet(level: number, earthMasses: number, earthRadii: number): { planet: PlanetProperties; problems: string[] } {
  const recipe = recipeOf(level);
  const planet = calculatePlanetPropertiesFromEarthUnits(earthMasses, earthRadii);
  const problems: string[] = [];
  const check = (value: number, range: readonly [number, number] | undefined, low: string, high: string) => {
    if (range && value < range[0]) problems.push(low);
    if (range && value > range[1]) problems.push(high);
  };
  check(jumpHeight(planet), recipe.jump, "the jump is too low: gravity is too strong", "the jump is too high: gravity is too weak");
  if (recipe.minRadius && earthRadii < recipe.minRadius) problems.push("the planet is too small");
  check(planet.surfaceGravity, recipe.gravity, "gravity is too weak", "gravity is too strong");
  check(planet.meanDensity, recipe.density, "it is too fluffy (too little mass for its size)", "it is too dense (too much mass for its size)");
  check(planet.escapeSpeed, recipe.escape, "the escape speed is too low", "rockets need too much speed to escape");
  return { planet, problems };
}

export interface Dough {
  readonly mass: number;
  readonly radius: number;
}

export interface BakeryState extends Dough {
  readonly time: number;
  readonly grip: StageGrip<Dough> | null;
  readonly holdFor: number;
  readonly bakes: number;
  readonly baked: { readonly at: number; readonly dough: Dough; readonly problems: readonly string[] } | null;
  readonly message: string;
  readonly fx: readonly Particle[];
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

const tidyMass = (value: number, range: Range) => Number(Math.min(range.maximum, Math.max(range.minimum, value)).toPrecision(3));
const tidyRadius = (value: number, range: Range) => +Math.min(range.maximum, Math.max(range.minimum, value)).toFixed(2);

export function createBakery(level: number): BakeryState {
  const recipe = recipeOf(level);
  return { time: 0, mass: massRange(recipe).start, radius: radiusRange(recipe).start, grip: null, holdFor: 0, bakes: 0, baked: null, message: recipe.goal, fx: [], events: [] };
}

export const isDone = (state: BakeryState) => state.baked !== null && state.baked.problems.length === 0;

export function stepBakery(state: BakeryState, input: ArcadeInput, dt: number, level: number): BakeryState {
  const recipe = recipeOf(level);
  const masses = massRange(recipe);
  const radii = radiusRange(recipe);
  const time = state.time + dt;
  let { mass, radius, holdFor, bakes, baked, message, events, fx } = state;
  if (isDone(state) || bakes >= BAKES) return { ...state, time, fx: stepParticles(fx, dt, 0, 1.2) };
  const wider = (input.held.has("bigger") ? 1 : 0) - (input.held.has("smaller") ? 1 : 0);
  const heavier = (input.held.has("heavier") ? 1 : 0) - (input.held.has("lighter") ? 1 : 0);
  if (wider !== 0 || heavier !== 0) {
    const steps = holdSteps(holdFor, dt, 4);
    if (steps > 0) {
      radius = tidyRadius(radius + wider * steps * 0.01, radii);
      mass = tidyMass(mass * 1.01 ** (heavier * steps), masses);
    }
    holdFor += dt;
  } else holdFor = 0;
  const drag = stageDrag<Dough>(state.grip, { mass, radius }, input);
  if (drag.axis === "x") radius = tidyRadius(dragged(drag.from.radius, drag.pixels, 0.005), radii);
  if (drag.axis === "y") mass = tidyMass(dragged(drag.from.mass, drag.pixels, 0.007), masses);
  if (input.pressed.has("bake")) {
    bakes += 1;
    const { problems } = judgePlanet(level, mass, radius);
    baked = { at: time, dough: { mass, radius }, problems };
    const won = problems.length === 0;
    message = won ? `Ding! A perfect planet after ${bakes} bake${bakes === 1 ? "" : "s"}.` : `Not quite: ${problems.join("; ")}.`;
    const id = (events[events.length - 1]?.id ?? 0) + 1;
    events = [...events, { id, effect: (won ? "win" : "pop") as SoundEffect }].slice(-8);
    if (won) fx = emitParticles(fx, { x: 400, y: 250, count: 30, speed: 180, life: 1.3, size: 7, colours: ["#ffd23f", "#ff8fb1", "#ffffff"], shape: "star" }, createRandom(bakes * 7919 + level));
  }
  return { time, mass, radius, grip: drag.grip, holdFor, bakes, baked, message, fx: stepParticles(fx, dt, 0, 1.2), events };
}

export function readings(dough: Dough) {
  const planet = calculatePlanetPropertiesFromEarthUnits(dough.mass, dough.radius);
  return [
    `Mass ${dough.mass} × Earth · radius ${dough.radius.toFixed(2)} × Earth`,
    `Gravity ${planet.surfaceGravity.toFixed(2)} m/s²`,
    `Jump ${jumpHeight(planet).toFixed(2)} m`,
    `Density ${(planet.meanDensity / 1000).toFixed(2)} g/cm³`,
    `Escape speed ${(planet.escapeSpeed / 1000).toFixed(2)} km/s`,
  ];
}

export const planetBakery: ArcadeRules<BakeryState> = {
  id: "planet-bakery",
  title: "Planet Bakery",
  worldId: "astronomy",
  host: "nova",
  theme: "space",
  music: "space",
  howToPlay: "Drag up or down to knead mass in or out, left or right to make the planet bigger or smaller, then press Bake! Keys: ↑ ↓ mass, ← → size, Space to bake.",
  levels: RECIPES.map((recipe) => ({ id: recipe.id, title: recipe.title, goal: recipe.goal })),
  actions: [
    { id: "smaller", label: "Smaller", keys: ["ArrowLeft", "a"], hold: true },
    { id: "bigger", label: "Bigger", keys: ["ArrowRight", "d"], hold: true },
    { id: "heavier", label: "More mass", keys: ["ArrowUp", "w"], hold: true },
    { id: "lighter", label: "Less mass", keys: ["ArrowDown", "s"], hold: true },
    { id: "bake", label: "Bake!", keys: [" ", "Enter"], touchButton: true },
  ],
  timing: { fixedTimeStepSeconds: 1 / 60 },
  create: createBakery,
  step: stepBakery,
  verdict: (state) => {
    if (isDone(state)) return { status: "won", message: state.message };
    if (state.bakes >= BAKES) return { status: "lost", message: `Out of dough. ${state.message}` };
    return { status: "playing", message: state.message };
  },
  stars: (state) => (state.bakes <= 1 ? 3 : state.bakes <= 3 ? 2 : 1),
  hud: (state) => ({ lives: BAKES - state.bakes, maxLives: BAKES }),
  sounds: (state) => state.events,
  describe: (state, _input, level) => `${recipeOf(level).goal} ${readings(state).join(". ")}. ${BAKES - state.bakes} bakes left. ${state.message}`,
  science: {
    idea: "A planet's mass and size decide how hard it pulls at the surface, what it must be made of and how hard it is to leave. More mass pulls harder, but a bigger planet puts you farther from its middle, so the pull is weaker.",
    formula: "Gravity g = GM / R².  Density ρ = M / (4/3 π R³).  Escape speed v = √(2GM / R).  Jump height = take-off speed² / 2g.",
    explain: (state) => {
      const [dough, gravity, jump, density, escape] = readings(state);
      return [
        { label: "Your planet", value: dough! },
        { label: "At the surface", value: `${gravity}; ${jump!.toLowerCase()}` },
        { label: "Made of", value: `${density} (rock is 3–6, iron about 8, water 1)` },
        { label: "To leave it", value: escape! },
      ];
    },
    assumptions: "A round, non-spinning planet of uniform make-up with no atmosphere, an astronaut taking off at 2 m/s (about 20 cm high on Earth) whatever the gravity, and Earth's mass and mean radius as the units. The astronaut is drawn far bigger than they would be, and jumps above 5 m are drawn at 5 m.",
  },
};
