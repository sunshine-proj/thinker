import { drawBackdrop, drawLabel, drawParticles, drawWrappedLabel } from "../../game-engine/arcade/art/backdrop";
import { createRandom, emitParticles, stepParticles, type Particle } from "../../game-engine/arcade/art/motion";
import { drawArt } from "../../game-engine/arcade/art/shapes";
import { POINTER_DOWN, STAGE_HEIGHT, STAGE_WIDTH, type ArcadeFrame, type ArcadeGameDefinition, type ArcadeInput } from "../../game-engine/arcade/arcadeTypes";
import { characterPicture } from "../../game-engine/arcade/cast";
import type { SoundEffect } from "../../services/audio/arcadeAudio";
import { cellKey, measureGrid, type GridDoor, type GridMeasurement, type GridPiece, type GridSetup } from "../../physics/quantum";

/**
 * Ghost Hide-and-Seek (ROADMAP task 199). A friendly quantum ghost travels through the rooms of a haunted house. At
 * a beam splitter it goes BOTH ways at once (a superposition); where the two ways meet again they add up or cancel,
 * so with the right pieces it always comes out at the door you want. Peek with an eye and it has to pick one way,
 * and the cancelling stops. The chances are exact Mach–Zehnder amplitudes (src/physics/quantum/opticalGrid.ts); the
 * door the ghost really uses is then drawn at random from those chances.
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

export function createGhost(level: number): GhostState {
  return { placed: {}, cursor: 0, phase: "build", flightAt: 0, judged: null, releases: 0, wrong: 0, won: false, time: 0, message: ghostLevelOf(level).goal, fx: [], emissions: 0, events: [] };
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
  return { placed, cursor, phase, flightAt, judged, releases, wrong, won, time, message, fx: stepParticles(fx, dt, 0, 1.4), emissions, events };
}

function verdict(state: GhostState, level: number) {
  if (state.won) return { status: "won" as const, message: state.judged?.message ?? "" };
  if (state.wrong >= GHOST_TRIES) return { status: "lost" as const, message: `Out of tries. ${state.judged?.message ?? ""}` };
  return { status: "playing" as const, message: state.phase === "flying" ? state.message : state.message || ghostLevelOf(level).goal };
}

// ---------- drawing ----------

function drawPiece(context: CanvasRenderingContext2D, piece: GridPiece, x: number, y: number, frame: ArcadeFrame): void {
  const h = CELL * 0.38;
  if (piece.kind === "splitter" || piece.kind === "mirror") {
    const up = piece.slant === "/" ? -1 : 1;
    context.strokeStyle = piece.kind === "splitter" ? "rgb(127 208 255 / 85%)" : "#e9f3ff";
    context.lineWidth = piece.kind === "splitter" ? 7 : 6;
    context.beginPath();
    context.moveTo(x - h, y - up * h);
    context.lineTo(x + h, y + up * h);
    context.stroke();
    if (piece.kind === "mirror") {
      context.strokeStyle = "#8fa3c8";
      context.lineWidth = 2;
      context.beginPath();
      // The silvered back, offset at right angles to the mirror.
      context.moveTo(x - h + 3, y - up * h - 3 * up);
      context.lineTo(x + h + 3, y + up * h - 3 * up);
      context.stroke();
    }
  } else if (piece.kind === "phase") {
    context.fillStyle = "#b9a7ff";
    context.fillRect(x - 9, y - h, 18, 2 * h);
    context.fillStyle = "#1d2440";
    context.font = "800 13px 'DM Sans', 'Segoe UI', sans-serif";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText("½", x, y);
  } else if (piece.kind === "eye") {
    context.fillStyle = "#ffffff";
    context.beginPath();
    context.ellipse(x, y, 20, 11, 0, 0, 2 * Math.PI);
    context.fill();
    context.fillStyle = "#3f7fd1";
    context.beginPath();
    context.arc(x, y, 7, 0, 2 * Math.PI);
    context.fill();
    context.fillStyle = "#1d2440";
    context.beginPath();
    context.arc(x, y, 3, 0, 2 * Math.PI);
    context.fill();
  } else {
    // The sleeping cat.
    context.fillStyle = "#ffb347";
    context.beginPath();
    context.ellipse(x, y + 6, 22, 14, 0, 0, 2 * Math.PI);
    context.fill();
    context.beginPath();
    context.moveTo(x - 14, y - 2);
    context.lineTo(x - 10, y - 16);
    context.lineTo(x - 4, y - 4);
    context.moveTo(x + 14, y - 2);
    context.lineTo(x + 10, y - 16);
    context.lineTo(x + 4, y - 4);
    context.fill();
    context.fillStyle = "#e9f3ff";
    context.font = "800 12px 'DM Sans', 'Segoe UI', sans-serif";
    context.textAlign = "center";
    context.fillText("z", x + 20, y - 14 - (frame.reducedMotion ? 0 : 3 * Math.sin(frame.time * 2)));
  }
}

function drawGhostFigure(context: CanvasRenderingContext2D, x: number, y: number, size: number, alpha: number): void {
  context.globalAlpha = alpha;
  context.fillStyle = "#f4f1ff";
  context.beginPath();
  context.arc(x, y - size * 0.2, size * 0.5, Math.PI, 0);
  context.lineTo(x + size * 0.5, y + size * 0.45);
  for (let i = 0; i < 4; i += 1) context.lineTo(x + size * (0.5 - (i + 0.5) * 0.25), y + size * (i % 2 === 0 ? 0.3 : 0.45));
  context.lineTo(x - size * 0.5, y + size * 0.45);
  context.closePath();
  context.fill();
  context.fillStyle = "#1d2440";
  context.beginPath();
  context.arc(x - size * 0.17, y - size * 0.2, size * 0.07, 0, 2 * Math.PI);
  context.arc(x + size * 0.17, y - size * 0.2, size * 0.07, 0, 2 * Math.PI);
  context.fill();
  context.globalAlpha = 1;
}

function drawGhostGame(context: CanvasRenderingContext2D, state: GhostState, _input: ArcadeInput, frame: ArcadeFrame, level: number): void {
  const entry = ghostLevelOf(level);
  drawBackdrop(context, "night", { width: STAGE_WIDTH, height: STAGE_HEIGHT, horizon: STAGE_HEIGHT, time: frame.time, reducedMotion: frame.reducedMotion, hideSun: true });
  // Rooms.
  for (let col = 0; col < COLS; col += 1) {
    for (let row = 0; row < ROWS; row += 1) {
      context.fillStyle = (col + row) % 2 === 0 ? "#2a2458" : "#251f4e";
      context.fillRect(ORIGIN.x + col * CELL, ORIGIN.y + row * CELL, CELL, CELL);
    }
  }
  context.strokeStyle = "#8a7bd8";
  context.lineWidth = 4;
  context.strokeRect(ORIGIN.x, ORIGIN.y, COLS * CELL, ROWS * CELL);
  // The lantern the ghost comes from.
  const source = cellCentre(cellKey(0, entry.sourceRow));
  context.fillStyle = "#ffd23f";
  context.beginPath();
  context.arc(ORIGIN.x - 34, source.y, 14, 0, 2 * Math.PI);
  context.fill();
  drawGhostFigure(context, ORIGIN.x - 34, source.y, 22, state.phase === "build" ? 1 : 0.3);

  // The ghost's cloud: how much of it passes through each room.
  const flying = state.phase === "flying" && state.judged;
  if (flying && state.judged) {
    const age = state.time - state.flightAt;
    const fade = Math.min(1, age / 0.8) * (age > FLIGHT ? Math.max(0, 1 - (age - FLIGHT) / 0.4) : 1);
    for (const branch of state.judged.result.branches) {
      if (branch.eye !== null) continue;
      for (const [key, amount] of Object.entries(branch.pass.cells)) {
        const centre = cellCentre(key);
        context.fillStyle = `rgb(233 225 255 / ${Math.round(Math.min(1, amount) * 55 * fade)}%)`;
        context.beginPath();
        context.arc(centre.x, centre.y, CELL * 0.42, 0, 2 * Math.PI);
        context.fill();
        if (amount > 0.05 && !frame.reducedMotion) drawGhostFigure(context, centre.x, centre.y + 3 * Math.sin(frame.time * 3 + centre.x), 18, Math.min(1, amount) * 0.7 * fade);
      }
    }
  }

  // Slots and pieces.
  entry.slots.forEach((slot, index) => {
    const centre = cellCentre(slot);
    context.strokeStyle = index === state.cursor && state.phase === "build" ? "#ffd23f" : "rgb(255 242 179 / 60%)";
    context.lineWidth = index === state.cursor && state.phase === "build" ? 3 : 2;
    context.setLineDash([5, 4]);
    context.strokeRect(centre.x - CELL / 2 + 4, centre.y - CELL / 2 + 4, CELL - 8, CELL - 8);
    context.setLineDash([]);
  });
  for (const [key, piece] of Object.entries({ ...entry.fixed, ...state.placed })) {
    if (!piece) continue;
    const centre = cellCentre(key);
    drawPiece(context, piece, centre.x, centre.y, frame);
  }

  // Doors.
  for (const door of entry.doors) {
    const spot = doorSpot(door);
    const gold = entry.gold.includes(door.id);
    context.fillStyle = gold ? "#ffd23f" : "#8fa3c8";
    context.beginPath();
    context.arc(spot.x, spot.y, 16, 0, 2 * Math.PI);
    context.fill();
    context.fillStyle = "#1d2440";
    context.font = "800 15px 'DM Sans', 'Segoe UI', sans-serif";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(gold ? `${door.id}★` : door.id, spot.x, spot.y + 1);
  }

  // Where the ghost really shows up.
  if (flying && state.judged && state.time - state.flightAt >= FLIGHT) {
    const outcome = state.judged.outcome;
    const door = entry.doors.find((candidate) => candidate.id === outcome.id);
    const spot = door ? doorSpot(door) : outcome.kind === "absorbed" ? cellCentre(outcome.id) : null;
    if (spot) drawGhostFigure(context, spot.x, spot.y - 26, 34, 1);
    if (outcome.eye) {
      const eye = cellCentre(outcome.eye.split(",").slice(0, 2).join(","));
      context.strokeStyle = "#ffd23f";
      context.lineWidth = 4;
      context.beginPath();
      context.arc(eye.x, eye.y, 28, 0, 2 * Math.PI);
      context.stroke();
    }
  }
  drawParticles(context, state.fx);

  // The pieces in hand and, after a release, the exact chances.
  const panel = { x: 748, y: 118 };
  drawLabel(context, "Your pieces", panel.x, panel.y, "night", "left");
  const names: Readonly<Record<PieceKind, string>> = { splitter: "Splitter", mirror: "Mirror", phase: "Half-wave", eye: "Eye" };
  (Object.entries(entry.inventory) as [PieceKind, number][]).forEach(([kind, count], index) => {
    const used = Object.values(state.placed).filter((piece) => kindOf(piece ?? null) === kind).length;
    drawLabel(context, `${names[kind]} ${count - used} of ${count}`, panel.x, panel.y + 32 + 28 * index, "night", "left");
  });
  if (state.judged && state.phase === "flying") {
    entry.doors.forEach((door, index) => {
      const p = state.judged!.result.doors[door.id] ?? 0;
      const y = panel.y + 160 + 30 * index;
      context.fillStyle = "rgb(233 243 255 / 25%)";
      context.fillRect(panel.x + 40, y - 9, 140, 18);
      context.fillStyle = entry.gold.includes(door.id) ? "#ffd23f" : "#b9a7ff";
      context.fillRect(panel.x + 40, y - 9, 140 * p, 18);
      drawLabel(context, `${door.id} ${percent(p)}`, panel.x, y, "night", "left");
    });
  }
  drawWrappedLabel(context, state.message, 410, STAGE_HEIGHT - 16, "night", 84);
  drawArt(context, characterPicture("pip", state.won ? "happy" : state.phase === "flying" && state.judged && !state.judged.ok && state.time - state.flightAt > FLIGHT ? "oops" : "idle"), 860, 400, 70);
}

export const ghostHideAndSeek: ArcadeGameDefinition<GhostState> = {
  id: "ghost-hide-and-seek",
  title: "Ghost Hide-and-Seek",
  worldId: "modern-physics",
  host: "pip",
  theme: "night",
  music: "night",
  howToPlay: "Tap a dashed room to cycle through your pieces (or choose a room with ← → and press ↑). Then press Release! (Space) and watch where the ghost goes.",
  levels: GHOST_LEVELS.map((entry) => ({ id: entry.id, title: entry.title, goal: entry.goal })),
  actions: [
    { id: "previous", label: "Previous room", keys: ["ArrowLeft", "a"] },
    { id: "next", label: "Next room", keys: ["ArrowRight", "d"] },
    { id: "cycle", label: "Change piece", keys: ["ArrowUp", "w", "Enter"] },
    { id: "release", label: "Release!", keys: [" ", "r", "R"], touchButton: true },
  ],
  guess: {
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
  stars: (state, _level, goodGuess) => Math.min(3, (state.wrong === 0 ? 2 : 1) + (goodGuess ? 1 : 0)) as 1 | 2 | 3,
  hud: (state) => ({ lives: GHOST_TRIES - state.wrong, maxLives: GHOST_TRIES }),
  draw: drawGhostGame,
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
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
      const entry = ghostLevelOf(level);
      const result = measureGrid(setupOf(level, state.placed));
      const items = entry.doors.map((door) => ({ label: `Door ${door.id}`, value: `${percent(result.doors[door.id] ?? 0)} chance` }));
      if (result.walls > 0.005) items.push({ label: "Into a wall", value: percent(result.walls) });
      for (const [key, p] of Object.entries(result.absorbed)) items.push({ label: "Caught by the cat", value: `${percent(p)} (room ${key})` });
      if (result.seen > 0) items.push({ label: "Seen by the eye", value: `${percent(result.seen)}: then it has picked a path` });
      items.push({ label: "Releases so far", value: `${state.releases}` });
      return items;
    },
    assumptions: "The ghost behaves exactly like a single photon in ideal optics: perfect 50/50 beam splitters, perfect mirrors, and every room a whole number of wavelengths long, so only the pieces change the phase. The eye is a perfect which-path detector that lets the ghost go on. The door the ghost uses each time is random, drawn from the exact chances; the chances, not one lucky try, decide whether you've built it right.",
  },
};
