import { drawBackdrop, drawLabel, drawParticles, drawWrappedLabel } from "../../game-engine/arcade/art/backdrop";
import { createRandom, emitParticles, stepParticles, type Particle } from "../../game-engine/arcade/art/motion";
import { drawArt } from "../../game-engine/arcade/art/shapes";
import { POINTER_DOWN, POINTER_UP, STAGE_HEIGHT, STAGE_WIDTH, type ArcadeGameDefinition, type ArcadeInput } from "../../game-engine/arcade/arcadeTypes";
import { characterPicture } from "../../game-engine/arcade/cast";
import type { SoundEffect } from "../../services/audio/arcadeAudio";
import { ATMOSPHERIC_PRESSURE } from "../../physics/core";
import { SODA_BOTTLE_ROCKET, advanceWaterRocket, calculatePumpedPressure, createWaterRocket, simulateWaterRocket, type WaterRocketLaunch, type WaterRocketState } from "../../physics/fluids";

/**
 * Water Rocket Club (ROADMAP task 202). Fill a 2-litre bottle rocket with water, pump air in, and swipe to launch it
 * onto the landing pads. The air pushes the water out of the nozzle and the water pushes the rocket forwards
 * (src/physics/fluids/waterRocket.ts). Too little water: almost nothing to throw backwards. Too much: too little air
 * to push it all out, and a heavy rocket. The best fill is in between, about a third with a full pump.
 *
 * World units: metres, the launcher at x = 0, ground at y = 0.
 */

const SPEC = SODA_BOTTLE_ROCKET;
const PX_PER_M = 13;
const LAUNCH_X = 80;
const GROUND_Y = 470;
/** One pump stroke pushes 0.4 L of outside air in (a big stirrup pump). */
export const STROKE_VOLUME = 0.0004;
/** The launcher's safety valve opens at 4 bar above outside pressure. */
export const VALVE_GAUGE = 400_000;
export const FILL_STEP = 0.05;
export const FILL_MAX = 0.85;
export const ANGLE_MIN = 20;
export const ANGLE_MAX = 80;
const ANGLE_STEP = 5;
const PUMP_SECONDS = 0.22;
const SETTLE_SECONDS = 1.3;

export const toStage = (x: number, y: number) => ({ x: LAUNCH_X + x * PX_PER_M, y: GROUND_Y - y * PX_PER_M });

interface Pad {
  /** Centre, m from the launcher. */
  readonly x: number;
  readonly width: number;
}

interface Tree {
  readonly x: number;
  readonly width: number;
  readonly height: number;
}

export interface RocketField {
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  readonly pads: readonly Pad[];
  readonly trees: readonly Tree[];
  /** Most pump strokes allowed ("tired arms"). */
  readonly maxStrokes: number;
  readonly rockets: number;
  readonly startFill: number;
}

export const ROCKET_FIELDS: readonly RocketField[] = Object.freeze([
  { id: "first-splash", title: "First splash", goal: "Fill, pump, then swipe up from the launcher to land on the pad!", pads: [{ x: 20, width: 6 }], trees: [], maxStrokes: 16, rockets: 3, startFill: 0.3 },
  { id: "further-out", title: "Further out", goal: "This pad is twice as far. Pump harder!", pads: [{ x: 40, width: 6 }], trees: [], maxStrokes: 16, rockets: 3, startFill: 0.3 },
  { id: "too-much-water", title: "Too much water?", goal: "A far pad, and the bottle is nearly full. Is more water always better?", pads: [{ x: 55, width: 6 }], trees: [], maxStrokes: 16, rockets: 3, startFill: 0.75 },
  { id: "short-hop", title: "Short hop", goal: "The pad is very close. Gently does it!", pads: [{ x: 10, width: 4 }], trees: [], maxStrokes: 16, rockets: 3, startFill: 0.3 },
  { id: "over-the-oak", title: "Over the oak", goal: "Fly over the big oak tree to the pad behind it.", pads: [{ x: 30, width: 6 }], trees: [{ x: 16, width: 5, height: 12 }], maxStrokes: 16, rockets: 3, startFill: 0.3 },
  { id: "tired-arms", title: "Tired arms", goal: "Only 6 pump strokes today! Find the water level that flies furthest.", pads: [{ x: 36, width: 6 }], trees: [], maxStrokes: 6, rockets: 3, startFill: 0.2 },
  { id: "two-pads", title: "Two pads", goal: "Land one rocket on each pad.", pads: [{ x: 18, width: 5 }, { x: 46, width: 5 }], trees: [], maxStrokes: 16, rockets: 4, startFill: 0.3 },
  { id: "hedge-hop", title: "Hedge hop", goal: "A tall hedge right in front, and the pad just behind it.", pads: [{ x: 15, width: 4 }], trees: [{ x: 8, width: 2, height: 9 }], maxStrokes: 16, rockets: 3, startFill: 0.3 },
  { id: "record-attempt", title: "Record attempt", goal: "The club record pad, 62 m away. Everything must be just right!", pads: [{ x: 62, width: 5 }], trees: [], maxStrokes: 16, rockets: 3, startFill: 0.5 },
  { id: "grand-launch", title: "Grand launch", goal: "Over the oak, past the hedge, onto the far pad!", pads: [{ x: 50, width: 5 }], trees: [{ x: 12, width: 4, height: 10 }, { x: 36, width: 3, height: 8 }], maxStrokes: 16, rockets: 3, startFill: 0.6 },
]);

export const rocketFieldOf = (level: number): RocketField => ROCKET_FIELDS[Math.min(ROCKET_FIELDS.length - 1, Math.max(0, level))] as RocketField;

/** Absolute pressure after `strokes` strokes with this fill, capped by the safety valve. */
export function pressureFor(fill: number, strokes: number): number {
  const air = (1 - fill) * SPEC.bottleVolume;
  return Math.min(ATMOSPHERIC_PRESSURE + VALVE_GAUGE, calculatePumpedPressure(air, STROKE_VOLUME, strokes));
}

export const launchFor = (fill: number, strokes: number, angleDegrees: number): WaterRocketLaunch => ({
  waterVolume: fill * SPEC.bottleVolume,
  pressure: pressureFor(fill, strokes),
  angle: (angleDegrees * Math.PI) / 180,
});

export interface Flight {
  readonly launch: WaterRocketLaunch;
  readonly rocket: WaterRocketState;
  readonly trail: readonly { readonly x: number; readonly y: number }[];
  readonly peak: number;
  readonly burnout: { readonly speed: number; readonly time: number } | null;
  readonly crashed: boolean;
}

export interface LaunchResult {
  readonly x: number;
  readonly pad: number;
  readonly tree: boolean;
  readonly message: string;
}

export interface RocketState {
  readonly phase: "ready" | "flying" | "settling";
  readonly fill: number;
  readonly strokes: number;
  readonly angle: number;
  readonly pumpTimer: number;
  readonly dragging: "bottle" | "aim" | null;
  readonly flight: Flight | null;
  readonly launched: number;
  readonly hits: readonly boolean[];
  readonly settle: number;
  readonly hiss: boolean;
  readonly last: LaunchResult | null;
  readonly lastFlight: { readonly fill: number; readonly gauge: number; readonly angle: number; readonly peak: number; readonly burnoutSpeed: number; readonly burnTime: number } | null;
  readonly message: string | null;
  readonly fx: readonly Particle[];
  readonly emissions: number;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

export function createRocketField(level: number): RocketState {
  const field = rocketFieldOf(level);
  return {
    phase: "ready",
    fill: field.startFill,
    strokes: 0,
    angle: 45,
    pumpTimer: 0,
    dragging: null,
    flight: null,
    launched: 0,
    hits: field.pads.map(() => false),
    settle: 0,
    hiss: false,
    last: null,
    lastFlight: null,
    message: null,
    fx: [],
    emissions: 0,
    events: [],
  };
}

function addEvent(events: RocketState["events"], effect: SoundEffect): RocketState["events"] {
  const id = (events[events.length - 1]?.id ?? 0) + 1;
  return [...events, { id, effect }].slice(-8);
}

const inTree = (tree: Tree, x: number, y: number) => Math.abs(x - tree.x) <= tree.width / 2 && y <= tree.height;

/** Where the pad hit is judged: the nose lands inside the pad. */
function judgeLanding(field: RocketField, x: number, crashed: boolean): LaunchResult {
  if (crashed) return { x, pad: -1, tree: true, message: "Crunch! The rocket hit the tree. Aim higher, or fly further." };
  const pad = field.pads.findIndex((p) => Math.abs(x - p.x) <= p.width / 2);
  if (pad >= 0) return { x, pad, tree: false, message: `Splash-down on the pad at ${x.toFixed(1)} m!` };
  const nearest = field.pads.reduce((best, p) => (Math.abs(p.x - x) < Math.abs(best.x - x) ? p : best), field.pads[0] as Pad);
  return x < nearest.x
    ? { x, pad: -1, tree: false, message: `Landed at ${x.toFixed(1)} m: ${(nearest.x - nearest.width / 2 - x).toFixed(1)} m short.` }
    : { x, pad: -1, tree: false, message: `Landed at ${x.toFixed(1)} m: ${(x - nearest.x - nearest.width / 2).toFixed(1)} m too far.` };
}

/** Advances one flight by dt, checking the trees on the way. */
function advanceFlight(field: RocketField, flight: Flight, dt: number): Flight {
  let rocket = flight.rocket;
  let { peak, burnout, crashed } = flight;
  const trail = [...flight.trail];
  // Small slices so a rocket can't skip through a thin tree.
  const slices = Math.max(1, Math.ceil(dt / 0.004));
  for (let i = 0; i < slices && rocket.phase !== "landed"; i += 1) {
    const wasWater = rocket.phase === "water";
    rocket = advanceWaterRocket(SPEC, flight.launch, rocket, dt / slices);
    peak = Math.max(peak, rocket.y);
    if (wasWater && rocket.phase !== "water") burnout = { speed: Math.hypot(rocket.vx, rocket.vy), time: rocket.time };
    if (field.trees.some((tree) => inTree(tree, rocket.x, rocket.y))) {
      crashed = true;
      rocket = { ...rocket, phase: "landed" };
    }
  }
  trail.push({ x: rocket.x, y: rocket.y });
  return { ...flight, rocket, peak, burnout, crashed, trail: trail.slice(-400) };
}

/** The whole outcome of a launch with these settings, with the game's own steps (for hints and tests). */
export function launchOutcome(level: number, fill: number, strokes: number, angleDegrees: number): LaunchResult {
  const field = rocketFieldOf(level);
  const launch = launchFor(fill, strokes, angleDegrees);
  let flight: Flight = { launch, rocket: createWaterRocket(SPEC, launch), trail: [], peak: 0, burnout: null, crashed: false };
  for (let i = 0; i < 6000 && flight.rocket.phase !== "landed"; i += 1) flight = advanceFlight(field, flight, 1 / 60);
  return judgeLanding(field, flight.rocket.x, flight.crashed);
}

/** Fill (0–FILL_MAX in FILL_STEP steps) that flies furthest at 45° with as many strokes as the level allows. */
export function bestFill(level: number): number {
  const field = rocketFieldOf(level);
  let best = { fill: FILL_STEP, range: -1 };
  for (let fill = FILL_STEP; fill <= FILL_MAX + 1e-9; fill += FILL_STEP) {
    const { range } = simulateWaterRocket(SPEC, launchFor(fill, field.maxStrokes, 45));
    if (range > best.range) best = { fill: Math.round(fill * 100) / 100, range };
  }
  return best.fill;
}

// Stage controls.
export const BOTTLE = Object.freeze({ x: 70, top: 60, bottom: 250, width: 64 });
export const PUMP = Object.freeze({ x: 200, y: 420, width: 70, height: 100 });
const LAUNCHER = toStage(0, 0);
export const fillAtY = (y: number) => Math.round(Math.min(FILL_MAX, Math.max(0, (BOTTLE.bottom - y) / (BOTTLE.bottom - BOTTLE.top))) / FILL_STEP) * FILL_STEP;
export const fillY = (fill: number) => BOTTLE.bottom - fill * (BOTTLE.bottom - BOTTLE.top);
const snapAngle = (degrees: number) => Math.min(ANGLE_MAX, Math.max(ANGLE_MIN, Math.round(degrees / ANGLE_STEP) * ANGLE_STEP));
const round2 = (value: number) => Math.round(value * 100) / 100;

export function stepRocketField(state: RocketState, input: ArcadeInput, dt: number, level: number): RocketState {
  const field = rocketFieldOf(level);
  let next: RocketState = { ...state, fx: stepParticles(state.fx, dt, 500, 0.6) };
  const pointer = input.pointer;

  if (next.phase === "ready") {
    let { fill, strokes, angle, pumpTimer, dragging, events, hiss, message } = next;
    const previousFill = fill;
    if (input.pressed.has("more-water")) fill = round2(Math.min(FILL_MAX, fill + FILL_STEP));
    if (input.pressed.has("less-water")) fill = round2(Math.max(0, fill - FILL_STEP));
    if (input.pressed.has("steeper")) angle = snapAngle(angle + ANGLE_STEP);
    if (input.pressed.has("flatter")) angle = snapAngle(angle - ANGLE_STEP);
    let pumps = 0;
    if (input.pressed.has(POINTER_DOWN) && pointer) {
      if (Math.abs(pointer.x - BOTTLE.x) < BOTTLE.width && pointer.y > BOTTLE.top - 30 && pointer.y < BOTTLE.bottom + 20) dragging = "bottle";
      else if (Math.abs(pointer.x - PUMP.x) < PUMP.width / 2 + 10 && Math.abs(pointer.y - PUMP.y) < PUMP.height / 2 + 10) pumps += 1;
      else if (Math.hypot(pointer.x - LAUNCHER.x, pointer.y - LAUNCHER.y) < 110) dragging = "aim";
    }
    if (dragging === "bottle" && pointer?.down) fill = round2(fillAtY(pointer.y));
    let launchNow = input.pressed.has("launch");
    if (dragging === "aim" && pointer) {
      const dx = pointer.x - LAUNCHER.x;
      const dy = LAUNCHER.y - pointer.y;
      if (Math.hypot(dx, dy) > 30) angle = snapAngle((Math.atan2(dy, Math.max(1, dx)) * 180) / Math.PI);
      // Letting go after a real swipe launches the rocket.
      if (input.pressed.has(POINTER_UP) && Math.hypot(dx, dy) > 60) launchNow = true;
    }
    if (input.pressed.has(POINTER_UP) || !pointer?.down) dragging = null;
    if (input.held.has("pump")) {
      pumpTimer += dt;
      if (pumpTimer >= PUMP_SECONDS) {
        pumpTimer -= PUMP_SECONDS;
        pumps += 1;
      }
    } else {
      pumpTimer = PUMP_SECONDS;
    }
    if (input.pressed.has("pump-once")) pumps += 1;
    if (fill !== previousFill) {
      events = addEvent(events, "tap");
      if (strokes > 0) message = "Changing the water let the air out. Pump again!";
      strokes = 0;
      hiss = false;
    }
    if (pumps > 0) {
      if (strokes >= field.maxStrokes) {
        message = `Your arms are tired: only ${field.maxStrokes} strokes on this level.`;
      } else {
        const before = pressureFor(fill, strokes);
        strokes = Math.min(field.maxStrokes, strokes + pumps);
        hiss = pressureFor(fill, strokes) <= before + 1 && strokes > 0;
        events = addEvent(events, hiss ? "whoosh" : "pop");
        message = hiss ? "Pssst! The safety valve opened: that's the most pressure allowed." : null;
      }
    }
    if (angle !== next.angle) events = addEvent(events, "tap");
    next = { ...next, fill, strokes, angle, pumpTimer, dragging, events, hiss, message };
    if (launchNow && next.launched < field.rockets) {
      if (fill <= 0) return { ...next, dragging: null, message: "No water to push out! Drag the water level up first." };
      if (strokes <= 0) return { ...next, dragging: null, message: "No air pressure yet. Pump first!" };
      const launch = launchFor(fill, strokes, angle);
      return {
        ...next,
        phase: "flying",
        dragging: null,
        message: null,
        launched: next.launched + 1,
        flight: { launch, rocket: createWaterRocket(SPEC, launch), trail: [], peak: 0, burnout: null, crashed: false },
        events: addEvent(next.events, "whoosh"),
      };
    }
    return next;
  }

  if (next.phase === "flying" && next.flight) {
    const flight = advanceFlight(field, next.flight, dt);
    let { fx, emissions } = next;
    if (flight.rocket.phase === "water") {
      // Spray from the nozzle, backwards along the flight path.
      const p = toStage(flight.rocket.x, flight.rocket.y);
      const heading = Math.atan2(-flight.rocket.vy, flight.rocket.vx);
      emissions += 1;
      fx = emitParticles(fx, { x: p.x, y: p.y, count: 6, speed: 260, direction: heading + Math.PI, spread: 0.5, life: 0.5, size: 4, colours: ["#5ab4ff", "#bfe9ff"], shape: "bubble" }, createRandom(emissions * 7919 + level));
    }
    if (flight.rocket.phase !== "landed") return { ...next, flight, fx, emissions };
    const result = judgeLanding(field, flight.rocket.x, flight.crashed);
    const p = toStage(flight.rocket.x, flight.rocket.y);
    emissions += 1;
    fx = emitParticles(fx, { x: p.x, y: p.y, count: 20, speed: 200, direction: -Math.PI / 2, spread: 2.4, life: 0.9, size: result.pad >= 0 ? 8 : 5, colours: result.pad >= 0 ? ["#ffd23f", "#ff8fb1", "#3ed6a5"] : ["#8b6a3a", "#5ab4ff"], shape: result.pad >= 0 ? "star" : "dot" }, createRandom(emissions * 104729 + level));
    return {
      ...next,
      phase: "settling",
      settle: SETTLE_SECONDS,
      flight,
      fx,
      emissions,
      last: result,
      hits: next.hits.map((hit, index) => hit || index === result.pad),
      lastFlight: { fill: next.fill, gauge: flight.launch.pressure - ATMOSPHERIC_PRESSURE, angle: next.angle, peak: flight.peak, burnoutSpeed: flight.burnout?.speed ?? 0, burnTime: flight.burnout?.time ?? 0 },
      events: addEvent(next.events, result.pad >= 0 ? "catch" : result.tree ? "bounce" : "splash"),
    };
  }

  if (next.phase === "settling") {
    const settle = next.settle - dt;
    // A fresh, empty rocket goes on the launcher; the water setting stays.
    return settle > 0 ? { ...next, settle } : { ...next, settle: 0, phase: "ready", strokes: 0, hiss: false, flight: null };
  }
  return next;
}

function verdict(state: RocketState, level: number) {
  const field = rocketFieldOf(level);
  const hits = state.hits.filter(Boolean).length;
  if (hits === field.pads.length) return { status: "won" as const, message: `Touchdown! ${state.last?.message ?? ""}`.trim() };
  if (state.phase === "ready" && state.launched >= field.rockets) return { status: "lost" as const, message: `Out of rockets. ${state.last?.message ?? ""}`.trim() };
  if (state.phase === "flying") return { status: "playing" as const, message: "Whoosh!" };
  return { status: "playing" as const, message: state.message ?? state.last?.message ?? "Drag the water level, pump, then swipe up from the launcher." };
}

// ---------- drawing ----------

function drawTree(context: CanvasRenderingContext2D, tree: Tree): void {
  const base = toStage(tree.x, 0);
  const top = toStage(tree.x, tree.height);
  const half = (tree.width / 2) * PX_PER_M;
  context.fillStyle = "#7a4a1a";
  context.fillRect(base.x - 6, top.y + half, 12, base.y - top.y - half);
  context.fillStyle = "#2f7a3a";
  context.beginPath();
  context.roundRect(base.x - half, top.y, half * 2, Math.max(half * 2, (base.y - top.y) * 0.7), half);
  context.fill();
  context.fillStyle = "#3f9c4f";
  context.beginPath();
  context.arc(base.x - half * 0.3, top.y + half * 0.7, half * 0.5, 0, 2 * Math.PI);
  context.fill();
  drawLabel(context, `${tree.height} m`, base.x, top.y - 16, "day");
}

function drawRocket(context: CanvasRenderingContext2D, x: number, y: number, heading: number, waterFill: number): void {
  context.save();
  context.translate(x, y);
  context.rotate(-heading);
  // Body along +x: nozzle at the back (left), nose cone at the front.
  context.fillStyle = "#e9f6ff";
  context.strokeStyle = "#3f7fd1";
  context.lineWidth = 2;
  context.beginPath();
  context.roundRect(-22, -8, 36, 16, 6);
  context.fill();
  context.stroke();
  if (waterFill > 0) {
    context.fillStyle = "#5ab4ff";
    context.fillRect(-21, -7, 34 * Math.min(1, waterFill), 14);
  }
  context.fillStyle = "#ff6b5a";
  context.beginPath();
  context.moveTo(14, -8);
  context.lineTo(28, 0);
  context.lineTo(14, 8);
  context.closePath();
  context.fill();
  context.beginPath();
  context.moveTo(-18, -8);
  context.lineTo(-26, -16);
  context.lineTo(-24, -8);
  context.moveTo(-18, 8);
  context.lineTo(-26, 16);
  context.lineTo(-24, 8);
  context.fill();
  context.fillStyle = "#3a3f5c";
  context.fillRect(-26, -3, 4, 6);
  context.restore();
}

function drawRocketField(context: CanvasRenderingContext2D, state: RocketState, _input: ArcadeInput, frame: { time: number; reducedMotion: boolean }, level: number): void {
  const field = rocketFieldOf(level);
  drawBackdrop(context, "day", { width: STAGE_WIDTH, height: STAGE_HEIGHT, horizon: GROUND_Y, time: frame.time, reducedMotion: frame.reducedMotion });
  context.fillStyle = "#5cb86a";
  context.fillRect(0, GROUND_Y, STAGE_WIDTH, STAGE_HEIGHT - GROUND_Y);
  context.fillStyle = "#1d2440";
  context.font = "700 12px 'DM Sans', sans-serif";
  context.textAlign = "center";
  context.textBaseline = "alphabetic";
  for (let metres = 10; metres <= 60; metres += 10) {
    const mark = toStage(metres, 0);
    context.fillRect(mark.x - 1, GROUND_Y, 2, 8);
    context.fillText(`${metres} m`, mark.x, GROUND_Y + 24);
  }
  field.pads.forEach((pad, index) => {
    const left = toStage(pad.x - pad.width / 2, 0);
    const width = pad.width * PX_PER_M;
    const hit = state.hits[index];
    context.fillStyle = hit ? "#3ed6a5" : "#ffd23f";
    context.beginPath();
    context.ellipse(left.x + width / 2, GROUND_Y + 4, width / 2, 9, 0, 0, 2 * Math.PI);
    context.fill();
    context.strokeStyle = "#1d2440";
    context.lineWidth = 2;
    context.stroke();
    context.fillStyle = "#1d2440";
    context.fillRect(left.x + width / 2 - 1, GROUND_Y - 40, 2, 40);
    context.fillStyle = hit ? "#3ed6a5" : "#ff6b5a";
    context.beginPath();
    context.moveTo(left.x + width / 2 + 1, GROUND_Y - 40);
    context.lineTo(left.x + width / 2 + 22, GROUND_Y - 33);
    context.lineTo(left.x + width / 2 + 1, GROUND_Y - 26);
    context.fill();
    drawLabel(context, hit ? "✓ landed" : `pad ${pad.x} m`, left.x + width / 2, GROUND_Y - 56, "day");
  });
  field.trees.forEach((tree) => drawTree(context, tree));

  // Trail of the current or last flight.
  const flight = state.flight;
  if (flight) {
    context.fillStyle = "rgb(29 36 64 / 40%)";
    flight.trail.forEach((point, index) => {
      if (index % 2) return;
      const p = toStage(point.x, point.y);
      context.beginPath();
      context.arc(p.x, Math.max(6, p.y), 2.5, 0, 2 * Math.PI);
      context.fill();
    });
  }

  // Launcher and rail.
  const rad = (state.angle * Math.PI) / 180;
  context.strokeStyle = "#4a5578";
  context.lineWidth = 6;
  context.lineCap = "round";
  context.beginPath();
  context.moveTo(LAUNCHER.x - 20, GROUND_Y);
  context.lineTo(LAUNCHER.x, GROUND_Y - 14);
  context.lineTo(LAUNCHER.x + 20, GROUND_Y);
  context.stroke();
  context.strokeStyle = "#8fa3c8";
  context.lineWidth = 4;
  context.beginPath();
  context.moveTo(LAUNCHER.x, GROUND_Y - 14);
  context.lineTo(LAUNCHER.x + 60 * Math.cos(rad), GROUND_Y - 14 - 60 * Math.sin(rad));
  context.stroke();
  if (state.phase === "ready") {
    drawRocket(context, LAUNCHER.x + 30 * Math.cos(rad), GROUND_Y - 14 - 30 * Math.sin(rad), rad, state.fill);
    // Aim arc and the swipe hint.
    context.setLineDash([4, 8]);
    context.strokeStyle = "rgb(29 36 64 / 50%)";
    context.lineWidth = 2;
    context.beginPath();
    context.arc(LAUNCHER.x, GROUND_Y - 14, 96, -(ANGLE_MAX * Math.PI) / 180, -(ANGLE_MIN * Math.PI) / 180);
    context.stroke();
    context.setLineDash([]);
    drawLabel(context, `${state.angle}°`, LAUNCHER.x + 112 * Math.cos(rad), GROUND_Y - 14 - 112 * Math.sin(rad), "day");
  } else if (flight) {
    const r = flight.rocket;
    const p = toStage(r.x, r.y);
    const heading = Math.hypot(r.vx, r.vy) > 1 ? Math.atan2(r.vy, r.vx) : flight.launch.angle;
    const water = Math.max(0, SPEC.bottleVolume - r.airVolume) / SPEC.bottleVolume;
    if (p.y < 8) {
      drawLabel(context, `▲ ${r.y.toFixed(0)} m up`, p.x, 22, "day");
    } else {
      drawRocket(context, p.x, p.y, heading, water);
    }
  }
  drawParticles(context, state.fx);

  // The big bottle: drag the water level.
  context.fillStyle = "rgb(255 255 255 / 75%)";
  context.strokeStyle = "#3f7fd1";
  context.lineWidth = 3;
  context.beginPath();
  context.roundRect(BOTTLE.x - BOTTLE.width / 2, BOTTLE.top - 10, BOTTLE.width, BOTTLE.bottom - BOTTLE.top + 20, 18);
  context.fill();
  context.stroke();
  context.fillStyle = "#5ab4ff";
  const waterTop = fillY(state.fill);
  context.fillRect(BOTTLE.x - BOTTLE.width / 2 + 4, waterTop, BOTTLE.width - 8, BOTTLE.bottom + 6 - waterTop);
  // Air pressure shown as dots: more strokes, more crowded air.
  const gauge = pressureFor(state.fill, state.strokes) - ATMOSPHERIC_PRESSURE;
  const dots = Math.round(4 + gauge / 25_000);
  const random = createRandom(dots * 31 + Math.round(state.fill * 100));
  context.fillStyle = "#1d2440";
  for (let i = 0; i < dots; i += 1) {
    const y = BOTTLE.top + random() * Math.max(4, waterTop - BOTTLE.top - 6);
    context.beginPath();
    context.arc(BOTTLE.x - BOTTLE.width / 2 + 8 + random() * (BOTTLE.width - 16), y, 2.2, 0, 2 * Math.PI);
    context.fill();
  }
  context.fillStyle = "#ffd23f";
  context.beginPath();
  context.roundRect(BOTTLE.x + BOTTLE.width / 2 - 2, waterTop - 9, 22, 18, 6);
  context.fill();
  drawLabel(context, `Water ${Math.round(state.fill * 100)} %`, BOTTLE.x, BOTTLE.bottom + 34, "day");

  // Pump and pressure gauge.
  const pumpTop = PUMP.y - PUMP.height / 2;
  const handle = state.phase === "ready" && !frame.reducedMotion ? Math.abs(Math.sin(state.strokes * 1.7)) * 16 : 0;
  context.fillStyle = "#ff6b5a";
  context.beginPath();
  context.roundRect(PUMP.x - 12, pumpTop + 20, 24, PUMP.height - 20, 6);
  context.fill();
  context.fillStyle = "#3a3f5c";
  context.fillRect(PUMP.x - 2, pumpTop + 4 + handle, 4, 18);
  context.fillRect(PUMP.x - 26, pumpTop + handle, 52, 8);
  context.fillRect(PUMP.x - 30, GROUND_Y - 4, 60, 6);
  context.strokeStyle = "#3a3f5c";
  context.lineWidth = 3;
  context.beginPath();
  context.moveTo(PUMP.x - 12, GROUND_Y - 12);
  context.quadraticCurveTo(PUMP.x - 60, GROUND_Y - 4, LAUNCHER.x + 10, GROUND_Y - 10);
  context.stroke();
  const dial = { x: PUMP.x + 60, y: PUMP.y - 30 };
  context.fillStyle = "#ffffff";
  context.beginPath();
  context.arc(dial.x, dial.y, 26, 0, 2 * Math.PI);
  context.fill();
  context.strokeStyle = "#1d2440";
  context.stroke();
  const needle = Math.PI * 0.75 + (gauge / VALVE_GAUGE) * Math.PI * 1.5;
  context.strokeStyle = gauge >= VALVE_GAUGE - 1 ? "#e2463b" : "#1d2440";
  context.beginPath();
  context.moveTo(dial.x, dial.y);
  context.lineTo(dial.x + 20 * Math.cos(needle), dial.y + 20 * Math.sin(needle));
  context.stroke();
  drawLabel(context, `${(gauge / 100_000).toFixed(1)} bar · ${state.strokes}/${field.maxStrokes} pumps`, dial.x + 10, dial.y - 46, "day");
  if (state.hiss) drawLabel(context, "Pssst! valve open", dial.x + 10, dial.y + 46, "day");

  const text = verdict(state, level).message;
  if (state.phase !== "flying") drawWrappedLabel(context, text, 560, 120, "day", 62);
  drawArt(context, characterPicture("bubbles", state.last?.pad !== undefined && state.last.pad >= 0 ? "happy" : state.last ? "oops" : "idle"), 900, 120, 80);
}

export const waterRocketClub: ArcadeGameDefinition<RocketState> = {
  id: "water-rocket-club",
  title: "Water Rocket Club",
  worldId: "fluids",
  host: "bubbles",
  theme: "day",
  music: "sunny",
  howToPlay: "Drag the water level in the big bottle, hold Pump (or tap the pump) to push air in, then swipe up from the launcher and let go to launch. Keys: W and S water, hold U to pump, Left and Right aim, Space launches.",
  levels: ROCKET_FIELDS.map((field) => ({ id: field.id, title: field.title, goal: field.goal })),
  actions: [
    { id: "more-water", label: "More water", keys: ["w", "W", "ArrowUp"] },
    { id: "less-water", label: "Less water", keys: ["s", "S", "ArrowDown"] },
    { id: "pump", label: "Pump", keys: ["u", "U"], hold: true, touchButton: true },
    { id: "pump-once", label: "One pump", keys: ["o", "O"] },
    { id: "flatter", label: "Flatter", keys: ["ArrowRight", "d", "D"] },
    { id: "steeper", label: "Steeper", keys: ["ArrowLeft", "a", "A"] },
    { id: "launch", label: "Launch!", keys: [" ", "Enter"], touchButton: true },
  ],
  guess: {
    prompt: "How full should the bottle be for the longest flight? Tap that height on the big bottle.",
    start: { x: BOTTLE.x, y: fillY(0.5) },
    goodWithin: 24,
    answer: (_state, level) => ({ x: BOTTLE.x, y: fillY(bestFill(level)) }),
  },
  timing: { fixedTimeStepSeconds: 1 / 60 },
  create: createRocketField,
  step: stepRocketField,
  verdict,
  stars: (state, level, goodGuess) => {
    const spare = state.launched - rocketFieldOf(level).pads.length;
    return Math.min(3, (spare <= 0 ? 2 : 1) + (goodGuess ? 1 : 0)) as 1 | 2 | 3;
  },
  hud: (state, level) => {
    const field = rocketFieldOf(level);
    return {
      lives: field.rockets - state.launched,
      maxLives: field.rockets,
      goal: field.pads.length > 1 ? { done: state.hits.filter(Boolean).length, total: field.pads.length, label: "Pads" } : undefined,
      meter: { label: "Air pressure", value: (pressureFor(state.fill, state.strokes) - ATMOSPHERIC_PRESSURE) / VALVE_GAUGE, text: `${((pressureFor(state.fill, state.strokes) - ATMOSPHERIC_PRESSURE) / 100_000).toFixed(1)} bar` },
    };
  },
  draw: drawRocketField,
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const field = rocketFieldOf(level);
    const pads = field.pads.map((pad, index) => `a pad ${pad.x} metres away${state.hits[index] ? " (landed on)" : ""}`).join(" and ");
    const trees = field.trees.map((tree) => `a ${tree.height} metre tree at ${tree.x} metres`).join(", ");
    const gauge = (pressureFor(state.fill, state.strokes) - ATMOSPHERIC_PRESSURE) / 100_000;
    return `Bottle ${Math.round(state.fill * 100)} percent water, ${gauge.toFixed(1)} bar of air after ${state.strokes} pumps. Launch angle ${state.angle} degrees. There is ${pads}${trees ? ` and ${trees}` : ""}. ${field.rockets - state.launched} rockets left.`;
  },
  science: {
    idea: "The squashed air pushes the water out of the bottle very fast. Pushing the water backwards pushes the rocket forwards: Newton's third law. Too little water and there is hardly anything to throw; too much and there isn't enough air to push it all out, and the rocket is heavy. The best is about a third full.",
    formula: "Pumping: P = P_atm (V_air + n V_stroke) / V_air.  Water speed u = √(2 ΔP / ρ).  Thrust T = 2 A ΔP.  Then a projectile with air drag.",
    explain: (state, level) => {
      const field = rocketFieldOf(level);
      const items = [
        { label: "Bottle", value: `2 L, nozzle 21.5 mm, empty rocket ${SPEC.dryMass * 1000} g` },
        { label: "Water now", value: `${Math.round(state.fill * 100)} % (${(state.fill * 2).toFixed(1)} L, ${(state.fill * 2).toFixed(1)} kg)` },
        { label: "Air pressure now", value: `${((pressureFor(state.fill, state.strokes) - ATMOSPHERIC_PRESSURE) / 100_000).toFixed(2)} bar above outside (valve at ${VALVE_GAUGE / 100_000} bar)` },
        { label: "Best fill on this level", value: `about ${Math.round(bestFill(level) * 100)} % with ${field.maxStrokes} pumps at 45°` },
      ];
      if (state.lastFlight) {
        const last = state.lastFlight;
        items.push(
          { label: "Last launch", value: `${Math.round(last.fill * 100)} % water, ${(last.gauge / 100_000).toFixed(1)} bar, ${last.angle}°` },
          { label: "Starting thrust", value: `${(2 * ((Math.PI * SPEC.nozzleDiameter ** 2) / 4) * last.gauge).toFixed(0)} N` },
          { label: "Water ran out after", value: `${(last.burnTime * 1000).toFixed(0)} ms at ${last.burnoutSpeed.toFixed(1)} m/s` },
          { label: "Highest point", value: `${last.peak.toFixed(1)} m` },
        );
      }
      if (state.last) items.push({ label: "Landed at", value: `${state.last.x.toFixed(1)} m` });
      return items;
    },
    assumptions: "Pumping is slow, so the air cools back to outside temperature (isothermal); the push is fast, so the air expands without time to warm (adiabatic, γ = 1.4). The water flow uses Bernoulli's equation with the nozzle much narrower than the bottle. Left out: the short puff of air after the water runs out (a few per cent more range), the launch tube, wind, and the rocket's own speed-up pressing on the water. Drag uses C_d = 0.4 on a 10 cm wide bottle. 1 m on the field is 13 px; the flight plays at real speed.",
  },
};
