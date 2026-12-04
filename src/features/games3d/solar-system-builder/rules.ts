import { createRandom, emitParticles, stepParticles, type Particle } from "../../../game-engine/arcade/art/motion";
import { POINTER_DOWN, type ArcadeInput, type ArcadeRules } from "../../../game-engine/arcade/arcadeTypes";
import { holdSteps } from "../../../game-engine/play3d/holdSteps";
import { dragged, stageDrag, type StageGrip } from "../../../game-engine/play3d/stageDrag";
import { integrateNBody, measureOrbitalPeriod, type Body } from "../../../physics/astronomy";
import { ASTRONOMICAL_UNIT, GRAVITATIONAL_CONSTANT, JULIAN_YEAR, SUN_GRAVITATIONAL_PARAMETER, Vector2 } from "../../../physics/core";
import type { SoundEffect } from "../../../services/audio/arcadeAudio";

/**
 * Solar System Builder (ROADMAP task 300): set up a star and its planets, press Run, and let Newtonian N-body
 * gravity (src/physics/astronomy/nBody.ts) decide how long each year lasts. Drag a planet farther out or closer in,
 * drag the star heavier or lighter, or drag a comet's launch speed.
 */
export const SUN_MASS = SUN_GRAVITATIONAL_PARAMETER / GRAVITATIONAL_CONSTANT;
export const PLANET_MASS = 5.972e24;
export const COMET_MASS = 1e12;
export const JUPITER_MASS = 1.898e27;
/** The longest a run is followed, in years. */
export const LONGEST_YEARS = 40;
export const RUN_SECONDS = 5;
const FRAMES = 300;

export interface Control {
  readonly kind: "distance" | "speed" | "star";
  /** Which of the level's planets it moves; absent for the star. */
  readonly planet?: number;
  readonly minimum: number;
  readonly maximum: number;
  readonly start: number;
}

export interface PlanetSpec {
  readonly name: string;
  /** Starting distance, AU, when no control sets it. */
  readonly distance: number;
  /** Where round the star it starts, degrees. */
  readonly angle: number;
  readonly comet?: boolean;
  readonly mass?: number;
  /** The year it should have, in years, and the allowed error; absent for planets that are only there. */
  readonly target?: { readonly years: number; readonly within: number };
}

export interface SystemLevel {
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  readonly star: number;
  readonly planets: readonly PlanetSpec[];
  readonly controls: readonly Control[];
  readonly runs: number;
  /** Stage pixels per astronomical unit and where the star is drawn. */
  readonly scale: number;
  readonly centre: { readonly x: number; readonly y: number };
}

const MIDDLE = { x: 480, y: 270 };
const distance = (planet: number, start: number, minimum = 0.3, maximum = 4): Control => ({ kind: "distance", planet, minimum, maximum, start });
const speed: Control = { kind: "speed", planet: 0, minimum: 30, maximum: 42, start: 34 };
const star = (start = 1): Control => ({ kind: "star", minimum: 0.1, maximum: 6, start });

export const SYSTEM_LEVELS: readonly SystemLevel[] = Object.freeze([
  { id: "one-year", title: "Home sweet home", goal: "Drag the planet closer or farther until its year lasts 1 Earth year, then press Run!", star: 1, planets: [{ name: "Planet", distance: 2, angle: 0, target: { years: 1, within: 0.03 } }], controls: [distance(0, 2)], runs: 4, scale: 56, centre: MIDDLE },
  { id: "quick-year", title: "Speedy planet", goal: "Make a planet whose year lasts only 0.35 Earth years (within 0.01).", star: 1, planets: [{ name: "Planet", distance: 1.5, angle: 0, target: { years: 0.35, within: 0.01 } }], controls: [distance(0, 1.5)], runs: 4, scale: 100, centre: MIDDLE },
  { id: "two-year-planet", title: "A two-year planet", goal: "Place the planet so that its year lasts 2 Earth years (within 0.05).", star: 1, planets: [{ name: "Planet", distance: 1, angle: 0, target: { years: 2, within: 0.05 } }], controls: [distance(0, 1)], runs: 4, scale: 70, centre: MIDDLE },
  { id: "heavier-star", title: "A heavier star", goal: "The planet stays 1 AU out. Drag the star's mass until a year lasts half an Earth year (within 0.02).", star: 1, planets: [{ name: "Planet", distance: 1, angle: 0, target: { years: 0.5, within: 0.02 } }], controls: [star()], runs: 4, scale: 160, centre: MIDDLE },
  { id: "lighter-star", title: "A dim little star", goal: "The planet stays 1 AU out. Now make its year last 2 Earth years (within 0.05).", star: 1, planets: [{ name: "Planet", distance: 1, angle: 0, target: { years: 2, within: 0.05 } }], controls: [star()], runs: 4, scale: 160, centre: MIDDLE },
  { id: "returning-comet", title: "A returning comet", goal: "A comet passes 1 AU from the Sun. Drag its speed so it comes back after 8 years (within 0.4).", star: 1, planets: [{ name: "Comet", distance: 1, angle: 0, comet: true, target: { years: 8, within: 0.4 } }], controls: [speed], runs: 5, scale: 72, centre: { x: 690, y: 270 } },
  { id: "short-comet", title: "A frequent visitor", goal: "Send a comet that returns every 3 years (within 0.1).", star: 1, planets: [{ name: "Comet", distance: 1, angle: 0, comet: true, target: { years: 3, within: 0.1 } }], controls: [speed], runs: 5, scale: 120, centre: { x: 640, y: 270 } },
  { id: "two-planets", title: "Two neighbours", goal: "Give the red planet a 2-year year and the green one a 3-year year (within 0.07).", star: 1, planets: [{ name: "Red", distance: 1, angle: 0, target: { years: 2, within: 0.07 } }, { name: "Green", distance: 3, angle: 150, target: { years: 3, within: 0.07 } }], controls: [distance(0, 1), distance(1, 3)], runs: 5, scale: 70, centre: MIDDLE },
  { id: "half-of-jupiter", title: "Dancing with Jupiter", goal: "Jupiter takes 11.86 years. Place a planet that goes round exactly twice while Jupiter goes once (within 0.15 years).", star: 1, planets: [{ name: "Planet", distance: 1.5, angle: 180, target: { years: 5.93, within: 0.15 } }, { name: "Jupiter", distance: 5.2, angle: 0, mass: JUPITER_MASS }], controls: [distance(0, 1.5, 1, 4.5)], runs: 4, scale: 44, centre: MIDDLE },
  { id: "three-worlds", title: "Three worlds", goal: "This star holds 2 Suns. Give its planets years of half a year, 1 year and 4 years (each within 3%).", star: 2, planets: [{ name: "Red", distance: 0.5, angle: 0, target: { years: 0.5, within: 0.015 } }, { name: "Green", distance: 2, angle: 120, target: { years: 1, within: 0.03 } }, { name: "Blue", distance: 2.5, angle: 240, target: { years: 4, within: 0.12 } }], controls: [distance(0, 0.5), distance(1, 2), distance(2, 2.5)], runs: 6, scale: 66, centre: MIDDLE },
]);

export const systemLevelOf = (level: number): SystemLevel => SYSTEM_LEVELS[Math.min(SYSTEM_LEVELS.length - 1, Math.max(0, level))] as SystemLevel;

export function starMass(level: number, values: readonly number[]): number {
  const entry = systemLevelOf(level);
  const index = entry.controls.findIndex((control) => control.kind === "star");
  return index < 0 ? entry.star : values[index]!;
}

const controlled = (entry: SystemLevel, values: readonly number[], planet: number, kind: Control["kind"]) => {
  const index = entry.controls.findIndex((control) => control.kind === kind && control.planet === planet);
  return index < 0 ? null : values[index]!;
};

export const planetDistance = (level: number, values: readonly number[], planet: number): number => controlled(systemLevelOf(level), values, planet, "distance") ?? systemLevelOf(level).planets[planet]!.distance;

/** A comet's launch speed, km/s. */
export const cometSpeed = (level: number, values: readonly number[]): number | null => controlled(systemLevelOf(level), values, 0, "speed");

/** Where a planet starts, AU from the star (x right, y up). */
export function startAu(level: number, values: readonly number[], planet: number) {
  const angle = (systemLevelOf(level).planets[planet]!.angle * Math.PI) / 180;
  const r = planetDistance(level, values, planet);
  return { x: r * Math.cos(angle), y: r * Math.sin(angle) };
}

export const toStageAu = (level: number, au: { readonly x: number; readonly y: number }) => {
  const { centre, scale } = systemLevelOf(level);
  return { x: centre.x + au.x * scale, y: centre.y - au.y * scale };
};

/** The star and its planets at the start: planets on circles at √(GM/r) (comets at their launch speed), total momentum zero. */
export function buildBodies(level: number, values: readonly number[]): Body[] {
  const entry = systemLevelOf(level);
  const mass = starMass(level, values) * SUN_MASS;
  const planets: Body[] = entry.planets.map((planet, index) => {
    const at = startAu(level, values, index);
    const r = planetDistance(level, values, index) * ASTRONOMICAL_UNIT;
    const v = planet.comet ? cometSpeed(level, values)! * 1000 : Math.sqrt((GRAVITATIONAL_CONSTANT * mass) / r);
    const angle = (planet.angle * Math.PI) / 180;
    return { name: planet.name, mass: planet.mass ?? (planet.comet ? COMET_MASS : PLANET_MASS), position: new Vector2(at.x * ASTRONOMICAL_UNIT, at.y * ASTRONOMICAL_UNIT), velocity: new Vector2(-v * Math.sin(angle), v * Math.cos(angle)) };
  });
  const recoil = planets.reduce((sum, planet) => sum.add(planet.velocity.scale(-planet.mass / mass)), Vector2.zero());
  return [{ name: "Star", mass, position: Vector2.zero(), velocity: recoil }, ...planets];
}

export interface RunResult {
  /** Each planet's measured year; null when it didn't come back in time. */
  readonly years: readonly (number | null)[];
  readonly problems: readonly string[];
  /** Positions relative to the star, AU, at equal steps of time: `frames[k][planet]`. */
  readonly frames: readonly (readonly { readonly x: number; readonly y: number }[])[];
  readonly span: number;
}

export function runSystem(level: number, values: readonly number[]): RunResult {
  const entry = systemLevelOf(level);
  const bodies = buildBodies(level, values);
  const years = entry.planets.map((_, index) => {
    const { period } = measureOrbitalPeriod(bodies, index + 1, 0, LONGEST_YEARS * JULIAN_YEAR);
    return period === null ? null : period / JULIAN_YEAR;
  });
  const problems: string[] = [];
  entry.planets.forEach((planet, index) => {
    if (!planet.target) return;
    const measured = years[index]!;
    if (measured === null) problems.push(`the ${planet.name.toLowerCase()} doesn't come back within ${LONGEST_YEARS} years: slower`);
    else if (Math.abs(measured - planet.target.years) > planet.target.within) problems.push(`${planet.name}: a year of ${measured.toFixed(2)}, ${measured > planet.target.years ? "too long" : "too short"}`);
  });
  const span = Math.min(14, Math.max(...years.map((value) => value ?? 14)) * 1.02);
  const frames: { x: number; y: number }[][] = [];
  const snapshot = (now: readonly Body[]) => frames.push(now.slice(1).map((body) => ({ x: (body.position.x - now[0]!.position.x) / ASTRONOMICAL_UNIT, y: (body.position.y - now[0]!.position.y) / ASTRONOMICAL_UNIT })));
  snapshot(bodies);
  integrateNBody(bodies, span * JULIAN_YEAR, {
    onStep: (time, now) => {
      while (frames.length <= FRAMES && time >= (frames.length / FRAMES) * span * JULIAN_YEAR - 1) snapshot(now);
    },
  });
  return { years, problems, frames, span };
}

export interface SystemState {
  readonly time: number;
  readonly values: readonly number[];
  readonly selected: number;
  readonly grip: StageGrip<number> | null;
  readonly holdFor: number;
  readonly runs: number;
  readonly run: { readonly at: number; readonly values: readonly number[]; readonly result: RunResult; readonly done: boolean } | null;
  readonly won: boolean;
  readonly message: string;
  readonly fx: readonly Particle[];
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

export function createSystem(level: number): SystemState {
  const entry = systemLevelOf(level);
  return { time: 0, values: entry.controls.map((control) => control.start), selected: 0, grip: null, holdFor: 0, runs: 0, run: null, won: false, message: entry.goal, fx: [], events: [] };
}

export function tidy(control: Control, value: number): number {
  const held = Math.min(control.maximum, Math.max(control.minimum, value));
  return control.kind === "speed" ? +(Math.round(held / 0.02) * 0.02).toFixed(2) : Number(held.toPrecision(4));
}

/** Where on the stage a control's body is, for picking it with a finger. */
export function controlSpot(level: number, values: readonly number[], index: number) {
  const control = systemLevelOf(level).controls[index]!;
  return control.planet === undefined ? systemLevelOf(level).centre : toStageAu(level, startAu(level, values, control.planet));
}

export function stepSystem(state: SystemState, input: ArcadeInput, dt: number, level: number): SystemState {
  const entry = systemLevelOf(level);
  const time = state.time + dt;
  let { values, selected, grip, holdFor, runs, run, won, message, events, fx } = state;
  const sound = (effect: SoundEffect) => {
    const id = (events[events.length - 1]?.id ?? 0) + 1;
    events = [...events, { id, effect }].slice(-8);
  };
  const running = run !== null && !run.done;
  if (run && !run.done && time - run.at >= RUN_SECONDS) {
    run = { ...run, done: true };
    const { problems, years } = run.result;
    won = problems.length === 0;
    message = won ? `It works! ${entry.planets.map((planet, i) => (planet.target ? `${planet.name}: ${years[i]!.toFixed(2)} years` : null)).filter(Boolean).join(", ")}.` : `Not yet. ${problems.join("; ")}.`;
    sound(won ? "win" : "lose");
    if (won) fx = emitParticles(fx, { x: entry.centre.x, y: entry.centre.y, count: 30, speed: 200, life: 1.4, size: 7, colours: ["#ffd23f", "#ffffff", "#3ed6a5"], shape: "star" }, createRandom(runs * 7919 + level));
  } else if (!running && !won && runs < entry.runs) {
    const count = entry.controls.length;
    if (input.pressed.has("next")) selected = (selected + 1) % count;
    if (input.pressed.has("previous")) selected = (selected + count - 1) % count;
    if (input.pressed.has(POINTER_DOWN) && input.pointer) {
      const near = entry.controls.map((_, index) => ({ index, gap: Math.hypot(input.pointer!.x - controlSpot(level, values, index).x, input.pointer!.y - controlSpot(level, values, index).y) })).sort((a, b) => a.gap - b.gap)[0]!;
      if (near.gap < 44) selected = near.index;
    }
    const control = entry.controls[selected]!;
    const set = (value: number) => {
      const next = tidy(control, value);
      if (next !== values[selected]) values = values.map((old, index) => (index === selected ? next : old));
    };
    const way = (input.held.has("more") ? 1 : 0) - (input.held.has("less") ? 1 : 0);
    if (way !== 0) {
      const steps = holdSteps(holdFor, dt, 4);
      if (steps > 0) set(control.kind === "speed" ? values[selected]! + way * steps * 0.02 : values[selected]! * 1.005 ** (way * steps));
      holdFor += dt;
    } else holdFor = 0;
    const drag = stageDrag<number>(grip, values[selected]!, input);
    grip = drag.grip;
    if (drag.axis !== null) set(control.kind === "speed" ? drag.from + drag.pixels * 0.02 : dragged(drag.from, drag.pixels, 0.004));
    if (input.pressed.has("run")) {
      runs += 1;
      run = { at: time, values, result: runSystem(level, values), done: false };
      message = "Running… gravity does the rest.";
      sound("whoosh");
      grip = null;
    }
  }
  return { time, values, selected, grip, holdFor, runs, run, won, message, events, fx: stepParticles(fx, dt, 0, 1.2) };
}

export function controlText(level: number, values: readonly number[], index: number): string {
  const entry = systemLevelOf(level);
  const control = entry.controls[index]!;
  if (control.kind === "star") return `Star: ${values[index]} Suns`;
  const name = entry.planets[control.planet!]!.name;
  return control.kind === "speed" ? `${name}: ${values[index]!.toFixed(2)} km/s` : `${name}: ${values[index]} AU out`;
}

export const solarSystemBuilder: ArcadeRules<SystemState> = {
  id: "solar-system-builder",
  title: "Solar System Builder",
  worldId: "astronomy",
  host: "nova",
  theme: "space",
  music: "space",
  howToPlay: "Drag a planet (or the star) to change it: right or up for more, left or down for less. Then press Run! Keys: ← → choose, ↑ ↓ change, Space runs.",
  levels: SYSTEM_LEVELS.map((entry) => ({ id: entry.id, title: entry.title, goal: entry.goal })),
  actions: [
    { id: "previous", label: "Previous", keys: ["ArrowLeft", "a"] },
    { id: "next", label: "Next", keys: ["ArrowRight", "d"] },
    { id: "more", label: "More", keys: ["ArrowUp", "w"], hold: true },
    { id: "less", label: "Less", keys: ["ArrowDown", "s"], hold: true },
    { id: "run", label: "Run!", keys: [" ", "Enter"], touchButton: true },
  ],
  timing: { fixedTimeStepSeconds: 1 / 60 },
  create: createSystem,
  step: stepSystem,
  verdict: (state, level) => {
    if (state.won) return { status: "won", message: state.message };
    if (state.runs >= systemLevelOf(level).runs && state.run?.done) return { status: "lost", message: `Out of runs. ${state.message}` };
    return { status: "playing", message: state.message };
  },
  stars: (state) => (state.runs <= 1 ? 3 : state.runs <= 3 ? 2 : 1),
  hud: (state, level) => ({ lives: systemLevelOf(level).runs - state.runs, maxLives: systemLevelOf(level).runs }),
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const entry = systemLevelOf(level);
    return `${entry.goal} ${entry.controls.map((_, index) => `${controlText(level, state.values, index)}${index === state.selected && entry.controls.length > 1 ? " (chosen)" : ""}`).join(", ")}. ${entry.runs - state.runs} runs left. ${state.message}`;
  },
  science: {
    idea: "Gravity from the star holds every planet. Farther out the pull is weaker and the way round is longer, so a year lasts longer. A heavier star pulls harder and its planets race round faster. A comet's long oval takes as long as a circle of the same average size.",
    formula: "Kepler's third law: T² = 4π² a³ / G(M + m); in Suns, AU and years T² = a³ / M.  Pull F = G m₁ m₂ / r².  Vis-viva v² = GM (2/r − 1/a).",
    explain: (state, level) => {
      const entry = systemLevelOf(level);
      const items = entry.controls.map((_, index) => ({ label: "Setting", value: controlText(level, state.values, index) }));
      const run = state.run?.done ? state.run : null;
      if (run) {
        entry.planets.forEach((planet, index) => {
          const years = run.result.years[index]!;
          if (years === null) return;
          const mass = starMass(level, run.values);
          const size = (mass * years ** 2) ** (1 / 3);
          items.push({ label: `${planet.name}'s measured year`, value: `${years.toFixed(3)} years: an orbit of average size ${size.toFixed(2)} AU round ${mass} Sun${mass === 1 ? "" : "s"}` });
        });
      }
      return items;
    },
    assumptions: "Point masses moving in one plane under Newtonian gravity only, integrated step by step: no relativity and no collisions. Planets have the Earth's mass (Jupiter its own) and the comet next to none. Planets start on circles at the circular speed; each year is measured as one full turn about the star. The star and planets are drawn far bigger than to scale, and years of running are shown in a few seconds.",
  },
};
