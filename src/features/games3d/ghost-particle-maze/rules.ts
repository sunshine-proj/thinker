import { createRandom, emitParticles, stepParticles, type Particle } from "../../../game-engine/arcade/art/motion";
import type { ArcadeAction, ArcadeInput, ArcadeRules } from "../../../game-engine/arcade/arcadeTypes";
import { createTuning, stepTuning, type Knobs, type Tuning } from "../../../game-engine/play3d/stageTune";
import { ELECTRON_MASS, MUON_MASS } from "../../../physics/core";
import { createSeededRandom } from "../../../physics/nuclear";
import { calculateBarrierTransmissionEv } from "../../../physics/quantum";
import type { SoundEffect } from "../../../services/audio/arcadeAudio";

/**
 * Ghost Particle Maze (ROADMAP task 305): quantum "ghosts" sometimes tunnel through walls. Drag the wall thinner or
 * thicker, then fire a thousand and count who arrives (src/physics/quantum/tunneling.ts).
 */
export const GHOSTS_PER_RUN = 1000;
export const RUNS = 6;
const GHOST_ENERGY_EV = 1;
const WALL_HEIGHT_EV = 3;
interface Maze { readonly title: string; readonly goal: string; readonly particle: "electron" | "muon"; readonly fixedWalls: readonly number[]; readonly arrive: readonly [number, number] }
export const MAZES: readonly Maze[] = [
  { title: "One ghost wall", goal: `Fire ${GHOSTS_PER_RUN} ghost electrons. Make the wall just thin enough that 80–120 of them slip through.`, particle: "electron", fixedWalls: [], arrive: [80, 120] },
  { title: "Two walls", goal: "There is already a 0.2 nm wall in the maze. Set the second wall so that 40–60 ghosts make it through both.", particle: "electron", fixedWalls: [0.2], arrive: [40, 60] },
  { title: "Heavy ghosts", goal: "Now the ghosts are muons, 207 times heavier than electrons. Get 80–120 of them through one wall.", particle: "muon", fixedWalls: [], arrive: [80, 120] },
  { title: "Few get through", goal: "A thicker wall: only 20–30 ghost electrons should slip through.", particle: "electron", fixedWalls: [], arrive: [20, 30] },
  { title: "Thin wall", goal: "Let a crowd through: 400–500 ghost electrons.", particle: "electron", fixedWalls: [], arrive: [400, 500] },
  { title: "Thin first wall", goal: "A thin 0.1 nm wall is already there. Set the second one so 100–140 ghosts get through both.", particle: "electron", fixedWalls: [0.1], arrive: [100, 140] },
  { title: "Rare muons", goal: "Heavy muon ghosts, and only 20–30 of them should get through.", particle: "muon", fixedWalls: [], arrive: [20, 30] },
  { title: "Three walls", goal: "Two 0.15 nm walls are fixed. Set the third so 20–40 electrons get through all three.", particle: "electron", fixedWalls: [0.15, 0.15], arrive: [20, 40] },
  { title: "Muon maze", goal: "A 0.02 nm wall is already in the muons' way. 40–60 must make it through both walls.", particle: "muon", fixedWalls: [0.02], arrive: [40, 60] },
  { title: "Ghost finale", goal: "Muons, two fixed 0.01 nm walls and a third to set: 30–50 must get through.", particle: "muon", fixedWalls: [0.01, 0.01], arrive: [30, 50] },
];

const massOf = (maze: Maze) => (maze.particle === "muon" ? MUON_MASS : ELECTRON_MASS);

/** Chance that one ghost passes every wall: the walls are far apart, so their chances multiply. */
export function passChance(level: number, widthNm: number): number {
  const maze = MAZES[level] as Maze;
  return [...maze.fixedWalls, widthNm].reduce((chance, wall) => chance * calculateBarrierTransmissionEv(GHOST_ENERGY_EV, WALL_HEIGHT_EV, wall, massOf(maze)), 1);
}

/** Fires the ghosts one by one; each passes with the quantum chance. Seeded so a run can be replayed. */
export function fireGhosts(level: number, widthNm: number, seed: number): number {
  const chance = passChance(level, widthNm);
  const random = createSeededRandom(seed);
  let arrived = 0;
  for (let i = 0; i < GHOSTS_PER_RUN; i += 1) if (random() < chance) arrived += 1;
  return arrived;
}

export const mazeOf = (level: number): Maze => MAZES[Math.min(MAZES.length - 1, Math.max(0, level))] as Maze;

/** Actions: ← → fine, ↑ ↓ twenty times bigger; up and right are thicker. */
export function wallKnobs(level: number): Knobs<"width"> {
  const muon = mazeOf(level).particle === "muon";
  const step = muon ? 0.0002 : 0.001;
  return { width: { minimum: muon ? 0.001 : 0.005, maximum: muon ? 0.1 : 1, step, drag: { x: muon ? 0.0004 : 0.002, y: muon ? 0.0001 : 0.0005 }, keys: [["thinner", "thicker", step], ["much-thinner", "much-thicker", step * 20]] } };
}

export interface GhostMazeState {
  readonly tune: Tuning<"width">;
  readonly runs: number;
  readonly arrived: number | null;
  /** When the last run was fired. */
  readonly firedAt: number;
  readonly time: number;
  readonly fx: readonly Particle[];
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

export function createMaze(level: number): GhostMazeState {
  const width = mazeOf(level).particle === "muon" ? 0.05 : 0.5;
  return { tune: createTuning({ width }), runs: 0, arrived: null, firedAt: 0, time: 0, fx: [], events: [] };
}

export const inOrder = (level: number, arrived: number | null) => arrived !== null && arrived >= mazeOf(level).arrive[0] && arrived <= mazeOf(level).arrive[1];

export function stepMaze(state: GhostMazeState, input: ArcadeInput, dt: number, level: number): GhostMazeState {
  const time = state.time + dt;
  let { runs, arrived, firedAt, events, fx } = state;
  if (inOrder(level, arrived) || runs >= RUNS) return { ...state, time, fx: stepParticles(fx, dt, 0, 1.2) };
  const tune = stepTuning(wallKnobs(level), state.tune, input, dt);
  if (input.pressed.has("fire")) {
    runs += 1;
    firedAt = time;
    arrived = fireGhosts(level, tune.values.width, runs);
    const won = inOrder(level, arrived);
    const id = (events[events.length - 1]?.id ?? 0) + 1;
    events = [...events, { id, effect: (won ? "win" : "whoosh") as SoundEffect }].slice(-8);
    if (won) fx = emitParticles(fx, { x: 800, y: 250, count: 30, speed: 180, life: 1.3, size: 7, colours: ["#e9f3ff", "#b9a7ff", "#3ed6a5"], shape: "star" }, createRandom(runs * 7919 + level));
  }
  return { tune, runs, arrived, firedAt, time, fx: stepParticles(fx, dt, 0, 1.2), events };
}

export function mazeMessage(state: GhostMazeState, level: number): string {
  const maze = mazeOf(level);
  if (state.arrived === null) return maze.goal;
  if (inOrder(level, state.arrived)) return `Spooky! ${state.arrived} of ${GHOSTS_PER_RUN} ghosts tunnelled through.`;
  const text = state.arrived < maze.arrive[0] ? `Only ${state.arrived} got through. Make the wall thinner.` : `${state.arrived} got through: too many. Make the wall thicker.`;
  return state.runs >= RUNS ? `Out of ghosts. ${text}` : text;
}

export const wallsText = (level: number, width: number) => [...mazeOf(level).fixedWalls.map((wall) => `${wall} nm (fixed)`), `${width.toFixed(4)} nm (yours)`].join(" + ");
export const chanceText = (chance: number) => (chance >= 0.001 ? `${(chance * 100).toFixed(2)} %` : `${chance.toExponential(2)}`);

export const MAZE_ACTIONS: readonly ArcadeAction[] = Object.freeze([
  { id: "thinner", label: "Thinner", keys: ["ArrowLeft", "a"], hold: true },
  { id: "thicker", label: "Thicker", keys: ["ArrowRight", "d"], hold: true },
  { id: "much-thinner", label: "Much thinner", keys: ["ArrowDown", "s"], hold: true },
  { id: "much-thicker", label: "Much thicker", keys: ["ArrowUp", "w"], hold: true },
  { id: "fire", label: "Fire ghosts!", keys: [" ", "Enter"], touchButton: true },
]);

export const ghostParticleMaze: ArcadeRules<GhostMazeState> = {
  id: "ghost-particle-maze",
  title: "Ghost Particle Maze",
  worldId: "modern-physics",
  host: "pip",
  theme: "night",
  music: "night",
  howToPlay: "Drag across to make your wall thinner or thicker (up or down for fine steps), then fire the ghosts. Keys: ← → fine, ↑ ↓ big steps, Space to fire.",
  levels: MAZES.map((maze, index) => ({ id: `maze-${index + 1}`, title: maze.title, goal: maze.goal })),
  actions: MAZE_ACTIONS,
  timing: { fixedTimeStepSeconds: 1 / 60 },
  create: createMaze,
  step: stepMaze,
  verdict(state, level) {
    const message = mazeMessage(state, level);
    if (inOrder(level, state.arrived)) return { status: "won", message };
    if (state.runs >= RUNS) return { status: "lost", message };
    return { status: "playing", message };
  },
  stars: (state) => (state.runs <= 2 ? 3 : state.runs <= 4 ? 2 : 1),
  hud: (state) => ({ lives: RUNS - state.runs, maxLives: RUNS }),
  sounds: (state) => state.events,
  describe: (state, _input, level) => `${mazeOf(level).goal} Walls: ${wallsText(level, state.tune.values.width)}. ${RUNS - state.runs} runs left. ${mazeMessage(state, level)}`,
  science: {
    idea: "A particle is also a wave, and the wave leaks a little way into a wall. If the wall is thin enough, some reaches the other side, so there is a chance the particle appears there: quantum tunnelling. The chance falls very fast as the wall thickens, and is far smaller for heavier particles. Nobody can say which ghost will pass, only how many out of a thousand will.",
    formula: "T ≈ e^(−2κa), with κ = √(2m(V − E)) / ħ.",
    explain: (state, level) => [
      { label: "Particle", value: mazeOf(level).particle === "muon" ? "muon (207 × an electron's mass)" : "electron" },
      { label: "Walls", value: wallsText(level, state.tune.values.width) },
      { label: "Chance for one ghost", value: chanceText(passChance(level, state.tune.values.width)) },
      { label: "Last run", value: state.arrived === null ? "none yet" : `${state.arrived} of ${GHOSTS_PER_RUN} (wanted ${mazeOf(level).arrive[0]}–${mazeOf(level).arrive[1]})` },
    ],
    assumptions: "Ghosts with 1 eV of energy hit rectangular walls 3 eV high; the exact one-dimensional transmission formula; walls far enough apart that their chances simply multiply (no echoes between them); 1000 ghosts per run drawn at random with a replayable seed. Walls are drawn billions of times thicker than they are.",
  },
};
