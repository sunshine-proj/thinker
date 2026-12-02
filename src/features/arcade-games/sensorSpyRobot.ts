import { drawBackdrop, drawLabel, drawParticles, drawWrappedLabel } from "../../game-engine/arcade/art/backdrop";
import { createRandom, emitParticles, stepParticles, type Particle } from "../../game-engine/arcade/art/motion";
import { drawArt } from "../../game-engine/arcade/art/shapes";
import { POINTER_DOWN, STAGE_HEIGHT, STAGE_WIDTH, type ArcadeGameDefinition, type ArcadeInput } from "../../game-engine/arcade/arcadeTypes";
import { characterPicture } from "../../game-engine/arcade/cast";
import type { SoundEffect } from "../../services/audio/arcadeAudio";
// Direct module imports keep this game's download to the physics it uses (ROADMAP task 216).
import { calculateIlluminance, calculateTiltedAccelerometerReading } from "../../physics/mechanics/sensors";
import { calculateEchoDelay, calculateSpeedOfSound } from "../../physics/waves/echo";

/**
 * Sensor Spy Robot (ROADMAP task 211). Program Pip with blocks to sneak through the museum at night, fetch the lost
 * painting and bring it back. Each sensor block uses the real measurement:
 * - Echo (ultrasound): a ping bounces off the wall ahead and returns after t = 2 d / v (v = 343 m/s), so the robot
 *   knows how far the wall is (src/physics/waves/echo.ts).
 * - Light: illuminance falls with the square of the distance from a lamp, E = I / d², so a robot far from a lamp can
 *   still tell whether it is on, while a guard's camera only sees it close to the lamp
 *   (src/physics/mechanics/sensors.ts).
 * - Tilt: on a slope of angle θ the accelerometer reads g sin θ along the robot, so it can tell a ramp from flat floor.
 *
 * World: a grid of 0.5 m floor tiles; the robot moves 2 tiles a second.
 */

export const TILE = 0.5;
const MOVE_SECONDS = 0.5;
const TURN_SECONDS = 0.3;
/** The guards' cameras see the robot when the light on it is brighter than this, lux. */
export const SPOTTED_LUX = 20;
/** "Wait till lamp goes off" waits for the light-sensor reading to drop below this, lux. */
export const DARK_LUX = 1;
/** Echo stop distances, m. */
export const NEAR_ECHO = 0.3;
export const FAR_ECHO = 0.8;
/** Steeper than this and the robot tips over. */
export const MAX_SAFE_TILT = 20;
/** The tilt sensor counts the floor as level below this reading, m/s². */
export const LEVEL_READING = 0.5;
const SOUND = calculateSpeedOfSound(20);
const MAX_RUN_SECONDS = 60;

export type BlockId = "forward" | "left" | "right" | "echo-near" | "echo-far" | "wait-dark" | "climb";

export const BLOCKS: Readonly<Record<BlockId, { readonly label: string; readonly key: string; readonly colour: string }>> = Object.freeze({
  forward: { label: "Forward 1", key: "1", colour: "#5ab4ff" },
  left: { label: "Turn left", key: "2", colour: "#b9a7ff" },
  right: { label: "Turn right", key: "3", colour: "#b9a7ff" },
  "echo-near": { label: "Go till wall 30 cm", key: "4", colour: "#3ed6a5" },
  "echo-far": { label: "Go till wall 80 cm", key: "5", colour: "#3ed6a5" },
  "wait-dark": { label: "Wait till lamp goes off", key: "6", colour: "#ffd23f" },
  climb: { label: "Go till level", key: "7", colour: "#ff9f43" },
});

export interface Lamp {
  readonly col: number;
  readonly row: number;
  /** Luminous intensity, cd. */
  readonly intensity: number;
  readonly on: number;
  readonly off: number;
  readonly phase: number;
}

export interface Museum {
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  /** '#' wall, '.' floor, 'S' start (facing right), 'P' painting, 'E' exit (else the start), '/' gentle ramp (10°), '^' steep ramp (30°). */
  readonly map: readonly string[];
  readonly lamps: readonly Lamp[];
  readonly blocks: readonly BlockId[];
  readonly slots: number;
}

export const MUSEUMS: readonly Museum[] = Object.freeze([
  { id: "first-steps", title: "First steps", goal: "Fetch the painting at the end of the hall and bring it back to the green square. The echo block stops Pip before a wall.", map: ["##########", "#S......P#", "##########"], lamps: [], blocks: ["forward", "left", "right", "echo-near"], slots: 5 },
  { id: "round-the-corner", title: "Round the corner", goal: "The painting is round a corner. Mix echo moves and turns.", map: ["##########", "#S......##", "#######.##", "#######.##", "#######P##", "##########"], lamps: [], blocks: ["forward", "left", "right", "echo-near"], slots: 8 },
  { id: "stop-short", title: "Stop short", goal: "The painting isn't at the wall this time. Stop one tile early with the 80 cm echo.", map: ["##########", "#S.....P.#", "##########"], lamps: [], blocks: ["forward", "left", "right", "echo-near", "echo-far"], slots: 5 },
  { id: "guard-lamp", title: "Guard lamp", goal: "A guard's lamp flashes on and off. Wait for it to go off, then dash past!", map: ["##########", "#S......P#", "#####L####"], lamps: [{ col: 5, row: 2, intensity: 40, on: 2, off: 4.5, phase: 0 }], blocks: ["forward", "left", "right", "echo-near", "wait-dark"], slots: 9 },
  { id: "up-the-ramp", title: "Up the ramp", goal: "The painting is at the top of a ramp. The tilt sensor knows when the ramp ends.", map: ["###########", "#S..///P..#", "###########"], lamps: [], blocks: ["forward", "left", "right", "echo-near", "echo-far", "climb"], slots: 6 },
  { id: "steep-trap", title: "Steep trap", goal: "A steep ramp blocks the short way: Pip would tip over. Go round, then drop the painting on the green square.", map: ["##########", "#S..^..EP#", "#.######.#", "#........#", "##########"], lamps: [], blocks: ["forward", "left", "right", "echo-near", "echo-far"], slots: 10 },
  { id: "two-lamps", title: "Two lamps", goal: "Two lamps on different timers. The light sensor feels both of them!", map: ["#####L######", "#S.........#", "##########.#", "##########.#", "#PE........#", "######L#####"], lamps: [{ col: 5, row: 0, intensity: 40, on: 2, off: 4.5, phase: 0 }, { col: 6, row: 5, intensity: 40, on: 2.5, off: 4.5, phase: 1.5 }], blocks: ["forward", "left", "right", "echo-near", "echo-far", "wait-dark"], slots: 12 },
  { id: "grand-heist", title: "Grand heist", goal: "A lamp, a ramp and corners. Bring the painting to the green square!", map: ["######L####", "#S........#", "#########.#", "#E.P///...#", "###########"], lamps: [{ col: 6, row: 0, intensity: 40, on: 2, off: 4.5, phase: 0 }], blocks: ["forward", "left", "right", "echo-near", "echo-far", "wait-dark", "climb"], slots: 12 },
]);

export const museumOf = (level: number): Museum => MUSEUMS[Math.min(MUSEUMS.length - 1, Math.max(0, level))] as Museum;
const DIRS = Object.freeze([{ dc: 1, dr: 0 }, { dc: 0, dr: 1 }, { dc: -1, dr: 0 }, { dc: 0, dr: -1 }]);

export function cellAt(museum: Museum, col: number, row: number): string {
  if (museum.lamps.some((lamp) => lamp.col === col && lamp.row === row)) return "#";
  const ch = museum.map[row]?.[col] ?? "#";
  return ch === "L" ? "#" : ch;
}
const isWall = (museum: Museum, col: number, row: number) => cellAt(museum, col, row) === "#";
export function startOf(museum: Museum): { col: number; row: number } {
  for (let row = 0; row < museum.map.length; row += 1) {
    const col = (museum.map[row] as string).indexOf("S");
    if (col >= 0) return { col, row };
  }
  return { col: 1, row: 1 };
}
function find(museum: Museum, ch: string): { col: number; row: number } | null {
  for (let row = 0; row < museum.map.length; row += 1) {
    const col = (museum.map[row] as string).indexOf(ch);
    if (col >= 0) return { col, row };
  }
  return null;
}
export const paintingOf = (museum: Museum) => find(museum, "P") ?? { col: 1, row: 1 };
/** Where the painting must be brought: the exit tile, or the start. */
export const exitOf = (museum: Museum) => find(museum, "E") ?? startOf(museum);

/** Slope of a tile, degrees. */
export const tileSlope = (ch: string) => (ch === "/" ? 10 : ch === "^" ? 30 : 0);

/** Distance from the robot's centre to the wall face straight ahead, m. */
export function wallDistance(museum: Museum, col: number, row: number, dir: number): number {
  const { dc, dr } = DIRS[dir] as { dc: number; dr: number };
  let free = 0;
  while (!isWall(museum, col + dc * (free + 1), row + dr * (free + 1)) && free < 50) free += 1;
  return (free + 0.5) * TILE;
}

export const lampIsOn = (lamp: Lamp, t: number) => (t + lamp.phase) % (lamp.on + lamp.off) < lamp.on;

/** Light-sensor reading at a point (tile coordinates), lux: E = I / d² summed over the lamps that are on. */
export function lightAt(museum: Museum, col: number, row: number, t: number): number {
  return museum.lamps.reduce((sum, lamp) => (lampIsOn(lamp, t) ? sum + calculateIlluminance(lamp.intensity, Math.max(0.25, Math.hypot(col - lamp.col, row - lamp.row) * TILE)) : sum), 0);
}

export interface Robot {
  readonly col: number;
  readonly row: number;
  readonly dir: number;
}

type Action = { readonly kind: "move"; readonly from: Robot; readonly t: number } | { readonly kind: "turn"; readonly from: Robot; readonly t: number } | { readonly kind: "wait"; readonly t: number };

export interface SpyState {
  readonly program: readonly BlockId[];
  readonly phase: "coding" | "running" | "done";
  readonly robot: Robot;
  readonly pc: number;
  /** Tiles moved in the current block (echo and climb blocks repeat). */
  readonly blockMoves: number;
  readonly action: Action | null;
  readonly clock: number;
  readonly carrying: boolean;
  /** Pip rolled over the painting's tile without stopping there. */
  readonly passed: boolean;
  readonly tries: number;
  readonly failure: string | null;
  readonly won: boolean;
  readonly timer: number;
  readonly lastReading: string | null;
  readonly fx: readonly Particle[];
  readonly emissions: number;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

export const RUN_TRIES = 3;

export function createSpy(level: number): SpyState {
  const museum = museumOf(level);
  return { program: [], phase: "coding", robot: { ...startOf(museum), dir: 0 }, pc: 0, blockMoves: 0, action: null, clock: 0, carrying: false, passed: false, tries: 0, failure: null, won: false, timer: 0, lastReading: null, fx: [], emissions: 0, events: [] };
}

function addEvent(events: SpyState["events"], effect: SoundEffect): SpyState["events"] {
  const id = (events[events.length - 1]?.id ?? 0) + 1;
  return [...events, { id, effect }].slice(-8);
}

/** What a block decides to do next, from the robot's sensors, or null when the block is finished. */
function decide(museum: Museum, state: SpyState): { readonly action: Action | null; readonly reading: string; readonly failure?: string } {
  const block = state.program[state.pc] as BlockId;
  const { robot } = state;
  const ahead = { col: robot.col + (DIRS[robot.dir] as { dc: number }).dc, row: robot.row + (DIRS[robot.dir] as { dr: number }).dr };
  const move: Action = { kind: "move", from: robot, t: 0 };
  if (block === "left" || block === "right") return { action: state.blockMoves === 0 ? { kind: "turn", from: robot, t: 0 } : null, reading: block === "left" ? "Turning left" : "Turning right" };
  if (block === "forward") return { action: state.blockMoves === 0 ? move : null, reading: "Forward one tile" };
  if (block === "echo-near" || block === "echo-far") {
    const distance = wallDistance(museum, robot.col, robot.row, robot.dir);
    const limit = block === "echo-near" ? NEAR_ECHO : FAR_ECHO;
    const reading = `Ping! Echo after ${(calculateEchoDelay(distance, SOUND) * 1000).toFixed(2)} ms → wall ${Math.round(distance * 100)} cm away`;
    return { action: distance > limit ? move : null, reading };
  }
  if (block === "wait-dark") {
    // Waits for the light to go out; if it is already dark, first waits for the next flash, so Pip always sets off
    // at the start of a dark spell.
    const lux = lightAt(museum, robot.col, robot.row, state.clock);
    const seenLight = state.blockMoves > 0;
    const reading = `Light sensor: ${lux.toFixed(1)} lux${lux >= DARK_LUX ? ", waiting for it to go off…" : seenLight ? ", it went dark: go!" : ", waiting for the lamp's next flash…"}`;
    return { action: lux >= DARK_LUX || !seenLight ? { kind: "wait", t: 0 } : null, reading };
  }
  // Climb: go at least one tile, then keep going while the tilt sensor says we're on a slope.
  const tilt = calculateTiltedAccelerometerReading(tileSlope(cellAt(museum, robot.col, robot.row)));
  const reading = `Tilt sensor: ${tilt.toFixed(2)} m/s² along Pip`;
  if (state.blockMoves === 0) return { action: isWall(museum, ahead.col, ahead.row) ? null : move, reading };
  return { action: tilt > LEVEL_READING ? move : null, reading };
}

export function stepSpy(state: SpyState, input: ArcadeInput, dt: number, level: number): SpyState {
  const museum = museumOf(level);
  let next: SpyState = { ...state, fx: stepParticles(state.fx, dt, 0, 2) };
  if (next.phase === "coding") {
    let program = next.program;
    for (const id of museum.blocks) if (input.pressed.has(`add-${id}`) && program.length < museum.slots) program = [...program, id];
    if (input.pressed.has("remove") && program.length) program = program.slice(0, -1);
    const pointer = input.pointer;
    if (input.pressed.has(POINTER_DOWN) && pointer) {
      const palette = museum.blocks.findIndex((_, i) => Math.abs(pointer.x - paletteX(museum, i)) < 46 && Math.abs(pointer.y - PALETTE_Y) < 26);
      const row = program.findIndex((_, i) => Math.abs(pointer.x - PROGRAM.x) < 100 && Math.abs(pointer.y - programY(i)) < 15);
      if (palette >= 0 && program.length < museum.slots) program = [...program, museum.blocks[palette] as BlockId];
      else if (row >= 0) program = program.filter((_, i) => i !== row);
    }
    if (program !== next.program) next = { ...next, program, failure: null, events: addEvent(next.events, "tap") };
    if (input.pressed.has("run") && next.tries < RUN_TRIES && program.length) {
      return { ...next, phase: "running", robot: { ...startOf(museum), dir: 0 }, pc: 0, blockMoves: 0, action: null, clock: 0, carrying: false, passed: false, tries: next.tries + 1, failure: null, lastReading: null, events: addEvent(next.events, "whoosh") };
    }
    return next;
  }
  if (next.phase === "done") {
    if (next.won) return next;
    const timer = next.timer + dt;
    return timer >= 1.8 && next.tries < RUN_TRIES ? { ...next, phase: "coding", timer: 0, robot: { ...startOf(museum), dir: 0 }, carrying: false } : { ...next, timer };
  }

  // Running.
  const clock = next.clock + dt;
  let { robot, pc, blockMoves, action, carrying, passed, lastReading, events, fx, emissions } = next;
  const fail = (failure: string, effect: SoundEffect = "lose"): SpyState => {
    emissions += 1;
    const spot = tileCentre(museum, robot.col, robot.row);
    fx = emitParticles(fx, { x: spot.x, y: spot.y, count: 14, speed: 150, spread: Math.PI * 2, life: 0.8, size: 5, colours: ["#ff6b5a", "#ffd23f"], shape: "spark" }, createRandom(emissions * 7919 + level));
    return { ...next, robot, pc, blockMoves, action: null, clock, carrying, lastReading, phase: "done", failure, won: false, timer: 0, events: addEvent(events, effect), fx, emissions };
  };
  // Guards' cameras watch all the time.
  const where = actionPosition(robot, action);
  if (lightAt(museum, where.col, where.row, clock) > SPOTTED_LUX) return fail(`Spotted! The lamp lit Pip with ${lightAt(museum, where.col, where.row, clock).toFixed(0)} lux. Wait for the lamp to go off before going near it.`);
  if (clock > MAX_RUN_SECONDS) return fail("Morning came and the museum opened. Pip took too long!");
  if (action) {
    const t = action.t + dt;
    const length = action.kind === "move" ? MOVE_SECONDS : action.kind === "turn" ? TURN_SECONDS : dt;
    if (t < length) return { ...next, clock, action: { ...action, t } };
    action = null;
  }
  // Start the next action (finish blocks that are done, as many as needed this frame).
  for (let guard = 0; guard < 50 && pc < next.program.length; guard += 1) {
    const decision = decide(museum, { ...next, robot, pc, blockMoves, clock });
    lastReading = decision.reading;
    if (!decision.action) {
      // Pip lifts the painting only when a block ends with it standing on the painting's tile.
      const painting = paintingOf(museum);
      if (!carrying && robot.col === painting.col && robot.row === painting.row) {
        carrying = true;
        events = addEvent(events, "catch");
      }
      pc += 1;
      blockMoves = 0;
      continue;
    }
    if (decision.action.kind === "turn") {
      robot = { ...robot, dir: (robot.dir + (next.program[pc] === "left" ? 3 : 1)) % 4 };
      blockMoves += 1;
      return { ...next, robot, pc, blockMoves, action: { kind: "turn", from: next.robot, t: 0 }, clock, lastReading, events: addEvent(events, "tap") };
    }
    if (decision.action.kind === "wait") {
      const seen = blockMoves > 0 || lightAt(museum, robot.col, robot.row, clock) >= DARK_LUX ? 1 : 0;
      return { ...next, robot, pc, blockMoves: seen, action: { kind: "wait", t: 0 }, clock, lastReading };
    }
    const { dc, dr } = DIRS[robot.dir] as { dc: number; dr: number };
    const target = { col: robot.col + dc, row: robot.row + dr };
    if (isWall(museum, target.col, target.row)) return fail("Clang! Pip bumped into a wall and set off the alarm.", "bounce");
    const slope = tileSlope(cellAt(museum, target.col, target.row));
    if (slope > MAX_SAFE_TILT) {
      robot = { ...robot, ...target };
      return fail(`Whoops! The ramp is ${slope}° steep: the tilt sensor read ${calculateTiltedAccelerometerReading(slope).toFixed(1)} m/s² and Pip tipped over.`);
    }
    const from = robot;
    robot = { ...robot, ...target };
    blockMoves += 1;
    const painting = paintingOf(museum);
    if (robot.col === painting.col && robot.row === painting.row) passed = true;
    return { ...next, robot, pc, blockMoves, action: { kind: "move", from, t: 0 }, clock, carrying, passed, lastReading, events };
  }
  // Program finished.
  const exit = exitOf(museum);
  if (carrying && robot.col === exit.col && robot.row === exit.row) {
    emissions += 1;
    const spot = tileCentre(museum, robot.col, robot.row);
    fx = emitParticles(fx, { x: spot.x, y: spot.y, count: 24, speed: 200, spread: Math.PI * 2, life: 1.2, size: 8, colours: ["#ffd23f", "#3ed6a5", "#ff8fb1"], shape: "star" }, createRandom(emissions * 104729 + level));
    return { ...next, robot, pc, blockMoves, action: null, clock, carrying, lastReading, phase: "done", won: true, failure: null, timer: 0, events: addEvent(events, "win"), fx, emissions };
  }
  return fail(carrying ? "The program ended before Pip reached the green square with the painting." : passed ? "Pip rolled past the painting! A block has to stop right on its tile for Pip to lift it." : "The program ended before Pip picked up the painting.");
}

function actionPosition(robot: Robot, action: Action | null): { col: number; row: number } {
  if (!action || action.kind !== "move") return robot;
  const f = Math.min(1, action.t / MOVE_SECONDS);
  return { col: action.from.col + (robot.col - action.from.col) * f, row: action.from.row + (robot.row - action.from.row) * f };
}

function verdict(state: SpyState, level: number) {
  if (state.won) return { status: "won" as const, message: "Painting returned! The museum will never know." };
  if (state.phase === "done" && state.tries >= RUN_TRIES && state.timer >= 1.8) return { status: "lost" as const, message: `Out of tries. ${state.failure ?? ""}`.trim() };
  if (state.phase === "done") return { status: "playing" as const, message: state.failure ?? "" };
  if (state.phase === "running") return { status: "playing" as const, message: state.lastReading ?? "Running…" };
  return { status: "playing" as const, message: museumOf(level).goal };
}

// ---------- drawing ----------

const CELL = 52;
const GRID = Object.freeze({ x: 30, y: 100 });
export const tileCentre = (_museum: Museum, col: number, row: number) => ({ x: GRID.x + (col + 0.5) * CELL, y: GRID.y + (row + 0.5) * CELL });
export const PROGRAM = Object.freeze({ x: 830, y0: 110 });
export const programY = (i: number) => PROGRAM.y0 + i * 30;
export const PALETTE_Y = 500;
export const paletteX = (museum: Museum, i: number) => 70 + i * (Math.min(100, 660 / museum.blocks.length));

function drawSpy(context: CanvasRenderingContext2D, state: SpyState, _input: ArcadeInput, frame: { time: number; reducedMotion: boolean }, level: number): void {
  const museum = museumOf(level);
  drawBackdrop(context, "night", { width: STAGE_WIDTH, height: STAGE_HEIGHT, horizon: 540, time: frame.time, reducedMotion: frame.reducedMotion, hideSun: true });
  const clock = state.phase === "coding" ? 0 : state.clock;
  museum.map.forEach((line, row) => {
    for (let col = 0; col < line.length; col += 1) {
      const ch = cellAt(museum, col, row);
      const x = GRID.x + col * CELL;
      const y = GRID.y + row * CELL;
      if (ch === "#") {
        context.fillStyle = "#3a2a4a";
        context.fillRect(x, y, CELL, CELL);
        continue;
      }
      const light = lightAt(museum, col, row, clock);
      context.fillStyle = light > SPOTTED_LUX ? "#a08a3a" : light > DARK_LUX ? "#4a4a5a" : "#2b2f45";
      context.fillRect(x + 1, y + 1, CELL - 2, CELL - 2);
      const slope = tileSlope(ch);
      if (slope) {
        context.fillStyle = slope > MAX_SAFE_TILT ? "#e2463b" : "#ff9f43";
        for (let k = 0; k < 4; k += 1) context.fillRect(x + 6 + k * 12, y + CELL - 12 - k * (slope > MAX_SAFE_TILT ? 10 : 5), 10, 6);
        context.fillStyle = "#e9f3ff";
        context.font = "700 11px 'DM Sans', 'Segoe UI', sans-serif";
        context.textAlign = "center";
        context.fillText(`${slope}°`, x + CELL / 2, y + 14);
      }
    }
  });
  // Lamps.
  for (const lamp of museum.lamps) {
    const spot = tileCentre(museum, lamp.col, lamp.row);
    const on = lampIsOn(lamp, clock);
    if (on) {
      const glow = context.createRadialGradient(spot.x, spot.y, 4, spot.x, spot.y, 2.8 * CELL);
      glow.addColorStop(0, "rgb(255 230 120 / 55%)");
      glow.addColorStop(1, "rgb(255 230 120 / 0%)");
      context.fillStyle = glow;
      context.beginPath();
      context.arc(spot.x, spot.y, 2.8 * CELL, 0, 2 * Math.PI);
      context.fill();
    }
    context.fillStyle = on ? "#ffd23f" : "#4a5578";
    context.beginPath();
    context.arc(spot.x, spot.y, 14, 0, 2 * Math.PI);
    context.fill();
  }
  // Painting and the exit.
  const start = tileCentre(museum, exitOf(museum).col, exitOf(museum).row);
  context.strokeStyle = "#3ed6a5";
  context.lineWidth = 3;
  context.strokeRect(start.x - 24, start.y - 24, 48, 48);
  if (!state.carrying) {
    const p = tileCentre(museum, paintingOf(museum).col, paintingOf(museum).row);
    context.fillStyle = "#c98a3c";
    context.fillRect(p.x - 18, p.y - 14, 36, 28);
    context.fillStyle = "#5ab4ff";
    context.fillRect(p.x - 13, p.y - 9, 26, 18);
    context.fillStyle = "#ffd23f";
    context.beginPath();
    context.arc(p.x + 5, p.y - 2, 4, 0, 2 * Math.PI);
    context.fill();
  }
  // Robot.
  const at = actionPosition(state.robot, state.action);
  const centre = { x: GRID.x + (at.col + 0.5) * CELL, y: GRID.y + (at.row + 0.5) * CELL };
  const turning = state.action?.kind === "turn" ? Math.min(1, state.action.t / TURN_SECONDS) : 1;
  const fromDir = state.action?.kind === "turn" ? state.action.from.dir : state.robot.dir;
  let delta = state.robot.dir - fromDir;
  if (delta > 2) delta -= 4;
  if (delta < -2) delta += 4;
  const heading = ((fromDir + delta * turning) * Math.PI) / 2;
  drawArt(context, characterPicture("pip", state.won ? "happy" : state.failure ? "oops" : "idle"), centre.x, centre.y, 52);
  context.strokeStyle = "#3ed6a5";
  context.lineWidth = 3;
  context.beginPath();
  context.moveTo(centre.x + Math.cos(heading) * 20, centre.y + Math.sin(heading) * 20);
  context.lineTo(centre.x + Math.cos(heading) * 32, centre.y + Math.sin(heading) * 32);
  context.stroke();
  if (state.carrying) {
    context.fillStyle = "#c98a3c";
    context.fillRect(centre.x - 12, centre.y - 34, 24, 18);
  }
  if (state.phase === "coding") {
    const first = startOf(museum);
    const d = wallDistance(museum, first.col, first.row, 0);
    const pip = tileCentre(museum, first.col, first.row);
    drawLabel(context, `Ping! Echo after ${(calculateEchoDelay(d, SOUND) * 1000).toFixed(2)} ms`, pip.x + 60, pip.y - 44, "night");
  }
  drawParticles(context, state.fx);

  // Program list.
  state.program.forEach((block, i) => {
    const y = programY(i);
    const active = state.phase === "running" && i === state.pc;
    context.fillStyle = BLOCKS[block].colour;
    context.globalAlpha = state.phase === "running" && i < state.pc ? 0.5 : 1;
    context.beginPath();
    context.roundRect(PROGRAM.x - 95, y - 13, 190, 26, 8);
    context.fill();
    context.globalAlpha = 1;
    if (active) {
      context.strokeStyle = "#ffffff";
      context.lineWidth = 3;
      context.stroke();
    }
    context.fillStyle = "#1d2440";
    context.font = "700 13px 'DM Sans', 'Segoe UI', sans-serif";
    context.textAlign = "left";
    context.textBaseline = "middle";
    context.fillText(`${i + 1}. ${BLOCKS[block].label}`, PROGRAM.x - 85, y + 1);
  });
  // Palette.
  museum.blocks.forEach((block, i) => {
    const x = paletteX(museum, i);
    context.fillStyle = BLOCKS[block].colour;
    context.beginPath();
    context.roundRect(x - 46, PALETTE_Y - 24, 92, 48, 10);
    context.fill();
    context.fillStyle = "#1d2440";
    context.font = "700 11px 'DM Sans', 'Segoe UI', sans-serif";
    context.textAlign = "center";
    context.textBaseline = "middle";
    const words = BLOCKS[block].label.split(" ");
    context.fillText(words.slice(0, 2).join(" "), x, PALETTE_Y - 7);
    context.fillText(`${words.slice(2).join(" ")} [${BLOCKS[block].key}]`, x, PALETTE_Y + 9);
  });
  // Between the museum and the palette: clear of the HUD and the touch button on every screen size.
  drawWrappedLabel(context, verdict(state, level).message, 380, 448, "night", 80);
}

/** For the guess: the wall straight ahead of the start. */
export function startWallSpot(level: number): { x: number; y: number } {
  const museum = museumOf(level);
  const start = startOf(museum);
  const distance = wallDistance(museum, start.col, start.row, 0);
  const centre = tileCentre(museum, start.col, start.row);
  return { x: centre.x + (distance / TILE) * CELL, y: centre.y };
}

export const sensorSpyRobot: ArcadeGameDefinition<SpyState> = {
  id: "sensor-spy-robot",
  title: "Sensor Spy Robot",
  worldId: "everyday",
  host: "pip",
  theme: "night",
  music: "night",
  howToPlay: "Tap blocks at the bottom to add them to Pip's program on the right (tap a program line to remove it), then press Run. A block must stop Pip right on the painting to lift it; then bring it to the green square. Keys: number keys add blocks, Backspace removes the last, Enter runs.",
  levels: MUSEUMS.map((museum) => ({ id: museum.id, title: museum.title, goal: museum.goal })),
  actions: [
    ...(Object.keys(BLOCKS) as BlockId[]).map((id) => ({ id: `add-${id}`, label: BLOCKS[id].label, keys: [BLOCKS[id].key] })),
    { id: "remove", label: "Remove last block", keys: ["Backspace", "Delete"] },
    { id: "run", label: "Run", keys: ["Enter", "r", "R"], touchButton: true },
  ],
  guess: {
    prompt: "Pip pings with ultrasound: the echo comes back after the time shown above Pip. Sound goes 343 m/s, and each tile is 50 cm. Tap the wall it bounced off.",
    start: { x: 400, y: 200 },
    goodWithin: 32,
    answer: (_state, level) => startWallSpot(level),
  },
  timing: { fixedTimeStepSeconds: 1 / 60 },
  create: createSpy,
  step: stepSpy,
  verdict,
  stars: (state, _level, goodGuess) => Math.min(3, (state.tries === 1 ? 2 : 1) + (goodGuess ? 1 : 0)) as 1 | 2 | 3,
  hud: (state, level) => ({ lives: RUN_TRIES - state.tries, maxLives: RUN_TRIES, goal: { done: state.program.length, total: museumOf(level).slots, label: "Blocks" } }),
  draw: drawSpy,
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const museum = museumOf(level);
    const ahead = wallDistance(museum, state.robot.col, state.robot.row, state.robot.dir);
    return `Pip faces ${["right", "down", "left", "up"][state.robot.dir]}; the wall ahead is ${Math.round(ahead * 100)} centimetres away. Program: ${state.program.map((b) => BLOCKS[b].label).join(", ") || "empty"} (${state.program.length} of ${museum.slots} blocks). ${state.carrying ? "Carrying the painting." : ""} ${RUN_TRIES - state.tries} runs left.`;
  },
  science: {
    idea: "Robots sense the world with simple physics. An ultrasound ping bounces off a wall: the longer the echo takes, the further away the wall. A light sensor measures how bright it is, and light fades fast with distance from a lamp. A tilt sensor feels gravity pulling along the robot when it's on a slope.",
    formula: "Echo: d = v t / 2 (v = 343 m/s).  Light: E = I / d².  Tilt: reading = g sin θ.",
    explain: (state, level) => {
      const museum = museumOf(level);
      const start = startOf(museum);
      const d = wallDistance(museum, start.col, start.row, 0);
      return [
        { label: "Echo at the start", value: `${(calculateEchoDelay(d, SOUND) * 1000).toFixed(2)} ms there and back → ${Math.round(d * 100)} cm` },
        { label: "Echo blocks stop at", value: `${NEAR_ECHO * 100} cm (${(calculateEchoDelay(NEAR_ECHO, SOUND) * 1000).toFixed(2)} ms) or ${FAR_ECHO * 100} cm (${(calculateEchoDelay(FAR_ECHO, SOUND) * 1000).toFixed(2)} ms)` },
        { label: "Lamps", value: museum.lamps.length ? `${museum.lamps[0]!.intensity} cd: ${calculateIlluminance(museum.lamps[0]!.intensity, 0.5).toFixed(0)} lux at 0.5 m, ${calculateIlluminance(museum.lamps[0]!.intensity, 2).toFixed(0)} lux at 2 m; cameras see above ${SPOTTED_LUX} lux, Pip waits for the reading to drop below ${DARK_LUX} lux` : "none here" },
        { label: "Tilt readings", value: `10° ramp: ${calculateTiltedAccelerometerReading(10).toFixed(2)} m/s²; 30° ramp: ${calculateTiltedAccelerometerReading(30).toFixed(2)} m/s² (Pip tips over above ${MAX_SAFE_TILT}°)` },
        { label: "Last reading", value: state.lastReading ?? "—" },
      ];
    },
    assumptions: "Sound travels at 343 m/s (air at 20 °C) and the ping always bounces straight back off the nearest wall ahead. Each lamp is a point source shining equally in all directions, and walls don't block its light; the robot's light sensor faces straight up. Floor tiles are 0.5 m; Pip moves 2 tiles a second.",
  },
};
