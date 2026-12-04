import { createRandom, emitParticles, stepParticles, type Particle } from "../../../game-engine/arcade/art/motion";
import { POINTER_DOWN, type ArcadeInput, type ArcadeRules } from "../../../game-engine/arcade/arcadeTypes";
import type { SoundEffect } from "../../../services/audio/arcadeAudio";
import { cellKey, measureGrid, type GridDoor, type GridMeasurement, type GridPiece, type GridSetup } from "../../../physics/quantum";
import { DIALS, DIAL_TRIES, createDial, explainDial, stepDial, type DialCase, type DialState } from "./dials";

/**
 * Ghost Hide-and-Seek (ROADMAP task 199). A friendly quantum ghost travels through the rooms of a haunted house. At
 * a beam splitter it goes BOTH ways at once (a superposition); where the two ways meet again they add up or cancel,
 * so with the right pieces it always comes out at the door you want. Peek with an eye and it has to pick one way,
 * and the cancelling stops. The chances are exact Mach–Zehnder amplitudes (src/physics/quantum/opticalGrid.ts); the
 * door the ghost really uses is then drawn at random from those chances. The last three levels, from Quantum Puzzle,
 * turn one dial to give the ghost an asked-for chance (`dials.ts`).
 */

export const COLS = 9;
export const ROWS = 5;
export const CELL = 68;
export const ORIGIN = Object.freeze({ x: 100, y: 110 });

export type Goal =
  | { readonly kind: "share"; readonly shares: Readonly<Record<string, number>> }
  | { readonly kind: "always"; readonly door: string }
  | { readonly kind: "possible"; readonly door: string; readonly atLeast: number }
  | { readonly kind: "cat"; readonly door: string };

export type PieceKind = "splitter" | "mirror" | "phase" | "eye";

export interface GhostLevel {
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  readonly sourceRow: number;
  readonly fixed: Readonly<Record<string, GridPiece>>;
  readonly slots: readonly string[];
  readonly inventory: Readonly<Partial<Record<PieceKind, number>>>;
  readonly doors: readonly GridDoor[];
  readonly gold: readonly string[];
  readonly target: Goal;
  /** The door the guess is about. */
  readonly guessDoor: string;
}

const S = (slant: "/" | "\\"): GridPiece => ({ kind: "splitter", slant });
const M = (slant: "/" | "\\"): GridPiece => ({ kind: "mirror", slant });
const MZ_ARMS = { "2,1": S("\\"), "6,1": M("\\"), "2,3": M("\\") };
const MZ_DOORS: readonly GridDoor[] = [{ id: "A", col: 8, row: 3, dir: 0 }, { id: "B", col: 6, row: 4, dir: 3 }];

export const GHOST_LEVELS: readonly GhostLevel[] = Object.freeze<GhostLevel[]>([
  { id: "two-doors", title: "Two doors at once", goal: "Put the beam splitter in the ghost's way so it can come out of BOTH doors, half the time each.", sourceRow: 2, fixed: {}, slots: ["3,2", "6,2"], inventory: { splitter: 1 }, doors: [{ id: "A", col: 8, row: 2, dir: 0 }, { id: "B", col: 3, row: 0, dir: 1 }], gold: [], target: { kind: "share", shares: { A: 0.5, B: 0.5 } }, guessDoor: "A" },
  { id: "mirror-maze", title: "Mirror maze", goal: "Use two mirrors to lead the ghost to the gold door.", sourceRow: 0, fixed: {}, slots: ["2,0", "5,0", "2,2", "7,2", "5,4"], inventory: { mirror: 2 }, doors: [{ id: "G", col: 0, row: 4, dir: 2 }, { id: "X", col: 8, row: 0, dir: 0 }], gold: ["G"], target: { kind: "always", door: "G" }, guessDoor: "G" },
  { id: "always-gold", title: "Always the gold door", goal: "The ghost takes both paths. Put the second beam splitter where the paths meet, so it ALWAYS comes out of the gold door.", sourceRow: 1, fixed: MZ_ARMS, slots: ["4,3", "6,3", "7,1"], inventory: { splitter: 1 }, doors: MZ_DOORS, gold: ["A"], target: { kind: "always", door: "A" }, guessDoor: "A" },
  { id: "switch-doors", title: "Switch doors", goal: "Now the gold door is B. A half-wave plate on one path makes the paths cancel at the other door.", sourceRow: 1, fixed: { ...MZ_ARMS, "6,3": S("\\") }, slots: ["4,1", "4,3", "7,3"], inventory: { phase: 1 }, doors: MZ_DOORS, gold: ["B"], target: { kind: "always", door: "B" }, guessDoor: "B" },
  { id: "peek", title: "Peek!", goal: "The ghost always uses door A. Put the eye where it can see WHICH path the ghost takes, and door B opens up.", sourceRow: 1, fixed: { ...MZ_ARMS, "6,3": S("\\") }, slots: ["4,1", "7,3"], inventory: { eye: 1 }, doors: MZ_DOORS, gold: ["B"], target: { kind: "possible", door: "B", atLeast: 0.4 }, guessDoor: "B" },
  { id: "sleeping-cat", title: "The sleeping cat", goal: "A cat sleeps on one path. Build it so the ghost can reach the purple door B only when the cat is there, and never when it isn't.", sourceRow: 1, fixed: { ...MZ_ARMS, "2,2": { kind: "absorber", name: "cat" } }, slots: ["4,1", "6,2", "6,3"], inventory: { splitter: 1 }, doors: MZ_DOORS, gold: ["B"], target: { kind: "cat", door: "B" }, guessDoor: "B" },
  { id: "share-ghost", title: "Share the ghost", goal: "Three doors: half the ghost for A, a quarter each for B and C.", sourceRow: 1, fixed: {}, slots: ["2,1", "3,3", "5,1", "7,1"], inventory: { splitter: 2 }, doors: [{ id: "A", col: 2, row: 0, dir: 1 }, { id: "B", col: 5, row: 0, dir: 1 }, { id: "C", col: 8, row: 1, dir: 0 }], gold: [], target: { kind: "share", shares: { A: 0.5, B: 0.25, C: 0.25 } }, guessDoor: "A" },
  { id: "grand-haunting", title: "Grand haunting", goal: "Build the whole interferometer yourself, and make the ghost always choose the gold door.", sourceRow: 2, fixed: { "1,2": S("\\") }, slots: ["6,2", "1,4", "6,4", "3,2", "3,4"], inventory: { splitter: 1, mirror: 2, phase: 1 }, doors: [{ id: "A", col: 8, row: 4, dir: 0 }, { id: "G", col: 6, row: 4, dir: 3 }], gold: ["G"], target: { kind: "always", door: "G" }, guessDoor: "G" },
]);

export const ghostLevelOf = (level: number): GhostLevel => GHOST_LEVELS[Math.min(GHOST_LEVELS.length - 1, Math.max(0, level))] as GhostLevel;

/** The choices a slot cycles through. */
export const PIECE_OPTIONS: readonly (GridPiece | null)[] = Object.freeze([null, S("/"), S("\\"), M("/"), M("\\"), { kind: "phase" }, { kind: "eye" }]);
const kindOf = (piece: GridPiece | null): PieceKind | null => (piece && piece.kind !== "absorber" ? piece.kind : null);
const samePiece = (a: GridPiece | null | undefined, b: GridPiece | null | undefined) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

export function setupOf(level: number, placed: Readonly<Record<string, GridPiece | null>>, withCat = true): GridSetup {
  const entry = ghostLevelOf(level);
  const fixed = withCat ? entry.fixed : Object.fromEntries(Object.entries(entry.fixed).filter(([, piece]) => piece.kind !== "absorber"));
  return { cols: COLS, rows: ROWS, sourceRow: entry.sourceRow, pieces: { ...fixed, ...placed }, doors: entry.doors };
}

const percent = (p: number) => `${Math.round(p * 100)}%`;

/** Exact chances for the level with these pieces placed. */
export const measureGhostLevel = (level: number, placed: Readonly<Record<string, GridPiece | null>>): GridMeasurement => measureGrid(setupOf(level, placed));

/** Whether the pieces meet the level's goal, with a message either way. */
export function judgeGhost(level: number, placed: Readonly<Record<string, GridPiece | null>>): { readonly ok: boolean; readonly message: string; readonly result: GridMeasurement } {
  const entry = ghostLevelOf(level);
  const result = measureGrid(setupOf(level, placed));
  const p = (door: string) => result.doors[door] ?? 0;
  const chances = entry.doors.map((door) => `door ${door.id} ${percent(p(door.id))}`).join(", ");
  const lost = result.walls > 0.005 ? `, into the walls ${percent(result.walls)}` : "";
  const target = entry.target;
  let ok = false;
  if (target.kind === "share") ok = Object.entries(target.shares).every(([door, share]) => Math.abs(p(door) - share) <= 0.05);
  else if (target.kind === "always") ok = p(target.door) >= 0.99;
  else if (target.kind === "possible") ok = p(target.door) >= target.atLeast;
  else ok = p(target.door) >= 0.2 && (measureGrid(setupOf(level, placed, false)).doors[target.door] ?? 0) <= 0.01;
  if (ok) return { ok, result, message: target.kind === "cat" ? `It works! With the cat there, door B is used ${percent(p("B"))} of the time; without the cat, never. Seeing the ghost at B proves the cat is there, and the ghost never touched it!` : `Chances: ${chances}. Just right!` };
  const hint =
    target.kind === "cat"
      ? (measureGrid(setupOf(level, placed, false)).doors.B ?? 0) > 0.01
        ? " Without the cat, B must be impossible: the two paths have to cancel there."
        : " With the cat, B must be possible."
      : target.kind === "always"
        ? " Make the paths meet at a beam splitter so they cancel at the wrong door."
        : "";
  return { ok, result, message: `Chances: ${chances}${lost}.${hint}` };
}

export type Outcome = { readonly kind: "door" | "absorbed" | "wall"; readonly id: string; readonly eye: string | null };

/** The ghost's actual fate, drawn at random from the measured chances (Born rule). */
export function drawOutcome(result: GridMeasurement, u: number): Outcome {
  const options: { outcome: Outcome; p: number }[] = [];
  for (const branch of result.branches) {
    for (const [id, p] of Object.entries(branch.pass.doors)) options.push({ outcome: { kind: "door", id, eye: branch.eye }, p: branch.probability * p });
    for (const [id, p] of Object.entries(branch.pass.absorbed)) options.push({ outcome: { kind: "absorbed", id, eye: branch.eye }, p: branch.probability * p });
    options.push({ outcome: { kind: "wall", id: "wall", eye: branch.eye }, p: branch.probability * branch.pass.walls });
  }
  let sum = 0;
  for (const option of options) {
    sum += option.p;
    if (u < sum) return option.outcome;
  }
  return (options.filter((option) => option.p > 0).at(-1) ?? options[0]!).outcome;
}

export const FLIGHT = 2.2;
const SHOW = 1.4;
export const GHOST_TRIES = 3;

export interface GhostState {
  /** The dial case on the last levels, else null. */
  readonly dial: DialState | null;
  readonly placed: Readonly<Record<string, GridPiece | null>>;
  readonly cursor: number;
  readonly phase: "build" | "flying";
  readonly flightAt: number;
  readonly judged: { readonly ok: boolean; readonly message: string; readonly result: GridMeasurement; readonly outcome: Outcome } | null;
  readonly releases: number;
  readonly wrong: number;
  readonly won: boolean;
  readonly time: number;
  readonly message: string;
  readonly fx: readonly Particle[];
  readonly emissions: number;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

/** The dial case at this level, or null in the haunted house. */
export const dialOf = (level: number): DialCase | null => DIALS[level - GHOST_LEVELS.length] ?? null;

function stepDialLevel(state: GhostState, found: DialCase, input: ArcadeInput, dt: number): GhostState {
  const step = stepDial(found, state.dial!, input, dt);
  let { message, events, fx, emissions } = state;
  if (step.released) {
    const judged = step.dial.judged!;
    message = judged.message;
    events = addEvent(events, judged.ok ? "win" : "pop");
    emissions += 1;
    if (judged.ok) fx = emitParticles(fx, { x: 480, y: 220, count: 30, speed: 170, life: 1.2, size: 7, colours: ["#e9f3ff", "#b9a7ff", "#3ed6a5"], shape: "star" }, createRandom(emissions * 7919));
  }
  return { ...state, dial: step.dial, time: state.time + dt, message, events, emissions, fx: stepParticles(fx, dt, 0, 1.4) };
}

export function createGhost(level: number): GhostState {
  const found = dialOf(level);
  return { dial: found && createDial(found), placed: {}, cursor: 0, phase: "build", flightAt: 0, judged: null, releases: 0, wrong: 0, won: false, time: 0, message: found ? found.goal : ghostLevelOf(level).goal, fx: [], emissions: 0, events: [] };
}

function addEvent(events: GhostState["events"], effect: SoundEffect): GhostState["events"] {
  const id = (events[events.length - 1]?.id ?? 0) + 1;
  return [...events, { id, effect }].slice(-8);
}

/** The next piece a slot shows when tapped, skipping pieces the player has run out of. */
export function nextPiece(level: number, placed: Readonly<Record<string, GridPiece | null>>, slot: string): GridPiece | null {
  const entry = ghostLevelOf(level);
  const current = placed[slot] ?? null;
  const index = PIECE_OPTIONS.findIndex((option) => samePiece(option, current));
  for (let step = 1; step <= PIECE_OPTIONS.length; step += 1) {
    const option = PIECE_OPTIONS[(index + step) % PIECE_OPTIONS.length] ?? null;
    const kind = kindOf(option);
    if (kind === null) return null;
    const used = Object.entries(placed).filter(([key, piece]) => key !== slot && kindOf(piece ?? null) === kind).length;
    if (used < (entry.inventory[kind] ?? 0)) return option;
  }
  return null;
}

export const cellCentre = (key: string) => {
  const [col, row] = key.split(",").map(Number) as [number, number];
  return { x: ORIGIN.x + (col + 0.5) * CELL, y: ORIGIN.y + (row + 0.5) * CELL };
};

/** Where a door is drawn: just outside the square the ghost leaves from. */
export function doorSpot(door: GridDoor) {
  const centre = cellCentre(cellKey(door.col, door.row));
  const out = CELL * 0.5 + 16;
  const [dx, dy] = ([[1, 0], [0, -1], [-1, 0], [0, 1]] as const)[door.dir];
  return { x: centre.x + dx * out, y: centre.y + dy * out };
}

export function stepGhost(state: GhostState, input: ArcadeInput, dt: number, level: number): GhostState {
  const found = dialOf(level);
  if (found) return stepDialLevel(state, found, input, dt);
  const entry = ghostLevelOf(level);
  let { placed, cursor, phase, flightAt, judged, releases, wrong, won, message, events, fx, emissions } = state;
  const time = state.time + dt;
  if (phase === "build" && !won && wrong < GHOST_TRIES) {
    if (input.pressed.has("next")) cursor = (cursor + 1) % entry.slots.length;
    if (input.pressed.has("previous")) cursor = (cursor + entry.slots.length - 1) % entry.slots.length;
    let tapped: string | null = input.pressed.has("cycle") ? (entry.slots[cursor] as string) : null;
    if (input.pressed.has(POINTER_DOWN) && input.pointer) {
      const pointer = input.pointer;
      const index = entry.slots.findIndex((slot) => {
        const centre = cellCentre(slot);
        return Math.abs(pointer.x - centre.x) <= CELL / 2 && Math.abs(pointer.y - centre.y) <= CELL / 2;
      });
      if (index >= 0) {
        cursor = index;
        tapped = entry.slots[index] as string;
      }
    }
    if (tapped) {
      placed = { ...placed, [tapped]: nextPiece(level, placed, tapped) };
      events = addEvent(events, "tap");
    }
    if (input.pressed.has("release")) {
      releases += 1;
      const judgement = judgeGhost(level, placed);
      const outcome = drawOutcome(judgement.result, createRandom(level * 7919 + releases * 104729)());
      judged = { ...judgement, outcome };
      phase = "flying";
      flightAt = time;
      message = "Boo! The ghost floats through every open path at once…";
      events = addEvent(events, "whoosh");
    }
  } else if (phase === "flying" && judged && time - flightAt >= FLIGHT && time - dt - flightAt < FLIGHT) {
    // The ghost shows itself in one place.
    const outcome = judged.outcome;
    const door = entry.doors.find((candidate) => candidate.id === outcome.id);
    const spot = door ? doorSpot(door) : outcome.kind === "absorbed" ? cellCentre(outcome.id) : cellCentre(cellKey(COLS - 1, entry.sourceRow));
    emissions += 1;
    fx = emitParticles(fx, { x: spot.x, y: spot.y, count: 20, speed: 140, life: 1.1, size: 7, colours: ["#e9f3ff", "#b9a7ff", "#3ed6a5"], shape: "star" }, createRandom(emissions * 7919 + level));
    const seen = outcome.eye ? "The eye saw it, so it had to pick one path. " : "";
    const where = outcome.kind === "door" ? `This time it came out of door ${outcome.id}.` : outcome.kind === "absorbed" ? "It woke the cat! (It went the cat's way this time.)" : "It bumped into a wall and faded.";
    message = `${seen}${where} ${judged.message}`;
    events = addEvent(events, judged.ok ? "star" : "pop");
  } else if (phase === "flying" && judged && time - flightAt >= FLIGHT + SHOW) {
    if (judged.ok) won = true;
    else {
      wrong += 1;
      phase = "build";
    }
  }
  return { dial: null, placed, cursor, phase, flightAt, judged, releases, wrong, won, time, message, fx: stepParticles(fx, dt, 0, 1.4), emissions, events };
}

function verdict(state: GhostState, level: number) {
  if (state.dial) {
    if (state.dial.judged?.ok) return { status: "won" as const, message: state.message };
    if (state.dial.tries >= DIAL_TRIES) return { status: "lost" as const, message: `Out of tries. ${state.message}` };
    return { status: "playing" as const, message: state.message };
  }
  if (state.won) return { status: "won" as const, message: state.judged?.message ?? "" };
  if (state.wrong >= GHOST_TRIES) return { status: "lost" as const, message: `Out of tries. ${state.judged?.message ?? ""}` };
  return { status: "playing" as const, message: state.phase === "flying" ? state.message : state.message || ghostLevelOf(level).goal };
}

export const ghostHideAndSeek: ArcadeRules<GhostState> = {
  id: "ghost-hide-and-seek",
  title: "Ghost Hide-and-Seek",
  worldId: "modern-physics",
  host: "pip",
  theme: "night",
  music: "night",
  howToPlay: "Tap a dashed room to cycle through your pieces (or choose a room with ← → and press ↑). Then press Release! (Space) and watch where the ghost goes. On the last levels drag across to turn the dial (← → by 1°, ↑ ↓ by 10°), then release.",
  levels: [...GHOST_LEVELS, ...DIALS].map((entry) => ({ id: entry.id, title: entry.title, goal: entry.goal })),
  actions: [
    { id: "previous", label: "Previous room", keys: ["ArrowLeft", "a"] },
    { id: "next", label: "Next room", keys: ["ArrowRight", "d"] },
    { id: "cycle", label: "Change piece", keys: ["ArrowUp", "w", "Enter"] },
    { id: "less", label: "Turn back 10°", keys: ["ArrowDown", "s"] },
    { id: "release", label: "Release!", keys: [" ", "r", "R"], touchButton: true },
  ],
  guess: {
    applies: (level) => !dialOf(level),
    prompt: "When it's built right, which door will the ghost use the most? Tap that door.",
    start: { x: 480, y: 300 },
    goodWithin: 30,
    answer: (_state, level) => {
      const entry = ghostLevelOf(level);
      return doorSpot(entry.doors.find((door) => door.id === entry.guessDoor) as GridDoor);
    },
  },
  timing: { fixedTimeStepSeconds: 1 / 60 },
  create: createGhost,
  step: stepGhost,
  verdict,
  stars: (state, _level, goodGuess) => (state.dial ? (state.dial.tries <= 1 ? 3 : state.dial.tries <= 2 ? 2 : 1) : (Math.min(3, (state.wrong === 0 ? 2 : 1) + (goodGuess ? 1 : 0)) as 1 | 2 | 3)),
  hud: (state) => (state.dial ? { lives: DIAL_TRIES - state.dial.tries, maxLives: DIAL_TRIES } : { lives: GHOST_TRIES - state.wrong, maxLives: GHOST_TRIES }),
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const found = dialOf(level);
    if (found) return `${found.goal} ${found.name} is ${state.dial!.tune.values.angle} degrees. ${DIAL_TRIES - state.dial!.tries} tries left. ${state.message}`;
    const entry = ghostLevelOf(level);
    const describePiece = (piece: GridPiece | null | undefined) => (!piece ? "empty" : piece.kind === "splitter" || piece.kind === "mirror" ? `${piece.kind} ${piece.slant === "/" ? "rising" : "falling"}` : piece.kind === "absorber" ? "a sleeping cat" : piece.kind === "phase" ? "half-wave plate" : "peeking eye");
    const slots = entry.slots.map((slot, index) => `${index === state.cursor ? "selected " : ""}room ${slot}: ${describePiece(state.placed[slot])}`).join("; ");
    const doors = entry.doors.map((door) => `door ${door.id}${entry.gold.includes(door.id) ? " (gold)" : ""}`).join(", ");
    return `The ghost enters row ${entry.sourceRow + 1} from the left. Doors: ${doors}. ${slots}. ${state.message}`;
  },
  science: {
    idea: "A quantum particle doesn't have to choose: at a beam splitter it goes both ways at once. Each way has an amplitude, like a little arrow. Where the ways meet, the arrows add: pointing the same way they make a sure thing, pointing opposite ways they cancel. Look at which way it went, and it has to pick one, so there is nothing left to cancel.",
    formula: "Beam splitter: through × 1/√2, reflected × i/√2.  Mirror × i.  Half-wave plate × (−1).  Chance at a door = |sum of the amplitudes arriving|².",
    explain: (state, level) => {
      const found = dialOf(level);
      if (found) return explainDial(found, state.dial!);
      const entry = ghostLevelOf(level);
      const result = measureGrid(setupOf(level, state.placed));
      const items = entry.doors.map((door) => ({ label: `Door ${door.id}`, value: `${percent(result.doors[door.id] ?? 0)} chance` }));
      if (result.walls > 0.005) items.push({ label: "Into a wall", value: percent(result.walls) });
      for (const [key, p] of Object.entries(result.absorbed)) items.push({ label: "Caught by the cat", value: `${percent(p)} (room ${key})` });
      if (result.seen > 0) items.push({ label: "Seen by the eye", value: `${percent(result.seen)}: then it has picked a path` });
      items.push({ label: "Releases so far", value: `${state.releases}` });
      return items;
    },
    assumptions: "The ghost behaves exactly like a single photon in ideal optics: perfect 50/50 beam splitters, perfect mirrors, and every room a whole number of wavelengths long, so only the pieces change the phase. The eye is a perfect which-path detector that lets the ghost go on. The door the ghost uses each time is random, drawn from the exact chances; the chances, not one lucky try, decide whether you've built it right. The dial levels use ideal two-way systems with no noise or loss.",
  },
};
