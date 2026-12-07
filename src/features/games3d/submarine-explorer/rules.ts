import type { ArcadeInput, ArcadeRules } from "../../../game-engine/arcade/arcadeTypes";
import { addSound } from "../../../game-engine/play3d/tuneCase";
import type { SoundEffect } from "../../../services/audio/arcadeAudio";
import { SEAWATER_DENSITY, STANDARD_GRAVITY } from "../../../physics/core";
import { calculateGaugePressure } from "../../../physics/fluids";

/**
 * Submarine Explorer (ROADMAP task 309). Hold below the submarine to flood its tanks and sink, above it to blow them
 * and rise, and hover beside each creature. Weight against buoyancy ρVg, with water drag; pressure grows as ρgh.
 */
export const HULL_VOLUME = 12;
export const DRY_MASS = 10_000;
export const BALLAST_MAX = 3000;
const PUMP_RATE = 40;
const DRAG_AREA = 3;
const DRAG_COEFFICIENT = 1;
export const HOLD_SECONDS = 4;
const HOLD_RANGE = 1.5;
const HOLD_SPEED = 0.15;
const BUMP_SPEED = 1;
const TIME_LIMIT = 600;
/** Ballast that makes the submarine exactly as heavy as the water it pushes aside. */
export const NEUTRAL_BALLAST = SEAWATER_DENSITY * HULL_VOLUME - DRY_MASS;

interface Station { readonly depth: number; readonly creature: string }
interface Dive { readonly title: string; readonly goal: string; readonly stations: readonly Station[]; readonly seabed: number; readonly crushDepth: number }
export const DIVES: readonly Dive[] = [
  { title: "Meet the fish", goal: "Flood the tanks to sink, then hover beside the fish at 10 m for 4 seconds.", stations: [{ depth: 10, creature: "🐟" }], seabed: 30, crushDepth: 80 },
  { title: "Octopus and turtle", goal: "Visit the octopus at 25 m, then come back up to the turtle at 12 m.", stations: [{ depth: 25, creature: "🐙" }, { depth: 12, creature: "🐢" }], seabed: 40, crushDepth: 80 },
  { title: "Into the deep", goal: "The anglerfish lives at 45 m. Your hull is crushed below 55 m, where the water presses with 5.5 atmospheres!", stations: [{ depth: 45, creature: "🐡" }], seabed: 70, crushDepth: 55 },
  { title: "Two stops", goal: "Visit the crab at 8 m, then the clownfish at 18 m.", stations: [{ depth: 8, creature: "🦀" }, { depth: 18, creature: "🐠" }], seabed: 30, crushDepth: 80 },
  { title: "Down and up", goal: "Down to the squid at 30 m, then all the way up to the dolphin at 5 m.", stations: [{ depth: 30, creature: "🦑" }, { depth: 5, creature: "🐬" }], seabed: 45, crushDepth: 80 },
  { title: "Shallow reef", goal: "Three stops on a shallow reef: 4 m, 9 m and back up to 6 m. Small changes!", stations: [{ depth: 4, creature: "🐠" }, { depth: 9, creature: "🐚" }, { depth: 6, creature: "🦀" }], seabed: 15, crushDepth: 80 },
  { title: "Near the seabed", goal: "A lobster at 38 m, just above the seabed at 40 m. Don't bump into the bottom!", stations: [{ depth: 38, creature: "🦞" }], seabed: 40, crushDepth: 80 },
  { title: "Deep limit", goal: "The pufferfish is at 48 m and your hull is crushed below 52 m. Stop exactly!", stations: [{ depth: 48, creature: "🐡" }], seabed: 60, crushDepth: 52 },
  { title: "Three stations", goal: "15 m, then 35 m, then back up to 20 m.", stations: [{ depth: 15, creature: "🐟" }, { depth: 35, creature: "🐙" }, { depth: 20, creature: "🐢" }], seabed: 50, crushDepth: 80 },
  { title: "Grand dive", goal: "Four creatures, and the hull is crushed below 46 m. The pressure grows by one atmosphere every 10 m!", stations: [{ depth: 10, creature: "🐟" }, { depth: 40, creature: "🐡" }, { depth: 25, creature: "🐙" }, { depth: 5, creature: "🐬" }], seabed: 50, crushDepth: 46 },
];

export interface SubState { readonly depth: number; readonly velocity: number; readonly ballast: number; readonly station: number; readonly held: number; readonly time: number; readonly outcome: "diving" | "crushed" | "bumped" | "done"; readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[] }

/** One step of the dive: weight of hull and ballast against buoyancy ρVg, with quadratic water drag. */
export function stepSubmarine(state: SubState, flooding: boolean, blowing: boolean, dt: number): Pick<SubState, "depth" | "velocity" | "ballast"> {
  const ballast = Math.min(BALLAST_MAX, Math.max(0, state.ballast + (flooding ? PUMP_RATE * dt : 0) - (blowing ? PUMP_RATE * dt : 0)));
  const weight = (DRY_MASS + ballast) * STANDARD_GRAVITY;
  const buoyancy = SEAWATER_DENSITY * HULL_VOLUME * STANDARD_GRAVITY;
  const drag = 0.5 * SEAWATER_DENSITY * DRAG_COEFFICIENT * DRAG_AREA * state.velocity * Math.abs(state.velocity);
  // Moving the hull also moves water with it: an added mass of about half the displaced water.
  const inertia = DRY_MASS + ballast + 0.5 * SEAWATER_DENSITY * HULL_VOLUME;
  let velocity = state.velocity + ((weight - buoyancy - drag) / inertia) * dt;
  let depth = state.depth + velocity * dt;
  if (depth < 0) {
    depth = 0;
    velocity = Math.max(0, velocity);
  }
  return { depth, velocity, ballast };
}


/** Metres of depth become stage pixels below the surface line. */
export const SEA = Object.freeze({ top: 90, bottom: 500, subX: 340, creatureX: 640 });
export const depthY = (level: number, depth: number) => SEA.top + (depth / diveOf(level).seabed) * (SEA.bottom - SEA.top);
export const diveOf = (level: number): Dive => DIVES[Math.min(DIVES.length - 1, Math.max(0, level))] as Dive;
export const holdText = (state: SubState) => (state.held > 0 ? `Hold still… ${(HOLD_SECONDS - state.held).toFixed(1)} s` : null);

export function createDive(): SubState {
  return { depth: 0, velocity: 0, ballast: NEUTRAL_BALLAST - 100, station: 0, held: 0, time: 0, outcome: "diving", events: [] };
}

/** The pumps run twice as fast as real time, so a dive takes minutes, not tens of minutes. */
export function stepDive(state: SubState, input: ArcadeInput, dt: number, level: number): SubState {
  if (state.outcome !== "diving") return state;
  const dive = diveOf(level);
  const touch = input.pointer?.down ? (input.pointer.y > depthY(level, state.depth) ? "flood" : "blow") : null;
  const next = stepSubmarine(state, input.held.has("flood") || touch === "flood", input.held.has("blow") || touch === "blow", dt);
  const time = state.time + dt;
  if (next.depth > dive.crushDepth) return { ...state, ...next, time, outcome: "crushed", events: addSound(state.events, "pop") };
  if (next.depth >= dive.seabed) {
    const hit = next.velocity > BUMP_SPEED;
    return { ...state, ...next, time, depth: dive.seabed, velocity: 0, outcome: hit ? "bumped" : "diving", events: hit ? addSound(state.events, "bounce") : state.events };
  }
  const target = dive.stations[state.station] as Station;
  const holding = Math.abs(next.depth - target.depth) <= HOLD_RANGE && Math.abs(next.velocity) <= HOLD_SPEED;
  const held = holding ? state.held + dt : 0;
  const reached = held >= HOLD_SECONDS;
  const station = reached ? state.station + 1 : state.station;
  const done = station >= dive.stations.length;
  return { ...next, station, held: reached ? 0 : held, time, outcome: done ? "done" : "diving", events: reached ? addSound(state.events, done ? "win" : "catch") : state.events };
}

function verdict(state: SubState, level: number) {
  const dive = diveOf(level);
  if (state.outcome === "done") return { status: "won" as const, message: `You visited every creature in ${(state.time / 60).toFixed(1)} minutes!` };
  if (state.outcome === "crushed") return { status: "lost" as const, message: `Creak… crunch! Below ${dive.crushDepth} m the water pressure crushed the hull.` };
  if (state.outcome === "bumped") return { status: "lost" as const, message: "Bonk! You hit the seabed too fast." };
  if (state.time > TIME_LIMIT) return { status: "lost" as const, message: "The air is running low: time to go home." };
  const target = dive.stations[state.station] as Station;
  return { status: "playing" as const, message: holdText(state) ?? `Head for the ${target.creature} at ${target.depth} m.` };
}

export const submarineExplorer: ArcadeRules<SubState> = {
  id: "submarine-explorer",
  title: "Submarine Explorer",
  worldId: "fluids",
  host: "bubbles",
  theme: "underwater",
  music: "underwater",
  howToPlay: "Hold below the submarine to flood its tanks and sink, above it to blow them out and rise. Hover beside each creature, nearly still, for 4 seconds. Keys: ↓ or S floods, ↑ or W blows.",
  levels: DIVES.map((dive, index) => ({ id: `dive-${index + 1}`, title: dive.title, goal: dive.goal })),
  actions: [
    { id: "flood", label: "Flood", keys: ["ArrowDown", "s", "S"], hold: true, touchButton: true },
    { id: "blow", label: "Blow", keys: ["ArrowUp", "w", "W"], hold: true, touchButton: true },
  ],
  timing: { fixedTimeStepSeconds: 1 / 30, timeScale: 2 },
  create: createDive,
  step: stepDive,
  verdict,
  stars: (state) => (state.time <= 180 ? 3 : state.time <= 300 ? 2 : 1),
  hud: (state, level) => ({
    goal: { done: state.station, total: diveOf(level).stations.length, label: "Creatures" },
    meter: { label: "Ballast", value: state.ballast / BALLAST_MAX, text: `${state.ballast.toFixed(0)} kg` },
  }),
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const target = diveOf(level).stations[state.station];
    return `The submarine is at ${state.depth.toFixed(1)} metres, moving ${Math.abs(state.velocity).toFixed(2)} metres per second ${state.velocity >= 0 ? "down" : "up"}, with ${state.ballast.toFixed(0)} kilograms of ballast water. ${target ? `Next creature at ${target.depth} metres.` : ""}`;
  },
  science: {
    idea: "Water pushes up on the submarine with the weight of the water it pushes aside. Heavier than that, it sinks; lighter, it rises. Flooding the tanks makes it heavier without changing its size. Pressure grows by about one atmosphere every 10 m.",
    formula: "Buoyancy ρVg against weight mg.  Pressure p = ρ g h.",
    explain: (state) => [
      { label: "Depth", value: `${state.depth.toFixed(1)} m` },
      { label: "Water pressure ρgh", value: `${(calculateGaugePressure(state.depth, SEAWATER_DENSITY) / 101_325).toFixed(2)} atm above the air's` },
      { label: "Sinking speed", value: `${state.velocity.toFixed(2)} m/s` },
      { label: "Ballast", value: `${Math.abs(state.ballast - NEUTRAL_BALLAST).toFixed(0)} kg ${state.ballast > NEUTRAL_BALLAST ? "heavier" : "lighter"} than the water it displaces` },
    ],
    assumptions: "A rigid 12 m³ hull of 10 t with up to 3 t of ballast water pumped at 40 kg/s, sea water of 1025 kg/m³ at every depth, quadratic drag with C_d = 1 on 3 m², an added mass of half the displaced water, vertical motion only, and time running twice as fast as real life.",
  },
};
