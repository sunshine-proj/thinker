import { assertPositive } from "../core";

/**
 * A single quantum particle (a photon, or the game's "ghost") travelling through a grid of optical pieces
 * (Ghost Hide-and-Seek, ROADMAP task 199). Every path is followed with its complex amplitude, and amplitudes that
 * meet add before they are squared, which is what makes interference.
 *
 * Pieces, with the usual symmetric conventions:
 * - 50/50 beam splitter: transmits with amplitude 1/√2 and reflects with i/√2 (a quarter-turn of phase).
 * - Mirror: reflects everything with amplitude i.
 * - Phase plate: delays by half a wave, amplitude e^{iπ} = −1.
 * - Absorber (a wall or a sleeping cat): stops the particle; the probability of that is |amplitude|².
 * - Eye (a which-path detector): looks whether the particle passes. That measurement collapses the state: either
 *   it was seen there (and goes on from there alone) or it was not (and goes on with that path removed).
 *   `measureGrid` combines the outcomes with their probabilities (the Born rule).
 *
 * Slanted pieces turn the path by 90°: "/" sends right↔up and left↔down, "\" sends right↔down and left↔up.
 * Every square is taken to be a whole number of wavelengths long, so free travel adds no phase; the results are
 * those of an ideal, balanced Mach–Zehnder interferometer. Light that is steady in time is assumed, so amplitudes
 * arriving by paths of different lengths still add (a continuous-wave source).
 */

export interface Complex {
  readonly re: number;
  readonly im: number;
}

const add = (a: Complex, b: Complex): Complex => ({ re: a.re + b.re, im: a.im + b.im });
const mul = (a: Complex, b: Complex): Complex => ({ re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re });
const norm2 = (a: Complex): number => a.re * a.re + a.im * a.im;
const ZERO: Complex = { re: 0, im: 0 };
const SQRT_HALF = Math.SQRT1_2;
export const TRANSMIT: Complex = { re: SQRT_HALF, im: 0 };
export const REFLECT: Complex = { re: 0, im: SQRT_HALF };
export const MIRROR: Complex = { re: 0, im: 1 };
export const HALF_WAVE: Complex = { re: -1, im: 0 };

/** 0 right, 1 up, 2 left, 3 down (on screen). */
export type Direction = 0 | 1 | 2 | 3;
export type Slant = "/" | "\\";

export type GridPiece =
  | { readonly kind: "splitter"; readonly slant: Slant }
  | { readonly kind: "mirror"; readonly slant: Slant }
  | { readonly kind: "phase" }
  | { readonly kind: "absorber"; readonly name?: string }
  | { readonly kind: "eye" };

export interface GridDoor {
  readonly id: string;
  /** The square the particle leaves from, and the direction it leaves in. */
  readonly col: number;
  readonly row: number;
  readonly dir: Direction;
}

export interface GridSetup {
  readonly cols: number;
  readonly rows: number;
  /** The particle enters the left column of this row, moving right. */
  readonly sourceRow: number;
  /** Pieces by "col,row". */
  readonly pieces: Readonly<Record<string, GridPiece | null | undefined>>;
  readonly doors: readonly GridDoor[];
}

export const cellKey = (col: number, row: number): string => `${col},${row}`;

const TURN: Readonly<Record<Slant, readonly Direction[]>> = Object.freeze({ "/": [1, 0, 3, 2], "\\": [3, 2, 1, 0] });
export const turnBy = (slant: Slant, dir: Direction): Direction => TURN[slant][dir] as Direction;
const STEP: readonly (readonly [number, number])[] = [[1, 0], [0, -1], [-1, 0], [0, 1]];

export interface GridPass {
  /** Probability of leaving by each door. */
  readonly doors: Readonly<Record<string, number>>;
  /** Probability of being stopped in each absorber square. */
  readonly absorbed: Readonly<Record<string, number>>;
  /** Probability of each eye mode ("col,row,dir"): the particle passing an eye going that way. */
  readonly eyes: Readonly<Record<string, number>>;
  /** Leaving the grid where there is no door. */
  readonly walls: number;
  /** How much of the particle passes through each square (summed over directions), for drawing. */
  readonly cells: Readonly<Record<string, number>>;
}

interface Start {
  readonly col: number;
  readonly row: number;
  readonly dir: Direction;
}

/**
 * Follows every path from `start` (default: the source) and adds the amplitudes. Eyes either absorb (the
 * "seen" outcome is recorded, the path stops) or let the particle through unchanged.
 */
export function propagateGrid(setup: GridSetup, eyes: "stop" | "pass" = "stop", start: Start = { col: 0, row: setup.sourceRow, dir: 0 }): GridPass {
  assertPositive(setup.cols, "cols");
  assertPositive(setup.rows, "rows");
  const arrivals = new Map<string, Complex>();
  const doorAmps = new Map<string, Complex>();
  const absorberAmps = new Map<string, Complex>();
  const eyeAmps = new Map<string, Complex>();
  const wallAmps = new Map<string, Complex>();
  const accumulate = (map: Map<string, Complex>, key: string, amp: Complex) => map.set(key, add(map.get(key) ?? ZERO, amp));
  let frontier = new Map<string, Complex>([[`${start.col},${start.row},${start.dir}`, { re: 1, im: 0 }]]);
  for (let round = 0; round < 1000 && frontier.size > 0; round += 1) {
    const next = new Map<string, Complex>();
    const send = (col: number, row: number, dir: Direction, amp: Complex) => {
      const [dc, dr] = STEP[dir] as readonly [number, number];
      const nc = col + dc;
      const nr = row + dr;
      if (nc < 0 || nr < 0 || nc >= setup.cols || nr >= setup.rows) {
        const door = setup.doors.find((candidate) => candidate.col === col && candidate.row === row && candidate.dir === dir);
        accumulate(door ? doorAmps : wallAmps, door ? door.id : `${col},${row},${dir}`, amp);
        return;
      }
      accumulate(next, `${nc},${nr},${dir}`, amp);
    };
    for (const [key, amp] of frontier) {
      if (norm2(amp) < 1e-18) continue;
      accumulate(arrivals, key, amp);
      const [col, row, d] = key.split(",").map(Number) as [number, number, number];
      const dir = d as Direction;
      const piece = setup.pieces[cellKey(col, row)];
      if (!piece) send(col, row, dir, amp);
      else if (piece.kind === "splitter") {
        send(col, row, dir, mul(amp, TRANSMIT));
        send(col, row, turnBy(piece.slant, dir), mul(amp, REFLECT));
      } else if (piece.kind === "mirror") send(col, row, turnBy(piece.slant, dir), mul(amp, MIRROR));
      else if (piece.kind === "phase") send(col, row, dir, mul(amp, HALF_WAVE));
      else if (piece.kind === "absorber") accumulate(absorberAmps, cellKey(col, row), amp);
      else if (eyes === "stop") accumulate(eyeAmps, key, amp);
      else send(col, row, dir, amp);
    }
    frontier = next;
  }
  const squared = (map: Map<string, Complex>) => Object.fromEntries([...map].map(([key, amp]) => [key, norm2(amp)]));
  const cells: Record<string, number> = {};
  for (const [key, amp] of arrivals) {
    const cell = key.split(",").slice(0, 2).join(",");
    cells[cell] = (cells[cell] ?? 0) + norm2(amp);
  }
  const doors = squared(doorAmps);
  for (const door of setup.doors) doors[door.id] ??= 0;
  return { doors, absorbed: squared(absorberAmps), eyes: squared(eyeAmps), walls: Object.values(squared(wallAmps)).reduce((sum, p) => sum + p, 0), cells };
}

export interface GridMeasurement {
  readonly doors: Readonly<Record<string, number>>;
  readonly absorbed: Readonly<Record<string, number>>;
  readonly walls: number;
  /** Chance that an eye saw the particle. */
  readonly seen: number;
  /** The outcomes: not seen (eye null), or seen by an eye going one way, each with its own door chances. */
  readonly branches: readonly { readonly eye: string | null; readonly probability: number; readonly pass: GridPass }[];
}

/** Final chances of every outcome, with each eye's measurement collapsing the state (Born rule). */
export function measureGrid(setup: GridSetup): GridMeasurement {
  const unseen = propagateGrid(setup, "stop");
  const branches: { eye: string | null; probability: number; pass: GridPass }[] = [{ eye: null, probability: 1, pass: unseen }];
  for (const [mode, probability] of Object.entries(unseen.eyes)) {
    if (probability < 1e-12) continue;
    const [col, row, dir] = mode.split(",").map(Number) as [number, number, number];
    // Seen here: it carries on from this square alone (later eyes simply confirm the path).
    const from = { ...setup, pieces: { ...setup.pieces, [cellKey(col, row)]: null } };
    branches.push({ eye: mode, probability, pass: propagateGrid(from, "pass", { col, row, dir: dir as Direction }) });
  }
  const doors: Record<string, number> = {};
  const absorbed: Record<string, number> = {};
  let walls = 0;
  for (const branch of branches) {
    for (const [id, p] of Object.entries(branch.pass.doors)) doors[id] = (doors[id] ?? 0) + branch.probability * p;
    for (const [id, p] of Object.entries(branch.pass.absorbed)) absorbed[id] = (absorbed[id] ?? 0) + branch.probability * p;
    walls += branch.probability * branch.pass.walls;
  }
  return { doors, absorbed, walls, seen: branches.slice(1).reduce((sum, branch) => sum + branch.probability, 0), branches };
}
