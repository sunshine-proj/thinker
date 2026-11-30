import { drawBackdrop, drawLabel, drawParticles } from "../../game-engine/arcade/art/backdrop";
import { createRandom, emitParticles, stepParticles, type Particle } from "../../game-engine/arcade/art/motion";
import { STAGE_HEIGHT, STAGE_WIDTH, type ArcadeGameDefinition, type ArcadeInput } from "../../game-engine/arcade/arcadeTypes";
import type { SoundEffect } from "../../services/audio/arcadeAudio";
import { calculateTrackMagnetEnergy, calculateTrackMagnetForce, type TrackMagnetMode } from "../../physics/electromagnetism";

/**
 * Maglev Dash (ROADMAP task 180). Electromagnets under the track pull (unlike poles) or push
 * (like poles) on the train's magnet, with a force that falls off as 1/d⁴
 * (src/physics/electromagnetism/magnetForce.ts). Magnets left alone cannot speed the train
 * up overall: a magnetic pull gives back on the way out what it gave on the way in. Pull while
 * the train comes towards a magnet and push once it has passed, as a real linear motor does,
 * and the train gains energy at every magnet. Eddy currents in the guideway act as drag.
 *
 * World units: metres along the track; a model train of about a kilogram.
 */

export const TRACK_LENGTH = 24;
export const MAGNET_SPACING = 2;
export const MAGNETS: readonly number[] = Object.freeze(Array.from({ length: 11 }, (_, index) => 2 + index * MAGNET_SPACING));
export const TRACK_MOMENT = 150;
export const TRAIN_MOMENT = 30;
export const GAP = 0.1;
/** Eddy-current and air drag, N per m/s. */
export const DRAG = 0.6;
const STOPPED_SPEED = 0.05;
const STOP_HOLD_SECONDS = 0.8;
const CRASH_SPEED = 0.5;

const PX_PER_M = 37;
const ORIGIN_X = 36;
const RAIL_Y = 330;

export interface Route {
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  readonly mass: number;
  readonly start: number;
  readonly startSpeed: number;
  readonly stops: readonly number[];
  /** Half-width of each platform, m. */
  readonly platform: number;
  readonly timeLimit: number;
}

export const ROUTES: readonly Route[] = Object.freeze([
  { id: "first-station", title: "First station", goal: "Pull as the train comes to a magnet, push once it passes. Stop at the station!", mass: 1, start: 1.7, startSpeed: 0, stops: [10], platform: 0.6, timeLimit: 40 },
  { id: "far-station", title: "Far station", goal: "A station at the far end of the line.", mass: 1, start: 1.7, startSpeed: 0, stops: [20], platform: 0.6, timeLimit: 45 },
  { id: "coming-in-fast", title: "Coming in fast", goal: "The train is already speeding. Brake: push as it comes, pull as it leaves.", mass: 1, start: 0.8, startSpeed: 1.6, stops: [8], platform: 0.6, timeLimit: 30 },
  { id: "two-stops", title: "Two stops", goal: "Stop at both stations, in order.", mass: 1, start: 1.7, startSpeed: 0, stops: [8, 18], platform: 0.6, timeLimit: 60 },
  { id: "heavy-cargo", title: "Heavy cargo", goal: "A heavier train speeds up more slowly.", mass: 2.5, start: 1.7, startSpeed: 0, stops: [14], platform: 0.6, timeLimit: 60 },
  { id: "short-platform", title: "Short platform", goal: "A tiny platform. Stop right over its magnet.", mass: 1, start: 1.7, startSpeed: 0, stops: [16], platform: 0.25, timeLimit: 45 },
  { id: "express", title: "Express", goal: "The express must reach the end of the line in time.", mass: 1, start: 1.7, startSpeed: 0, stops: [22], platform: 0.6, timeLimit: 40 },
  { id: "round-trip", title: "Round trip", goal: "Out to the far station, then back to the first one.", mass: 1, start: 1.7, startSpeed: 0, stops: [20, 6], platform: 0.6, timeLimit: 80 },
]);

export interface MaglevState {
  readonly x: number;
  readonly v: number;
  readonly mode: TrackMagnetMode;
  readonly stop: number;
  readonly still: number;
  readonly overshoots: number;
  readonly time: number;
  readonly crashed: boolean;
  readonly peak: number;
  readonly sparks: readonly Particle[];
  readonly emissions: number;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
  readonly message: string;
}

const routeOf = (level: number): Route => ROUTES[Math.min(ROUTES.length - 1, Math.max(0, level))] as Route;

/** Total force along the track from every magnet in `mode`, plus drag. */
export function trackForce(x: number, v: number, mode: TrackMagnetMode): number {
  let force = -DRAG * v;
  for (const magnet of MAGNETS) {
    if (Math.abs(x - magnet) < 1.5) force += calculateTrackMagnetForce(TRACK_MOMENT, TRAIN_MOMENT, x - magnet, GAP, mode);
  }
  return force;
}

export function nearestMagnet(x: number): number {
  return MAGNETS.reduce((best, magnet) => (Math.abs(magnet - x) < Math.abs(best - x) ? magnet : best), MAGNETS[0] as number);
}

/** Magnetic energy the train has at x in this mode, J (for the science panel). */
export function magnetEnergy(x: number, mode: TrackMagnetMode): number {
  return calculateTrackMagnetEnergy(TRACK_MOMENT, TRAIN_MOMENT, x - nearestMagnet(x), GAP, mode);
}

export function createRoute(level: number): MaglevState {
  const route = routeOf(level);
  return { x: route.start, v: route.startSpeed, mode: "off", stop: 0, still: 0, overshoots: 0, time: 0, crashed: false, peak: route.startSpeed, sparks: [], emissions: 0, events: [], message: "Hold Pull or Push to switch the track magnets." };
}

function addEvent(state: MaglevState, effect: SoundEffect): MaglevState["events"] {
  const id = (state.events[state.events.length - 1]?.id ?? 0) + 1;
  return [...state.events, { id, effect }].slice(-6);
}

export function stepRoute(state: MaglevState, input: ArcadeInput, dt: number, level: number): MaglevState {
  const route = routeOf(level);
  const mode: TrackMagnetMode = input.held.has("pull") ? "attract" : input.held.has("push") ? "repel" : "off";
  // RK4 for m x'' = F(x, v).
  const acceleration = (x: number, v: number) => trackForce(x, v, mode) / route.mass;
  const k1x = state.v;
  const k1v = acceleration(state.x, state.v);
  const k2x = state.v + (dt / 2) * k1v;
  const k2v = acceleration(state.x + (dt / 2) * k1x, k2x);
  const k3x = state.v + (dt / 2) * k2v;
  const k3v = acceleration(state.x + (dt / 2) * k2x, k3x);
  const k4x = state.v + dt * k3v;
  const k4v = acceleration(state.x + dt * k3x, k4x);
  let x = state.x + (dt / 6) * (k1x + 2 * k2x + 2 * k3x + k4x);
  let v = state.v + (dt / 6) * (k1v + 2 * k2v + 2 * k3v + k4v);
  let next: MaglevState = { ...state, x, v, mode, time: state.time + dt, peak: Math.max(state.peak, Math.abs(v)), sparks: stepParticles(state.sparks, dt, 0, 2) };
  if (mode !== state.mode && mode !== "off") {
    next = { ...next, events: addEvent(next, "tap") };
  }

  // Buffers at both ends of the line.
  if (x < 0.3 || x > TRACK_LENGTH - 0.3) {
    const crashed = Math.abs(v) > CRASH_SPEED;
    x = Math.min(TRACK_LENGTH - 0.3, Math.max(0.3, x));
    v = 0;
    next = { ...next, x, v, crashed: next.crashed || crashed, message: crashed ? "Crash! The train hit the buffers too fast." : "The train rests against the buffers." };
  }

  const target = route.stops[next.stop];
  if (target === undefined) {
    return next;
  }
  const inside = Math.abs(next.x - target) <= route.platform;
  // Leaving the far side of the platform, moving away from the stop, is an overshoot.
  const edge = route.platform + 0.4;
  const leaving = Math.abs(state.x - target) < edge && Math.abs(next.x - target) >= edge && Math.sign(next.v) === Math.sign(next.x - target);
  const fromInside = Math.sign(state.x - target) !== Math.sign(next.x - target) || Math.abs(state.x - target) < route.platform;
  if (leaving && fromInside) {
    next = { ...next, overshoots: next.overshoots + 1, message: "Too fast to stop! Brake: push as the train comes, pull as it leaves." };
  }
  const still = inside && Math.abs(next.v) < STOPPED_SPEED ? next.still + dt : 0;
  if (still >= STOP_HOLD_SECONDS) {
    const emissions = next.emissions + 1;
    const at = ORIGIN_X + target * PX_PER_M;
    return {
      ...next,
      stop: next.stop + 1,
      still: 0,
      message: next.stop + 1 < route.stops.length ? "Station stop! On to the next one." : "Perfect stop at the station!",
      sparks: emitParticles(next.sparks, { x: at, y: RAIL_Y - 60, count: 24, speed: 160, life: 1, size: 5, colours: ["#ffd23f", "#3ed6a5", "#ffffff"], shape: "star" }, createRandom(emissions * 7919)),
      emissions,
      events: addEvent(next, "star"),
    };
  }
  return { ...next, still };
}

function verdict(state: MaglevState, level: number) {
  const route = routeOf(level);
  if (state.stop >= route.stops.length) {
    return { status: "won" as const, message: `All stations reached in ${state.time.toFixed(0)} s, top speed ${state.peak.toFixed(1)} m/s.` };
  }
  if (state.crashed) {
    return { status: "lost" as const, message: "Crash into the buffers! Brake earlier next time." };
  }
  if (state.time >= route.timeLimit) {
    return { status: "lost" as const, message: "Out of time. Speed up by pulling towards each magnet and pushing away from it." };
  }
  return { status: "playing" as const, message: state.message };
}

// ---------- drawing ----------

const toX = (x: number) => ORIGIN_X + x * PX_PER_M;

function drawRoute(context: CanvasRenderingContext2D, state: MaglevState, _input: ArcadeInput, frame: { time: number; reducedMotion: boolean }, level: number): void {
  const route = routeOf(level);
  drawBackdrop(context, "night", { width: STAGE_WIDTH, height: STAGE_HEIGHT, horizon: RAIL_Y + 40, time: frame.time, reducedMotion: frame.reducedMotion, scroll: frame.reducedMotion ? 0 : state.x * 20 });
  // City lights in the distance.
  for (let i = 0; i < 24; i += 1) {
    const x = (i * 43 + 17) % STAGE_WIDTH;
    const height = 40 + ((i * 37) % 70);
    context.fillStyle = "#1f2152";
    context.fillRect(x, RAIL_Y + 40 - height - 40, 34, height);
    context.fillStyle = "rgb(255 242 179 / 50%)";
    for (let w = 0; w < height - 10; w += 14) context.fillRect(x + 6, RAIL_Y - height + w, 6, 6);
  }
  context.fillStyle = "#151638";
  context.fillRect(0, RAIL_Y + 40, STAGE_WIDTH, STAGE_HEIGHT - RAIL_Y - 40);
  // Guideway.
  context.fillStyle = "#4a5578";
  context.fillRect(toX(0), RAIL_Y + 10, TRACK_LENGTH * PX_PER_M, 18);
  for (const end of [0, TRACK_LENGTH]) {
    context.fillStyle = "#e2463b";
    context.fillRect(toX(end) - 6, RAIL_Y - 30, 12, 40);
  }
  // Stations.
  route.stops.forEach((stop, index) => {
    const done = index < state.stop;
    const next = index === state.stop;
    context.fillStyle = done ? "#3ed6a5" : next ? "#ffd23f" : "#8fa3c8";
    context.fillRect(toX(stop - route.platform), RAIL_Y + 30, route.platform * 2 * PX_PER_M, 10);
    drawLabel(context, `${done ? "✓ " : ""}Station ${index + 1}`, toX(stop), RAIL_Y + 66, "night");
  });
  // Track magnets: N or S shown, glowing when switched on.
  for (const magnet of MAGNETS) {
    const near = Math.abs(magnet - state.x) < 1;
    context.fillStyle = state.mode === "off" ? "#2a2b66" : state.mode === "attract" ? "#3f7fd1" : "#e2463b";
    context.beginPath();
    context.roundRect(toX(magnet) - 14, RAIL_Y + 6, 28, 20, 5);
    context.fill();
    context.fillStyle = "#ffffff";
    context.font = "800 13px 'DM Sans', sans-serif";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(state.mode === "off" ? "·" : state.mode === "attract" ? "N" : "S", toX(magnet), RAIL_Y + 17);
    if (near && state.mode !== "off" && !frame.reducedMotion) {
      context.strokeStyle = state.mode === "attract" ? "rgb(90 180 255 / 70%)" : "rgb(255 107 90 / 70%)";
      context.lineWidth = 2;
      for (let r = 10; r < 40; r += 10) {
        context.beginPath();
        context.arc(toX(magnet), RAIL_Y + 6, r + ((frame.time * 30) % 10), Math.PI, 2 * Math.PI);
        context.stroke();
      }
    }
  }
  // The train: a sleek pod with its magnet's south pole facing down.
  const tx = toX(state.x);
  context.fillStyle = "#e9f3ff";
  context.beginPath();
  context.moveTo(tx - 46, RAIL_Y);
  context.lineTo(tx + 30, RAIL_Y);
  context.quadraticCurveTo(tx + 56, RAIL_Y - 4, tx + 50, RAIL_Y - 22);
  context.quadraticCurveTo(tx + 30, RAIL_Y - 44, tx - 40, RAIL_Y - 44);
  context.quadraticCurveTo(tx - 52, RAIL_Y - 40, tx - 46, RAIL_Y);
  context.fill();
  context.fillStyle = "#3f7fd1";
  context.fillRect(tx - 38, RAIL_Y - 34, 64, 12);
  context.fillStyle = "#e2463b";
  context.fillRect(tx - 8, RAIL_Y - 6, 16, 8);
  context.fillStyle = "#1d2440";
  context.font = "800 10px 'DM Sans', sans-serif";
  context.fillText("S", tx, RAIL_Y - 2);
  if (!frame.reducedMotion && Math.abs(state.v) > 0.8) {
    context.strokeStyle = "rgb(233 243 255 / 50%)";
    context.lineWidth = 2;
    for (let i = 0; i < 3; i += 1) {
      const back = tx - Math.sign(state.v) * (56 + i * 14);
      context.beginPath();
      context.moveTo(back, RAIL_Y - 12 - i * 9);
      context.lineTo(back - Math.sign(state.v) * 20, RAIL_Y - 12 - i * 9);
      context.stroke();
    }
  }
  drawParticles(context, state.sparks);
  drawLabel(context, `${Math.abs(state.v).toFixed(2)} m/s`, tx, RAIL_Y - 64, "night");
}

export const maglevDash: ArcadeGameDefinition<MaglevState> = {
  id: "maglev-dash",
  title: "Maglev Dash",
  worldId: "electromagnetism",
  host: "pip",
  theme: "night",
  music: "night",
  howToPlay: "Hold Pull to make every track magnet attract the train, or Push to make them repel it. Pull as the train comes towards a magnet, push once it has passed. Keys: hold Z (or Down) to pull, X (or Up) to push.",
  levels: ROUTES.map((route) => ({ id: route.id, title: route.title, goal: route.goal })),
  actions: [
    { id: "pull", label: "Pull", keys: ["z", "ArrowDown"], hold: true, touchButton: true },
    { id: "push", label: "Push", keys: ["x", "ArrowUp"], hold: true, touchButton: true },
  ],
  timing: { fixedTimeStepSeconds: 1 / 240 },
  create: createRoute,
  step: stepRoute,
  verdict,
  stars: (state) => (state.overshoots === 0 ? 3 : state.overshoots === 1 ? 2 : 1),
  hud: (state, level) => {
    const route = routeOf(level);
    return {
      goal: { done: state.stop, total: route.stops.length, label: "Stations" },
      meter: { label: "Time", value: Math.max(0, 1 - state.time / route.timeLimit), text: `${Math.max(0, route.timeLimit - state.time).toFixed(0)} s` },
    };
  },
  draw: drawRoute,
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const route = routeOf(level);
    const target = route.stops[state.stop];
    const magnet = nearestMagnet(state.x);
    return `The train is at ${state.x.toFixed(1)} m moving ${state.v >= 0 ? "right" : "left"} at ${Math.abs(state.v).toFixed(2)} m/s, ${Math.abs(state.x - magnet).toFixed(1)} m ${state.x < magnet ? "before" : "past"} a magnet. The magnets are ${state.mode === "off" ? "off" : state.mode === "attract" ? "pulling" : "pushing"}. ${target === undefined ? "All stations done." : `The next station is at ${target} m.`}`;
  },
  science: {
    idea: "Unlike poles attract and like poles push apart, and the force gets weaker very fast with distance. A magnet that only pulls gives the train speed on the way in and takes it back on the way out. Switch from pull to push as the train passes, and it gains speed at every magnet.",
    formula: "Force between facing magnets F = 3 μ₀ m₁ m₂ / (2π d⁴): twice as far, 16 times weaker.  Energy gained per magnet (pull, then push) = 2 μ₀ m₁ m₂ / (2π h³).",
    explain: (state, level) => {
      const route = routeOf(level);
      const gain = 2 * Math.abs(magnetEnergy(MAGNETS[0] as number, "attract"));
      return [
        { label: "Train mass", value: `${route.mass} kg` },
        { label: "Speed now", value: `${Math.abs(state.v).toFixed(2)} m/s` },
        { label: "Force right over a magnet's edge", value: `${Math.abs(trackForce(nearestMagnet(state.x) + 0.1, 0, "attract")).toFixed(1)} N` },
        { label: "Same force 0.4 m away", value: `${Math.abs(trackForce(nearestMagnet(state.x) + 0.4, 0, "attract")).toFixed(2)} N` },
        { label: "Energy gained per magnet", value: `${gain.toFixed(2)} J` },
        { label: "Top speed so far", value: `${state.peak.toFixed(2)} m/s` },
      ];
    },
    assumptions: "The train's magnet and each track magnet are treated as small dipoles facing each other across a 10 cm gap, so the force falls off as 1/d⁴. All track magnets switch together. Eddy currents and air give a drag of 0.6 N per m/s. The train floats, so there is no rolling friction, and it counts as stopped below 5 cm/s.",
  },
};
