import { drawBackdrop, drawLabel, drawParticles, drawWrappedLabel } from "../../game-engine/arcade/art/backdrop";
import { createRandom, emitParticles, stepParticles, type Particle } from "../../game-engine/arcade/art/motion";
import { drawArt } from "../../game-engine/arcade/art/shapes";
import { POINTER_DOWN, POINTER_UP, STAGE_HEIGHT, STAGE_WIDTH, type ArcadeGameDefinition, type ArcadeInput } from "../../game-engine/arcade/arcadeTypes";
import { characterPicture } from "../../game-engine/arcade/cast";
import type { SoundEffect } from "../../services/audio/arcadeAudio";
import { STANDARD_GRAVITY } from "../../physics/core";
import { TWIG, calculateBucklingLoad, solveTruss, type TrussJoint, type TrussMember, type TrussSolution } from "../../physics/mechanics";

/**
 * Treehouse Bridges (ROADMAP task 212). Tie sticks between pegs to bridge the gap between two treehouses, then send
 * the squirrels across. The bridge is solved as a pin-jointed truss (src/physics/mechanics/truss.ts): every stick is
 * stretched (tension) or squeezed (compression). Knots pull apart under too much tension, and long sticks buckle
 * under compression, so short sticks in triangles make the strongest bridges. A square with no diagonal simply folds.
 *
 * World: metres, deck at y = 0, y up; pegs every 0.5 m. The pegs on the tree trunks (x = 0 and x = span) are fixed.
 */

export const BAY = 0.5;
export const MAX_STICK = 0.75;
export const SQUIRREL_MASS = 0.5;
export const SQUIRREL_WEIGHT = SQUIRREL_MASS * STANDARD_GRAVITY;

export interface BridgeSite {
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  readonly bays: number;
  /** Peg rows (m above the deck), always including 0. */
  readonly rows: readonly number[];
  /** Squirrels that cross huddled together. */
  readonly squirrels: number;
  readonly sticks: number;
}

export const BRIDGE_SITES: readonly BridgeSite[] = Object.freeze([
  { id: "first-bridge", title: "First bridge", goal: "Tie sticks from peg to peg to make a deck, then add sticks above so it can't sag. Tap Test!", bays: 2, rows: [0, 0.5], squirrels: 1, sticks: 7 },
  { id: "why-triangles", title: "Why triangles?", goal: "A wider gap. Squares fold flat; only triangles keep their shape.", bays: 4, rows: [0, 0.5], squirrels: 1, sticks: 15 },
  { id: "hang-below", title: "Hang it below", goal: "No room above the deck here. Build the triangles underneath.", bays: 4, rows: [-0.5, 0], squirrels: 1, sticks: 15 },
  { id: "long-gap", title: "Long gap", goal: "Three metres across! Make every stick count.", bays: 6, rows: [0, 0.5], squirrels: 1, sticks: 23 },
  { id: "squirrel-family", title: "Squirrel family", goal: "Two squirrels at once. Which sticks are squeezed? Squeezed sticks buckle, so keep those short.", bays: 4, rows: [0, 0.5], squirrels: 2, sticks: 15 },
  { id: "acorn-cart", title: "Acorn cart", goal: "Three squirrels pulling a cart. Make the bridge deeper above and below.", bays: 4, rows: [-0.5, 0, 0.5], squirrels: 3, sticks: 26 },
  { id: "tall-and-deep", title: "Tall and deep", goal: "Heavy crossing over a long gap. A deeper bridge squeezes its sticks less.", bays: 6, rows: [0, 0.5, 1], squirrels: 2, sticks: 40 },
  { id: "grand-canopy", title: "Grand canopy", goal: "The great canopy crossing: three metres, three squirrels.", bays: 6, rows: [-0.5, 0, 0.5], squirrels: 3, sticks: 40 },
]);

export const siteOf = (level: number): BridgeSite => BRIDGE_SITES[Math.min(BRIDGE_SITES.length - 1, Math.max(0, level))] as BridgeSite;

export interface Peg {
  readonly col: number;
  readonly row: number;
  readonly x: number;
  readonly y: number;
  readonly fixed: boolean;
}

export function pegsOf(level: number): Peg[] {
  const site = siteOf(level);
  const pegs: Peg[] = [];
  site.rows.forEach((y, row) => {
    for (let col = 0; col <= site.bays; col += 1) pegs.push({ col, row, x: col * BAY, y, fixed: col === 0 || col === site.bays });
  });
  return pegs;
}

export const pegIndex = (level: number, col: number, y: number) => pegsOf(level).findIndex((p) => p.col === col && Math.abs(p.y - y) < 1e-9);
export const stickKey = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);
export const stickLength = (level: number, a: number, b: number) => {
  const pegs = pegsOf(level);
  return Math.hypot((pegs[a] as Peg).x - (pegs[b] as Peg).x, (pegs[a] as Peg).y - (pegs[b] as Peg).y);
};

export interface LoadCase {
  readonly col: number;
  readonly solution: TrussSolution;
}

export interface BridgeVerdict {
  readonly ok: boolean;
  readonly problem: string | null;
  /** Worst utilisation of each stick over every load position. */
  readonly worst: readonly number[];
  readonly cases: readonly LoadCase[];
  /** Index of the stick that fails first, or −1. */
  readonly weakest: number;
  readonly failsAt: number | null;
}

/** Solves the bridge with the squirrels standing at each deck peg in turn. */
export function testBridge(level: number, sticks: readonly (readonly [number, number])[]): BridgeVerdict {
  const site = siteOf(level);
  const pegs = pegsOf(level);
  const deck = (col: number) => pegIndex(level, col, 0);
  for (let col = 0; col < site.bays; col += 1) {
    if (!sticks.some(([a, b]) => stickKey(a, b) === stickKey(deck(col), deck(col + 1)))) return { ok: false, problem: `There's a hole in the deck between ${col * BAY} m and ${(col + 1) * BAY} m. Squirrels need a stick to walk on!`, worst: sticks.map(() => 0), cases: [], weakest: -1, failsAt: col };
  }
  const joints: TrussJoint[] = pegs.map((p) => ({ x: p.x, y: p.y, fixed: p.fixed }));
  const members: TrussMember[] = sticks.map(([a, b]) => ({ a, b }));
  // Only pegs that a stick touches take part; free pegs with no sticks would make the system singular.
  const used = new Set(sticks.flat());
  const active = joints.map((joint, i) => (used.has(i) ? joint : { ...joint, fixed: true }));
  const worst = sticks.map(() => 0);
  const cases: LoadCase[] = [];
  for (let col = 1; col < site.bays; col += 1) {
    const solution = solveTruss(active, members, [{ joint: deck(col), fx: 0, fy: -site.squirrels * SQUIRREL_WEIGHT }], TWIG);
    cases.push({ col, solution });
    if (!solution.rigid) return { ok: false, problem: "The bridge folds up! Some part is a square or a loose stick with nothing to hold its shape. Add diagonal sticks to make triangles.", worst: sticks.map(() => Infinity), cases, weakest: -1, failsAt: col };
    solution.utilisation.forEach((u, i) => {
      worst[i] = Math.max(worst[i] as number, u);
    });
    const failing = solution.utilisation.findIndex((u) => u >= 1);
    if (failing >= 0) {
      const force = solution.forces[failing] as number;
      const length = stickLength(level, ...(sticks[failing] as [number, number]));
      return {
        ok: false,
        problem: force > 0 ? `Snap! A knot pulled apart at ${force.toFixed(0)} N of tension (knots hold ${TWIG.knotStrength} N).` : `Crack! A ${length.toFixed(2)} m stick buckled under ${(-force).toFixed(1)} N of squeezing; it could take only ${calculateBucklingLoad(TWIG, length).toFixed(1)} N. Shorter sticks or a deeper bridge squeeze less.`,
        worst,
        cases,
        weakest: failing,
        failsAt: col,
      };
    }
  }
  const weakest = worst.indexOf(Math.max(...worst));
  return { ok: true, problem: null, worst, cases, weakest, failsAt: null };
}

/** A Pratt-style design that fills every cell with a diagonal (for the guess and the tests). */
export function referenceDesign(level: number, flip = false): [number, number][] {
  const site = siteOf(level);
  const sticks: [number, number][] = [];
  const rows = [...site.rows].sort((a, b) => a - b);
  const mid = site.bays / 2;
  for (const y of rows) for (let col = 0; col < site.bays; col += 1) sticks.push([pegIndex(level, col, y), pegIndex(level, col + 1, y)]);
  for (let r = 0; r + 1 < rows.length; r += 1) {
    const low = rows[r] as number;
    const high = rows[r + 1] as number;
    for (let col = 1; col < site.bays; col += 1) sticks.push([pegIndex(level, col, low), pegIndex(level, col, high)]);
    for (let col = 0; col < site.bays; col += 1) {
      const outerHigh = col + 0.5 < mid ? col : col + 1;
      const innerLow = col + 0.5 < mid ? col + 1 : col;
      const [a, b] = flip ? [pegIndex(level, outerHigh, low), pegIndex(level, innerLow, high)] : [pegIndex(level, outerHigh, high), pegIndex(level, innerLow, low)];
      sticks.push([a, b]);
    }
  }
  return sticks.filter(([a, b]) => !(pegsOf(level)[a]?.fixed && pegsOf(level)[b]?.fixed && (pegsOf(level)[a] as Peg).col === (pegsOf(level)[b] as Peg).col));
}

/** Is the row furthest from the deck squeezed (true) or stretched (false) with the squirrels in the middle? */
export function farRowSqueezed(level: number): boolean {
  const site = siteOf(level);
  const best = [false, true].map((flip) => ({ sticks: referenceDesign(level, flip), flip })).map((d) => ({ ...d, verdict: testBridge(level, d.sticks) })).sort((a, b) => Math.max(...a.verdict.worst) - Math.max(...b.verdict.worst))[0]!;
  const far = site.rows.reduce((f, y) => (Math.abs(y) > Math.abs(f) ? y : f), 0);
  const middle = best.verdict.cases.find((c) => c.col === Math.floor(site.bays / 2)) ?? best.verdict.cases[0];
  const centre = Math.floor(site.bays / 2);
  const index = best.sticks.findIndex(([a, b]) => {
    const pa = pegsOf(level)[a] as Peg;
    const pb = pegsOf(level)[b] as Peg;
    return Math.abs(pa.y - far) < 1e-9 && Math.abs(pb.y - far) < 1e-9 && Math.min(pa.col, pb.col) === centre - 1;
  });
  return ((middle?.solution.forces[index] as number | undefined) ?? -1) < 0;
}

// ---------- state and input ----------

export const TRIES = 3;
const WALK_SECONDS = 3;

export interface BridgeState {
  readonly sticks: readonly (readonly [number, number])[];
  readonly picked: number | null;
  readonly cursor: number;
  readonly phase: "building" | "testing" | "done";
  readonly timer: number;
  readonly tries: number;
  readonly verdict: BridgeVerdict | null;
  readonly won: boolean;
  readonly message: string | null;
  readonly fx: readonly Particle[];
  readonly emissions: number;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

export function createBridge(level: number): BridgeState {
  return { sticks: [], picked: null, cursor: pegIndex(level, 0, 0), phase: "building", timer: 0, tries: 0, verdict: null, won: false, message: null, fx: [], emissions: 0, events: [] };
}

function addEvent(events: BridgeState["events"], effect: SoundEffect): BridgeState["events"] {
  const id = (events[events.length - 1]?.id ?? 0) + 1;
  return [...events, { id, effect }].slice(-8);
}

// Stage geometry: deck at y = 330 px; the gap is centred.
const DECK_Y = 330;
export const pxPerM = (level: number) => Math.min(200, 600 / (siteOf(level).bays * BAY));
export const pegSpot = (level: number, peg: Peg) => {
  const scale = pxPerM(level);
  const left = 480 - (siteOf(level).bays * BAY * scale) / 2;
  return { x: left + peg.x * scale, y: DECK_Y - peg.y * scale };
};
const pegAt = (level: number, x: number, y: number) => pegsOf(level).findIndex((peg) => Math.hypot(pegSpot(level, peg).x - x, pegSpot(level, peg).y - y) < 26);
const stickAt = (level: number, sticks: BridgeState["sticks"], x: number, y: number) =>
  sticks.findIndex(([a, b]) => {
    const pa = pegSpot(level, pegsOf(level)[a] as Peg);
    const pb = pegSpot(level, pegsOf(level)[b] as Peg);
    return Math.hypot((pa.x + pb.x) / 2 - x, (pa.y + pb.y) / 2 - y) < 18;
  });

function tie(level: number, state: BridgeState, a: number, b: number): Partial<BridgeState> {
  const site = siteOf(level);
  const pegs = pegsOf(level);
  if (a === b) return { picked: null };
  if (state.sticks.some(([p, q]) => stickKey(p, q) === stickKey(a, b))) return { picked: null, message: "There's already a stick there." };
  if ((pegs[a] as Peg).fixed && (pegs[b] as Peg).fixed && (pegs[a] as Peg).col === (pegs[b] as Peg).col) return { picked: null, message: "Those pegs are both on the tree trunk already." };
  const length = stickLength(level, a, b);
  if (length > MAX_STICK + 1e-9) return { picked: null, message: `Too far apart: sticks are at most ${MAX_STICK} m long.` };
  if (state.sticks.length >= site.sticks) return { picked: null, message: `No sticks left (you have ${site.sticks}). Tap a stick to take it back.` };
  return { picked: null, sticks: [...state.sticks, [a, b] as const], message: null, verdict: null };
}

export function stepBridge(state: BridgeState, input: ArcadeInput, dt: number, level: number): BridgeState {
  let next: BridgeState = { ...state, fx: stepParticles(state.fx, dt, 600, 0.5) };
  const pegs = pegsOf(level);
  if (next.phase === "building") {
    const pointer = input.pointer;
    // Keyboard: arrows move the cursor between pegs; Space picks a peg and ties to the next one.
    const here = pegs[next.cursor] as Peg;
    const move = (dc: number, dr: number) => {
      const target = pegs.findIndex((p) => p.col === here.col + dc && p.row === here.row + dr);
      if (target >= 0) next = { ...next, cursor: target };
    };
    if (input.pressed.has("left")) move(-1, 0);
    if (input.pressed.has("right")) move(1, 0);
    if (input.pressed.has("up")) move(0, 1);
    if (input.pressed.has("down")) move(0, -1);
    if (input.pressed.has("pick")) next = next.picked === null ? { ...next, picked: next.cursor } : { ...next, ...tie(level, next, next.picked, next.cursor) };
    if (input.pressed.has("undo") && next.sticks.length) next = { ...next, sticks: next.sticks.slice(0, -1), verdict: null };
    if (input.pressed.has(POINTER_DOWN) && pointer) {
      const peg = pegAt(level, pointer.x, pointer.y);
      const stick = stickAt(level, next.sticks, pointer.x, pointer.y);
      if (peg >= 0) next = next.picked === null || next.picked === peg ? { ...next, picked: peg, cursor: peg } : { ...next, ...tie(level, next, next.picked, peg), cursor: peg };
      else if (stick >= 0) next = { ...next, sticks: next.sticks.filter((_, i) => i !== stick), verdict: null, picked: null };
      else next = { ...next, picked: null };
    }
    // Drag from one peg and let go on another to tie a stick.
    if (input.pressed.has(POINTER_UP) && pointer && next.picked !== null) {
      const peg = pegAt(level, pointer.x, pointer.y);
      if (peg >= 0 && peg !== next.picked) next = { ...next, ...tie(level, next, next.picked, peg), cursor: peg };
    }
    if (next.sticks !== state.sticks) next = { ...next, events: addEvent(next.events, next.sticks.length > state.sticks.length ? "tap" : "pop") };
    if (input.pressed.has("test") && next.tries < TRIES) {
      const verdict = testBridge(level, next.sticks);
      return { ...next, phase: "testing", timer: 0, tries: next.tries + 1, verdict, picked: null, message: null, events: addEvent(next.events, "whoosh") };
    }
    return next;
  }
  if (next.phase === "testing" && next.verdict) {
    const verdict = next.verdict;
    const timer = next.timer + dt;
    // The squirrels walk across; the test stops where the bridge fails.
    const site = siteOf(level);
    const reach = verdict.failsAt === null ? site.bays : verdict.failsAt;
    const position = (timer / WALK_SECONDS) * site.bays;
    if (position >= reach) {
      const won = verdict.ok;
      let { fx, emissions } = next;
      emissions += 1;
      const spot = pegSpot(level, pegs[pegIndex(level, Math.min(site.bays, reach), 0)] as Peg);
      fx = emitParticles(fx, { x: spot.x, y: spot.y, count: won ? 24 : 14, speed: 180, spread: Math.PI * 2, life: 1, size: won ? 8 : 6, colours: won ? ["#ffd23f", "#3ed6a5", "#ff8fb1"] : ["#8b5a2b", "#c98a3c"], shape: won ? "star" : "dot" }, createRandom(emissions * 7919 + level));
      return { ...next, phase: "done", timer: 0, won, message: won ? `The squirrels made it! The hardest-working stick used ${Math.round(Math.max(...verdict.worst) * 100)} % of its strength.` : verdict.problem, fx, emissions, events: addEvent(next.events, won ? "win" : "lose") };
    }
    return { ...next, timer };
  }
  if (next.phase === "done" && !next.won) {
    const timer = next.timer + dt;
    if (timer >= 1.6 && next.tries < TRIES) return { ...next, phase: "building", timer: 0 };
    return { ...next, timer };
  }
  return next;
}

function verdictOf(state: BridgeState, level: number) {
  const site = siteOf(level);
  if (state.won) return { status: "won" as const, message: state.message ?? "Across!" };
  if (state.phase === "done" && state.tries >= TRIES && state.timer >= 1.6) return { status: "lost" as const, message: `Out of tests. ${state.message ?? ""}`.trim() };
  if (state.phase === "testing") return { status: "playing" as const, message: "Here come the squirrels…" };
  return { status: "playing" as const, message: state.message ?? (state.picked !== null ? "Now tap the peg at the other end of the stick." : site.goal) };
}

// ---------- drawing ----------

/** Colour from blue (squeezed) through grey to red (stretched), by how much of its strength a stick uses. */
function strainColour(force: number, utilisation: number): string {
  const u = Math.min(1, utilisation);
  if (Math.abs(force) < 1e-6) return "#8b5a2b";
  return force < 0 ? `rgb(${Math.round(139 - 100 * u)} ${Math.round(90 - 20 * u)} ${Math.round(43 + 200 * u)})` : `rgb(${Math.round(139 + 100 * u)} ${Math.round(90 - 50 * u)} ${Math.round(43)})`;
}

export const GUESS_SPOTS = Object.freeze({ squeezed: { x: 160, y: 470 }, stretched: { x: 360, y: 470 } });

function drawBridge(context: CanvasRenderingContext2D, state: BridgeState, _input: ArcadeInput, frame: { time: number; reducedMotion: boolean }, level: number): void {
  const site = siteOf(level);
  const pegs = pegsOf(level);
  drawBackdrop(context, "day", { width: STAGE_WIDTH, height: STAGE_HEIGHT, horizon: 520, time: frame.time, reducedMotion: frame.reducedMotion });
  const left = pegSpot(level, pegs[pegIndex(level, 0, 0)] as Peg).x;
  const right = pegSpot(level, pegs[pegIndex(level, site.bays, 0)] as Peg).x;
  // Trees and treehouses.
  for (const x of [left, right]) {
    context.fillStyle = "#8b5a2b";
    context.fillRect(x - (x === left ? 30 : 0), 60, 30, 480);
    context.fillStyle = "#2f7a3a";
    context.beginPath();
    context.arc(x + (x === left ? -15 : 15), 70, 70, 0, 2 * Math.PI);
    context.fill();
    context.fillStyle = "#c98a3c";
    context.fillRect(x + (x === left ? -110 : 0), DECK_Y - 70, 110, 70);
    context.fillStyle = "#ff6b5a";
    context.beginPath();
    context.moveTo(x + (x === left ? -120 : -10), DECK_Y - 70);
    context.lineTo(x + (x === left ? -55 : 55), DECK_Y - 115);
    context.lineTo(x + (x === left ? 10 : 120), DECK_Y - 70);
    context.fill();
  }
  // Which load case to colour: the squirrels' current position while testing, else the worst case.
  const verdict = state.verdict;
  const testingCol = state.phase === "testing" ? Math.max(1, Math.min(site.bays - 1, Math.round((state.timer / WALK_SECONDS) * site.bays))) : null;
  const shown = verdict ? (testingCol !== null ? verdict.cases.find((c) => c.col === testingCol) : verdict.cases.find((c) => c.col === Math.floor(site.bays / 2))) : undefined;
  // Sticks.
  state.sticks.forEach(([a, b], i) => {
    const pa = pegSpot(level, pegs[a] as Peg);
    const pb = pegSpot(level, pegs[b] as Peg);
    const force = shown?.solution.rigid ? (shown.solution.forces[i] as number) : 0;
    const use = shown?.solution.rigid ? (shown.solution.utilisation[i] as number) : 0;
    const broken = state.phase === "done" && !state.won && verdict?.weakest === i;
    context.strokeStyle = broken ? "#1d2440" : strainColour(force, use);
    context.lineWidth = broken ? 3 : 8;
    context.lineCap = "round";
    context.setLineDash(broken ? [6, 6] : []);
    context.beginPath();
    context.moveTo(pa.x, pa.y);
    context.lineTo(pb.x, pb.y);
    context.stroke();
    context.setLineDash([]);
    if (shown?.solution.rigid && (i === verdict?.weakest || use > 0.75)) drawLabel(context, `${force < 0 ? "squeezed" : "stretched"} ${Math.round(use * 100)} %`, (pa.x + pb.x) / 2, (pa.y + pb.y) / 2 - 16, "day");
  });
  // Pegs.
  pegs.forEach((peg, i) => {
    const spot = pegSpot(level, peg);
    context.fillStyle = peg.fixed ? "#4a5578" : i === state.picked ? "#ffd23f" : "#fff6d8";
    context.strokeStyle = i === state.cursor && state.phase === "building" ? "#ff6b5a" : "#1d2440";
    context.lineWidth = i === state.cursor && state.phase === "building" ? 4 : 2;
    context.beginPath();
    context.arc(spot.x, spot.y, 9, 0, 2 * Math.PI);
    context.fill();
    context.stroke();
  });
  // Squirrels walking.
  if (state.phase === "testing" || state.phase === "done") {
    const reach = verdict?.failsAt === null || verdict === null ? site.bays : verdict.failsAt;
    const position = Math.min(reach, state.phase === "done" ? reach : (state.timer / WALK_SECONDS) * site.bays);
    const x = left + (position / site.bays) * (right - left);
    for (let k = 0; k < site.squirrels; k += 1) {
      context.fillStyle = "#c96a3c";
      context.beginPath();
      context.ellipse(x - k * 18, DECK_Y - 18, 12, 10, 0, 0, 2 * Math.PI);
      context.fill();
      context.beginPath();
      context.ellipse(x - k * 18 - 12, DECK_Y - 30, 6, 14, -0.5, 0, 2 * Math.PI);
      context.fill();
    }
  }
  drawParticles(context, state.fx);
  drawLabel(context, `Sticks ${state.sticks.length} of ${site.sticks} · ${site.squirrels} squirrel${site.squirrels > 1 ? "s" : ""} (${(site.squirrels * SQUIRREL_WEIGHT).toFixed(1)} N) · gap ${site.bays * BAY} m`, 480, 90, "day");
  drawLabel(context, "blue = squeezed", GUESS_SPOTS.squeezed.x, GUESS_SPOTS.squeezed.y, "day");
  drawLabel(context, "red = stretched", GUESS_SPOTS.stretched.x, GUESS_SPOTS.stretched.y, "day");
  drawWrappedLabel(context, verdictOf(state, level).message, 560, 522, "day", 70);
  drawArt(context, characterPicture("pip", state.won ? "happy" : state.phase === "done" ? "oops" : "idle"), 900, 470, 70);
}

export const treehouseBridges: ArcadeGameDefinition<BridgeState> = {
  id: "treehouse-bridges",
  title: "Treehouse Bridges",
  worldId: "everyday",
  host: "pip",
  theme: "day",
  music: "sunny",
  howToPlay: "Tap a peg, then another peg, to tie a stick between them (or drag from peg to peg). Tap a stick to take it back. Press Test to send the squirrels. Keys: arrows move between pegs, Space picks a peg, Backspace removes the last stick, Enter tests.",
  levels: BRIDGE_SITES.map((site) => ({ id: site.id, title: site.title, goal: site.goal })),
  actions: [
    { id: "left", label: "Peg left", keys: ["ArrowLeft"] },
    { id: "right", label: "Peg right", keys: ["ArrowRight"] },
    { id: "up", label: "Peg up", keys: ["ArrowUp"] },
    { id: "down", label: "Peg down", keys: ["ArrowDown"] },
    { id: "pick", label: "Pick peg", keys: [" "] },
    { id: "undo", label: "Remove last stick", keys: ["Backspace", "Delete"] },
    { id: "test", label: "Test!", keys: ["Enter", "t", "T"], touchButton: true },
  ],
  guess: {
    prompt: "With the squirrels in the middle, will the sticks furthest from the deck be squeezed or stretched? Tap a word at the bottom.",
    start: { x: 260, y: 470 },
    goodWithin: 70,
    answer: (_state, level) => (farRowSqueezed(level) ? GUESS_SPOTS.squeezed : GUESS_SPOTS.stretched),
  },
  timing: { fixedTimeStepSeconds: 1 / 60 },
  create: createBridge,
  step: stepBridge,
  verdict: verdictOf,
  stars: (state, _level, goodGuess) => Math.min(3, (state.tries === 1 ? 2 : 1) + (goodGuess ? 1 : 0)) as 1 | 2 | 3,
  hud: (state, level) => ({ lives: TRIES - state.tries, maxLives: TRIES, goal: { done: state.sticks.length, total: siteOf(level).sticks, label: "Sticks used" } }),
  draw: drawBridge,
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const site = siteOf(level);
    const pegs = pegsOf(level);
    const here = pegs[state.cursor] as Peg;
    return `A ${site.bays * BAY} metre gap with pegs every half metre in ${site.rows.length} rows. ${state.sticks.length} of ${site.sticks} sticks tied. Cursor on the peg ${here.x} metres across and ${here.y} metres ${here.y < 0 ? "below" : "above"} the deck${state.picked !== null ? "; a peg is picked" : ""}. ${TRIES - state.tries} tests left.`;
  },
  science: {
    idea: "Every stick in a bridge is either stretched (in tension) or squeezed (in compression). Stretched sticks only fail if their knots pull apart, but squeezed sticks bend sideways and snap (buckle), and long sticks buckle much more easily. Triangles can't change shape without a stick changing length, which is why bridges are made of them.",
    formula: "At every joint the forces balance: ΣF = 0.  Buckling load of a stick: P = π² E I / L².  Knots hold about 30 N.",
    explain: (state, level) => {
      const site = siteOf(level);
      const items = [
        { label: "Load", value: `${site.squirrels} × ${SQUIRREL_MASS} kg squirrel = ${(site.squirrels * SQUIRREL_WEIGHT).toFixed(1)} N` },
        { label: "Twigs", value: `${TWIG.diameter * 1000} mm thick; buckle at ${calculateBucklingLoad(TWIG, 0.5).toFixed(1)} N (0.5 m), ${calculateBucklingLoad(TWIG, Math.SQRT1_2).toFixed(1)} N (0.71 m); knots hold ${TWIG.knotStrength} N` },
      ];
      const verdict = state.verdict;
      if (verdict && verdict.weakest >= 0) {
        const pair = state.sticks[verdict.weakest] as [number, number];
        items.push({ label: "Hardest-working stick", value: `${stickLength(level, ...pair).toFixed(2)} m long, ${Math.round((verdict.worst[verdict.weakest] as number) * 100)} % of its strength` });
      }
      if (verdict?.problem) items.push({ label: "What went wrong", value: verdict.problem });
      return items;
    },
    assumptions: "Sticks are joined by frictionless pins and carry force only along their length; the squirrels stand on one deck peg at a time; the sticks' own weight is left out; the forces are found for small movements (linear statics). Pegs on the tree trunks hold firm. Buckling uses Euler's formula for a perfectly straight twig, so real twigs with knots and bends are weaker.",
  },
};
