import { drawLabel, drawParticles } from "../../game-engine/arcade/art/backdrop";
import { createRandom, emitParticles, stepParticles, type Particle } from "../../game-engine/arcade/art/motion";
import { drawArt } from "../../game-engine/arcade/art/shapes";
import { POINTER_DOWN, STAGE_HEIGHT, STAGE_WIDTH, type ArcadeGameDefinition, type ArcadeInput } from "../../game-engine/arcade/arcadeTypes";
import { characterPicture } from "../../game-engine/arcade/cast";
import type { SoundEffect } from "../../services/audio/arcadeAudio";
import { Vector2 } from "../../physics/core";
import { calculateElectricField, stepChargeInField, type PointCharge } from "../../physics/electromagnetism";

/**
 * Spark Soccer (ROADMAP task 182). A charged ball rolls across a frictionless pitch. Place
 * plus and minus charges to curve it past the defenders: like charges push, unlike charges
 * pull, with Coulomb's force F = k q Q / r² (stepChargeInField in
 * src/physics/electromagnetism/electrostatics.ts). Faint arrows show the electric field.
 *
 * World units: metres on a 24 m × 13.5 m pitch, y downwards as on screen.
 */

const PX_PER_M = 40;
export const PITCH = Object.freeze({ width: 24, height: 13.5 });
export const BALL_CHARGE = 2e-6;
export const BALL_MASS = 0.05;
export const PLACED_CHARGE = 20e-6;
const BALL_RADIUS = 0.25;
const CHARGE_RADIUS = 0.35;
const DEFENDER_RADIUS = 0.6;
export const GOAL = Object.freeze({ x: 23.4, low: 4.75, high: 8.75 });
const KICK_SECONDS = 9;
const SETTLE_SECONDS = 1.1;
/** No charges this close to the kick spot: they would simply re-aim the kick. */
export const NO_CHARGE_RADIUS = 3;

export interface FixedCharge {
  readonly x: number;
  readonly y: number;
  readonly sign: 1 | -1;
}

export interface Match {
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  readonly start: { readonly x: number; readonly y: number };
  readonly speed: number;
  /** Kick direction in degrees: 0 is straight at the goal, positive is downwards on screen. */
  readonly angle: number;
  readonly defenders: readonly { readonly x: number; readonly y: number }[];
  readonly fixed: readonly FixedCharge[];
  /** How many charges you may place. */
  readonly charges: number;
  readonly kicks: number;
}

export const MATCHES: readonly Match[] = Object.freeze([
  { id: "pull-it-in", title: "Pull it in", goal: "This kick goes wide. Pull it back towards the goal with a minus charge.", start: { x: 2, y: 6.75 }, speed: 5, angle: -14, defenders: [], fixed: [], charges: 1, kicks: 3 },
  { id: "push-it-back", title: "Push it back", goal: "Wide the other way! This time push it with a plus charge.", start: { x: 2, y: 6.75 }, speed: 5, angle: 14, defenders: [], fixed: [], charges: 1, kicks: 3 },
  { id: "bend-it", title: "Bend it", goal: "A defender blocks the way. Bend the ball round and back again.", start: { x: 2, y: 6.75 }, speed: 5, angle: 0, defenders: [{ x: 12, y: 6.75 }], fixed: [], charges: 2, kicks: 3 },
  { id: "keeper-charge", title: "Keeper charge", goal: "The keeper carries a plus charge that pushes the ball away.", start: { x: 2, y: 6.75 }, speed: 5, angle: 0, defenders: [], fixed: [{ x: 21.5, y: 6.75, sign: 1 }], charges: 2, kicks: 3 },
  { id: "corner-kick", title: "Corner kick", goal: "From the corner, into the goal.", start: { x: 2, y: 1.5 }, speed: 5, angle: 12, defenders: [{ x: 14, y: 4.5 }], fixed: [], charges: 2, kicks: 3 },
  { id: "the-wall", title: "The wall", goal: "A wall of defenders! Two charges to go round it.", start: { x: 2, y: 6.75 }, speed: 5, angle: 0, defenders: [{ x: 12, y: 6 }, { x: 12, y: 7.5 }], fixed: [], charges: 2, kicks: 3 },
  { id: "double-trouble", title: "Double trouble", goal: "Two charged defenders guard the goal.", start: { x: 2, y: 6.75 }, speed: 5, angle: 0, defenders: [{ x: 13, y: 6.75 }], fixed: [{ x: 19, y: 4.5, sign: 1 }, { x: 19, y: 9, sign: 1 }], charges: 2, kicks: 3 },
  { id: "cup-final", title: "Cup final", goal: "The final! Defenders, a charged keeper and a kick from the wing.", start: { x: 2, y: 11.5 }, speed: 5, angle: -10, defenders: [{ x: 11, y: 9.5 }, { x: 15, y: 6.75 }], fixed: [{ x: 21.5, y: 6.75, sign: 1 }], charges: 2, kicks: 3 },
]);

export interface PlacedCharge {
  readonly x: number;
  readonly y: number;
  readonly sign: 1 | -1;
}

export interface SoccerState {
  readonly phase: "setup" | "flying" | "settling";
  readonly placed: readonly PlacedCharge[];
  readonly cursor: { readonly x: number; readonly y: number };
  readonly ball: { readonly x: number; readonly y: number; readonly vx: number; readonly vy: number } | null;
  readonly trail: readonly { readonly x: number; readonly y: number }[];
  readonly kicks: number;
  readonly scored: boolean;
  readonly flight: number;
  readonly settle: number;
  readonly message: string;
  readonly fx: readonly Particle[];
  readonly emissions: number;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

const matchOf = (level: number): Match => MATCHES[Math.min(MATCHES.length - 1, Math.max(0, level))] as Match;

export function sourcesFor(match: Match, placed: readonly PlacedCharge[]): PointCharge[] {
  return [...match.fixed, ...placed].map((charge) => ({ chargeCoulombs: charge.sign * PLACED_CHARGE, position: new Vector2(charge.x, charge.y) }));
}

export function kickVelocity(match: Match): { readonly vx: number; readonly vy: number } {
  const radians = (match.angle * Math.PI) / 180;
  return { vx: match.speed * Math.cos(radians), vy: match.speed * Math.sin(radians) };
}

export function createMatch(level: number): SoccerState {
  const match = matchOf(level);
  return {
    phase: "setup",
    placed: [],
    cursor: { x: 12, y: 3 },
    ball: null,
    trail: [],
    kicks: 0,
    scored: false,
    flight: 0,
    settle: 0,
    message: `Tap the pitch to place up to ${match.charges} charge${match.charges === 1 ? "" : "s"}. Tap again to flip it, then again to remove it. Then kick!`,
    fx: [],
    emissions: 0,
    events: [],
  };
}

function addEvent(state: SoccerState, effect: SoundEffect): SoccerState["events"] {
  const id = (state.events[state.events.length - 1]?.id ?? 0) + 1;
  return [...state.events, { id, effect }].slice(-6);
}

/** Cycle the spot: empty → plus → minus → empty (only while charges are left for "empty → plus"). */
export function cycleCharge(match: Match, placed: readonly PlacedCharge[], x: number, y: number): readonly PlacedCharge[] {
  const blocked = match.fixed.some((charge) => charge.x === x && charge.y === y) || match.defenders.some((d) => Math.hypot(d.x - x, d.y - y) < DEFENDER_RADIUS + CHARGE_RADIUS) || Math.hypot(match.start.x - x, match.start.y - y) < NO_CHARGE_RADIUS;
  const index = placed.findIndex((charge) => charge.x === x && charge.y === y);
  if (index < 0) {
    return blocked || placed.length >= match.charges ? placed : [...placed, { x, y, sign: 1 }];
  }
  const charge = placed[index] as PlacedCharge;
  return charge.sign === 1 ? placed.map((c, i) => (i === index ? { ...c, sign: -1 as const } : c)) : placed.filter((_, i) => i !== index);
}

const snap = (value: number, max: number) => Math.min(max - 1, Math.max(1, Math.round(value)));

export function stepMatch(state: SoccerState, input: ArcadeInput, dt: number, level: number): SoccerState {
  const match = matchOf(level);
  let next: SoccerState = { ...state, fx: stepParticles(state.fx, dt, 0, 2) };

  if (next.phase === "setup") {
    let { cursor, placed, events } = next;
    const move = (dx: number, dy: number) => ({ x: snap(cursor.x + dx, PITCH.width), y: snap(cursor.y + dy, PITCH.height) });
    if (input.pressed.has("left")) cursor = move(-1, 0);
    if (input.pressed.has("right")) cursor = move(1, 0);
    if (input.pressed.has("up")) cursor = move(0, -1);
    if (input.pressed.has("down")) cursor = move(0, 1);
    if (input.pressed.has("place")) {
      placed = cycleCharge(match, placed, cursor.x, cursor.y);
      events = addEvent(next, "pop");
    }
    if (input.pressed.has(POINTER_DOWN) && input.pointer) {
      const spot = { x: snap(input.pointer.x / PX_PER_M, PITCH.width), y: snap(input.pointer.y / PX_PER_M, PITCH.height) };
      cursor = spot;
      placed = cycleCharge(match, placed, spot.x, spot.y);
      events = addEvent(next, "pop");
    }
    next = { ...next, cursor, placed, events };
    if (input.pressed.has("kick") && next.kicks < match.kicks) {
      const velocity = kickVelocity(match);
      return { ...next, phase: "flying", ball: { ...match.start, ...velocity }, trail: [], flight: 0, kicks: next.kicks + 1, message: "", events: addEvent(next, "whoosh") };
    }
    return next;
  }

  if (next.phase === "flying" && next.ball) {
    const sources = sourcesFor(match, next.placed);
    const moved = stepChargeInField({ position: new Vector2(next.ball.x, next.ball.y), velocity: new Vector2(next.ball.vx, next.ball.vy) }, BALL_CHARGE, BALL_MASS, sources, dt);
    const ball = { x: moved.position.x, y: moved.position.y, vx: moved.velocity.x, vy: moved.velocity.y };
    const trail = [...next.trail, { x: ball.x, y: ball.y }].slice(-120);
    const flight = next.flight + dt;
    const end = (message: string, scored: boolean, effect: SoundEffect): SoccerState => {
      const emissions = next.emissions + 1;
      return {
        ...next,
        phase: "settling",
        settle: SETTLE_SECONDS,
        ball,
        trail,
        flight,
        scored,
        message,
        fx: scored ? emitParticles(next.fx, { x: ball.x * PX_PER_M, y: ball.y * PX_PER_M, count: 40, speed: 260, life: 1.4, size: 6, colours: ["#ffd23f", "#3ed6a5", "#ff6b5a", "#7fd0ff"], shape: "star" }, createRandom(emissions * 7919)) : next.fx,
        emissions,
        events: addEvent(next, effect),
      };
    };
    if (ball.x >= GOAL.x) {
      return ball.y >= GOAL.low && ball.y <= GOAL.high ? end("GOAL!", true, "win") : end(ball.y < GOAL.low ? "Wide! It went above the goal." : "Wide! It went below the goal.", false, "bounce");
    }
    const hitDefender = match.defenders.some((d) => Math.hypot(d.x - ball.x, d.y - ball.y) < DEFENDER_RADIUS + BALL_RADIUS);
    if (hitDefender) return end("Blocked by a defender!", false, "bounce");
    const hitCharge = [...match.fixed, ...next.placed].some((c) => Math.hypot(c.x - ball.x, c.y - ball.y) < CHARGE_RADIUS + BALL_RADIUS);
    if (hitCharge) return end("The ball got stuck to a charge: unlike charges pull hard up close!", false, "bounce");
    if (ball.x < 0 || ball.y < 0 || ball.y > PITCH.height) return end("Out of play!", false, "bounce");
    if (flight > KICK_SECONDS) return end("The ball ran out of steam.", false, "bounce");
    return { ...next, ball, trail, flight };
  }

  if (next.phase === "settling") {
    const settle = next.settle - dt;
    if (settle > 0) return { ...next, settle };
    return { ...next, settle: 0, phase: next.scored ? "settling" : "setup", ball: next.scored ? next.ball : null };
  }
  return next;
}

function verdict(state: SoccerState, level: number) {
  const match = matchOf(level);
  if (state.scored) return { status: "won" as const, message: `Goal with kick ${state.kicks}!` };
  if (state.phase === "setup" && state.kicks >= match.kicks) return { status: "lost" as const, message: `No more kicks. ${state.message}` };
  return { status: "playing" as const, message: state.message || "Watch it curve!" };
}

// ---------- drawing ----------

function drawCharge(context: CanvasRenderingContext2D, x: number, y: number, sign: 1 | -1, fixed: boolean): void {
  const px = x * PX_PER_M;
  const py = y * PX_PER_M;
  context.fillStyle = sign > 0 ? "#e2463b" : "#3f7fd1";
  context.beginPath();
  context.arc(px, py, CHARGE_RADIUS * PX_PER_M + 2, 0, 2 * Math.PI);
  context.fill();
  context.strokeStyle = fixed ? "#1d2440" : "#ffffff";
  context.lineWidth = 3;
  context.stroke();
  context.fillStyle = "#ffffff";
  context.font = "900 20px 'DM Sans', sans-serif";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(sign > 0 ? "+" : "−", px, py + 1);
}

function drawMatch(context: CanvasRenderingContext2D, state: SoccerState, _input: ArcadeInput, frame: { time: number; reducedMotion: boolean }, level: number): void {
  const match = matchOf(level);
  // Striped pitch.
  for (let i = 0; i < 12; i += 1) {
    context.fillStyle = i % 2 === 0 ? "#3f9c4f" : "#4aa95a";
    context.fillRect(i * 80, 0, 80, STAGE_HEIGHT);
  }
  context.strokeStyle = "rgb(255 255 255 / 70%)";
  context.lineWidth = 3;
  context.strokeRect(6, 6, STAGE_WIDTH - 12, STAGE_HEIGHT - 12);
  context.beginPath();
  context.moveTo(STAGE_WIDTH / 2, 6);
  context.lineTo(STAGE_WIDTH / 2, STAGE_HEIGHT - 6);
  context.stroke();
  context.beginPath();
  context.arc(STAGE_WIDTH / 2, STAGE_HEIGHT / 2, 70, 0, 2 * Math.PI);
  context.stroke();
  // Goal.
  context.fillStyle = "rgb(255 255 255 / 85%)";
  context.fillRect(GOAL.x * PX_PER_M, GOAL.low * PX_PER_M, STAGE_WIDTH - GOAL.x * PX_PER_M, (GOAL.high - GOAL.low) * PX_PER_M);
  context.strokeStyle = "#1d2440";
  context.lineWidth = 1;
  for (let y = GOAL.low * PX_PER_M; y < GOAL.high * PX_PER_M; y += 10) {
    context.beginPath();
    context.moveTo(GOAL.x * PX_PER_M, y);
    context.lineTo(STAGE_WIDTH, y);
    context.stroke();
  }

  // Field arrows: which way a plus ball would be pushed, faint where the field is weak.
  const sources = sourcesFor(match, state.placed);
  if (sources.length > 0) {
    for (let gx = 1; gx < PITCH.width; gx += 1.5) {
      for (let gy = 1; gy < PITCH.height; gy += 1.5) {
        const near = sources.some((s) => s.position.distanceTo(new Vector2(gx, gy)) < 0.7);
        if (near) continue;
        const field = calculateElectricField(sources, new Vector2(gx, gy));
        const strength = field.magnitude;
        if (strength === 0) continue;
        const alpha = Math.min(0.75, Math.log10(1 + strength / 2e3) / 2.5);
        const ux = field.x / strength;
        const uy = field.y / strength;
        const cx = gx * PX_PER_M;
        const cy = gy * PX_PER_M;
        context.strokeStyle = `rgb(255 255 255 / ${Math.round(alpha * 100)}%)`;
        context.lineWidth = 2;
        context.beginPath();
        context.moveTo(cx - ux * 12, cy - uy * 12);
        context.lineTo(cx + ux * 12, cy + uy * 12);
        context.lineTo(cx + ux * 6 - uy * 5, cy + uy * 6 + ux * 5);
        context.moveTo(cx + ux * 12, cy + uy * 12);
        context.lineTo(cx + ux * 6 + uy * 5, cy + uy * 6 - ux * 5);
        context.stroke();
      }
    }
  }

  for (const defender of match.defenders) {
    drawArt(context, characterPicture("nova", "surprised"), defender.x * PX_PER_M, defender.y * PX_PER_M, DEFENDER_RADIUS * 2 * PX_PER_M + 8);
  }
  for (const charge of match.fixed) drawCharge(context, charge.x, charge.y, charge.sign, true);
  for (const charge of state.placed) drawCharge(context, charge.x, charge.y, charge.sign, false);

  // Trail and ball (a plus-charged ball).
  context.fillStyle = "rgb(255 255 255 / 45%)";
  state.trail.forEach((point, index) => {
    if (index % 3 !== 0) return;
    context.beginPath();
    context.arc(point.x * PX_PER_M, point.y * PX_PER_M, 2.5, 0, 2 * Math.PI);
    context.fill();
  });
  const ball = state.ball ?? { ...match.start, vx: 0, vy: 0 };
  context.fillStyle = "#ffffff";
  context.beginPath();
  context.arc(ball.x * PX_PER_M, ball.y * PX_PER_M, BALL_RADIUS * PX_PER_M + 3, 0, 2 * Math.PI);
  context.fill();
  context.strokeStyle = "#1d2440";
  context.lineWidth = 2;
  context.stroke();
  context.fillStyle = "#e2463b";
  context.font = "900 12px 'DM Sans', sans-serif";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText("+", ball.x * PX_PER_M, ball.y * PX_PER_M + 1);
  if (state.phase === "setup") {
    const velocity = kickVelocity(match);
    const length = Math.hypot(velocity.vx, velocity.vy);
    context.strokeStyle = "#ffd23f";
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(match.start.x * PX_PER_M, match.start.y * PX_PER_M);
    context.lineTo(match.start.x * PX_PER_M + (velocity.vx / length) * 50, match.start.y * PX_PER_M + (velocity.vy / length) * 50);
    context.stroke();
    // Keyboard cursor.
    context.strokeStyle = "#ffd23f";
    context.setLineDash([4, 4]);
    context.strokeRect(state.cursor.x * PX_PER_M - 18, state.cursor.y * PX_PER_M - 18, 36, 36);
    context.setLineDash([]);
    drawLabel(context, `Charges left: ${match.charges - state.placed.length}`, 120, 36, "night");
  }
  drawParticles(context, state.fx);
  if (state.message === "GOAL!" && !frame.reducedMotion) {
    context.font = "900 64px 'DM Sans', sans-serif";
    context.fillStyle = "#ffd23f";
    context.textAlign = "center";
    context.fillText("GOAL!", STAGE_WIDTH / 2, STAGE_HEIGHT / 2);
  }
}

export const sparkSoccer: ArcadeGameDefinition<SoccerState> = {
  id: "spark-soccer",
  title: "Spark Soccer",
  worldId: "electromagnetism",
  host: "pip",
  theme: "day",
  music: "sunny",
  howToPlay: "Tap the pitch to place a plus charge, tap it again to make it minus, and again to remove it. Then press Kick! The ball is plus: like charges push it, unlike charges pull it. Keys: arrows move the box, Space places or flips, Enter kicks.",
  levels: MATCHES.map((match) => ({ id: match.id, title: match.title, goal: match.goal })),
  actions: [
    { id: "kick", label: "Kick!", keys: ["Enter", "k"], touchButton: true },
    { id: "place", label: "Place", keys: [" "] },
    { id: "left", label: "Left", keys: ["ArrowLeft"] },
    { id: "right", label: "Right", keys: ["ArrowRight"] },
    { id: "up", label: "Up", keys: ["ArrowUp"] },
    { id: "down", label: "Down", keys: ["ArrowDown"] },
  ],
  timing: { fixedTimeStepSeconds: 1 / 120 },
  create: createMatch,
  step: stepMatch,
  verdict,
  stars: (state) => (state.kicks <= 1 ? 3 : state.kicks === 2 ? 2 : 1),
  hud: (state, level) => {
    const match = matchOf(level);
    return { goal: { done: state.scored ? 1 : 0, total: 1, label: "Goals" }, lives: match.kicks - state.kicks, maxLives: match.kicks };
  },
  draw: drawMatch,
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const match = matchOf(level);
    const charges = [...match.fixed.map((c) => ({ ...c, fixed: true })), ...state.placed.map((c) => ({ ...c, fixed: false }))]
      .map((c) => `a ${c.sign > 0 ? "plus" : "minus"}${c.fixed ? " (fixed)" : ""} charge at ${c.x}, ${c.y}`)
      .join("; ");
    const ball = state.ball ? `The ball is at ${state.ball.x.toFixed(1)}, ${state.ball.y.toFixed(1)}.` : `The ball waits at ${match.start.x}, ${match.start.y}.`;
    return `${ball} ${charges || "No charges placed."} Defenders at ${match.defenders.map((d) => `${d.x}, ${d.y}`).join("; ") || "none"}. The goal spans ${GOAL.low} to ${GOAL.high} m on the right. Box at ${state.cursor.x}, ${state.cursor.y}.`;
  },
  science: {
    idea: "Electric charges push or pull each other without touching: like charges push apart, unlike charges pull together. The closer they are, the stronger the push or pull.",
    formula: "Coulomb's law: F = k q Q / r², with k = 8.99 × 10⁹ N·m²/C². Twice as far away, four times weaker.",
    explain: (state, level) => {
      const match = matchOf(level);
      const items = [
        { label: "Ball", value: `+${BALL_CHARGE * 1e6} µC, ${BALL_MASS * 1000} g` },
        { label: "Each placed charge", value: `±${PLACED_CHARGE * 1e6} µC` },
        { label: "Push or pull at 1 m", value: `${((8.9875e9 * BALL_CHARGE * PLACED_CHARGE) / 1).toFixed(2)} N` },
        { label: "Push or pull at 2 m", value: `${((8.9875e9 * BALL_CHARGE * PLACED_CHARGE) / 4).toFixed(2)} N` },
        { label: "Kick speed", value: `${match.speed} m/s` },
      ];
      if (state.ball) items.push({ label: "Ball speed now", value: `${Math.hypot(state.ball.vx, state.ball.vy).toFixed(1)} m/s` });
      return items;
    },
    assumptions: "The pitch has no friction and the ball has no spin. Only electric forces act: no air resistance and no magnetic effects. All charges are points, and the placed charges stay put. The charge sizes are much bigger than everyday static electricity so the curves show up on a 24 m pitch.",
  },
};
