import { drawBackdrop, drawLabel, drawParticles, drawWrappedLabel } from "../../game-engine/arcade/art/backdrop";
import { createRandom, emitParticles, stepParticles, type Particle } from "../../game-engine/arcade/art/motion";
import { drawArt } from "../../game-engine/arcade/art/shapes";
import { POINTER_DOWN, POINTER_UP, STAGE_HEIGHT, STAGE_WIDTH, type ArcadeFrame, type ArcadeGameDefinition, type ArcadeInput } from "../../game-engine/arcade/arcadeTypes";
import { characterPicture } from "../../game-engine/arcade/cast";
import type { SoundEffect } from "../../services/audio/arcadeAudio";
import { calculateSatelliteEnergy, predictLaunch, stepSatellite, type SatelliteState } from "../../physics/astronomy";

/**
 * Satellite Juggler (ROADMAP task 195). Nova's space station circles a small planet. Drag from the station to
 * give each satellite its speed and direction, then let go. Gravity alone decides the rest
 * (src/physics/astronomy/satelliteLaunch.ts): the station's own speed, √(μ/r), keeps a satellite on a circle;
 * a little faster makes an ellipse that rises on the far side, a little slower one that dips; too slow and it
 * falls into the air; √2 times the circle speed and it escapes for ever.
 *
 * Game units: stage pixels and seconds. The planet, the station's orbit and the satellites are drawn to the same
 * scale, except the satellites, which are drawn far bigger than they would be.
 */

const DEG = Math.PI / 180;
export const CENTRE = Object.freeze({ x: 480, y: 288 });
export const PLANET_RADIUS = 62;
/** Top of the atmosphere: lower than this and a satellite burns up. */
export const CRASH_RADIUS = 78;
/** Edge of the station's radio range. */
export const RANGE_RADIUS = 234;
export const STATION_RADIUS = 140;
/** μ = GM for a 16-second station orbit. */
export const STATION_PERIOD = 16;
export const MU = (4 * Math.PI ** 2 * STATION_RADIUS ** 3) / STATION_PERIOD ** 2;
export const CIRCLE_SPEED = Math.sqrt(MU / STATION_RADIUS);
export const ESCAPE_SPEED = Math.SQRT2 * CIRCLE_SPEED;
export const MAX_SPEED = 100;
/** Stage pixels of arrow per unit of launch speed. */
export const ARROW_SCALE = 2;
/** The arrow snaps to straight ahead within this angle. */
const SNAP = 3 * DEG;

export interface Belt {
  readonly inner: number;
  readonly outer: number;
}

export interface JugglerLevel {
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  readonly kind: "orbit" | "escape";
  readonly target: number;
  readonly satellites: number;
  readonly start: { readonly angle: number; readonly speed: number };
  readonly belts?: readonly Belt[];
  /** The orbit must climb to (high) or dip down to (low) this ring. */
  readonly reach?: { readonly radius: number; readonly side: "high" | "low"; readonly name: string };
  /** Most eccentricity allowed, for "perfect circle" orders. */
  readonly maxEccentricity?: number;
  /** Escape levels: the probe must leave through this arc (degrees, anticlockwise from the right). */
  readonly arc?: { readonly from: number; readonly to: number };
}

export const JUGGLER_LEVELS: readonly JugglerLevel[] = Object.freeze([
  { id: "first-orbit", title: "First orbit", goal: "Drag to stretch the arrow from the station, and let go. Get one satellite all the way round the planet!", kind: "orbit", target: 1, satellites: 3, start: { angle: 0, speed: 35 } },
  { id: "not-too-fast", title: "Not too fast", goal: "Too fast and a satellite flies off for ever. Find a speed in between.", kind: "orbit", target: 1, satellites: 3, start: { angle: 0, speed: 88 } },
  { id: "juggle-three", title: "Juggle three", goal: "Keep three satellites circling at once.", kind: "orbit", target: 3, satellites: 5, start: { angle: 0, speed: 40 } },
  { id: "perfect-circle", title: "Perfect circle", goal: "The map-maker satellite needs a perfect circle: the same height all the way round.", kind: "orbit", target: 1, satellites: 4, start: { angle: 0, speed: 45 }, maxEccentricity: 0.08 },
  { id: "low-dip", title: "Low dip", goal: "Dip down to the low ring to photograph the clouds, without falling into the air.", kind: "orbit", target: 1, satellites: 4, start: { angle: 0, speed: 58 }, reach: { radius: 95, side: "low", name: "Low ring" } },
  { id: "high-ring", title: "High ring", goal: "Climb up to the high ring on the far side of the planet, but stay in radio range.", kind: "orbit", target: 1, satellites: 4, start: { angle: 0, speed: 52 }, reach: { radius: 195, side: "high", name: "High ring" } },
  { id: "junk-below", title: "Junk below", goal: "A belt of space junk circles below the station. Put two satellites in orbits that never dip into it.", kind: "orbit", target: 2, satellites: 4, start: { angle: 0, speed: 45 }, belts: [{ inner: 100, outer: 112 }] },
  { id: "break-free", title: "Break free", goal: "Send a probe away for ever: faster than escape speed!", kind: "escape", target: 1, satellites: 3, start: { angle: 0, speed: 60 } },
  { id: "comet-chase", title: "Comet chase", goal: "Escape towards the comet on the right. The path bends as it leaves, so wait for the station to reach a good spot!", kind: "escape", target: 1, satellites: 4, start: { angle: 0, speed: 70 }, arc: { from: -35, to: 35 } },
  { id: "grand-juggle", title: "Grand juggle", goal: "Junk above and below! Keep four satellites circling between the belts.", kind: "orbit", target: 4, satellites: 6, start: { angle: 0, speed: 45 }, belts: [{ inner: 100, outer: 112 }, { inner: 186, outer: 200 }] },
]);

export const jugglerLevelOf = (level: number): JugglerLevel => JUGGLER_LEVELS[Math.min(JUGGLER_LEVELS.length - 1, Math.max(0, level))] as JugglerLevel;

export type SatelliteStatus = "first-turn" | "counted" | "circling";

export interface Satellite extends SatelliteState {
  readonly id: number;
  readonly status: SatelliteStatus;
  /** Angle travelled round the planet so far, radians (signed). */
  readonly turned: number;
  readonly lastAngle: number;
  readonly rMin: number;
  readonly rMax: number;
  readonly trail: readonly { readonly x: number; readonly y: number }[];
}

export interface Aim {
  /** Direction relative to the station's own motion (radians, anticlockwise). */
  readonly angle: number;
  readonly speed: number;
}

export interface JugglerState {
  readonly time: number;
  readonly aim: Aim;
  readonly aiming: boolean;
  readonly held: number;
  readonly launches: number;
  readonly satellites: readonly Satellite[];
  readonly counted: number;
  readonly crashed: number;
  readonly lastLaunch: (SatelliteState & { readonly speed: number }) | null;
  readonly message: string;
  readonly fx: readonly Particle[];
  readonly emissions: number;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

/** The station at time t: position and velocity (anticlockwise circular orbit, starting at the top). */
export function stationAt(time: number): SatelliteState & { readonly angle: number } {
  const angle = Math.PI / 2 + (2 * Math.PI * time) / STATION_PERIOD;
  return { angle, x: STATION_RADIUS * Math.cos(angle), y: STATION_RADIUS * Math.sin(angle), vx: -CIRCLE_SPEED * Math.sin(angle), vy: CIRCLE_SPEED * Math.cos(angle) };
}

/** Launch velocity for an aim at time t. */
export function launchState(time: number, aim: Aim): SatelliteState {
  const station = stationAt(time);
  const direction = station.angle + Math.PI / 2 + aim.angle;
  return { x: station.x, y: station.y, vx: aim.speed * Math.cos(direction), vy: aim.speed * Math.sin(direction) };
}

export const toStage = (x: number, y: number) => ({ x: CENTRE.x + x, y: CENTRE.y - y });
const fromStage = (x: number, y: number) => ({ x: x - CENTRE.x, y: CENTRE.y - y });
/** Where the arrow tip is drawn for an aim at time t (stage px). */
export function arrowTip(time: number, aim: Aim) {
  const station = stationAt(time);
  const direction = station.angle + Math.PI / 2 + aim.angle;
  return toStage(station.x + ARROW_SCALE * aim.speed * Math.cos(direction), station.y + ARROW_SCALE * aim.speed * Math.sin(direction));
}

const wrapPi = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

export function createJuggler(level: number): JugglerState {
  const entry = jugglerLevelOf(level);
  return { time: 0, aim: entry.start, aiming: false, held: 0, launches: 0, satellites: [], counted: 0, crashed: 0, lastLaunch: null, message: entry.goal, fx: [], emissions: 0, events: [] };
}

function addEvent(events: JugglerState["events"], effect: SoundEffect): JugglerState["events"] {
  const id = (events[events.length - 1]?.id ?? 0) + 1;
  return [...events, { id, effect }].slice(-8);
}

/** Why a satellite that went once round does or doesn't fill the order (null: it counts). */
export function orbitProblem(level: number, satellite: Pick<Satellite, "rMin" | "rMax">): string | null {
  const entry = jugglerLevelOf(level);
  if (entry.kind === "escape") return "It's going round and round. A probe has to escape: give it more speed!";
  if (entry.reach?.side === "high" && satellite.rMax < entry.reach.radius) return "Circling, but it never climbed to the high ring. A bit faster makes the far side rise.";
  if (entry.reach?.side === "low" && satellite.rMin > entry.reach.radius) return "Circling, but it never dipped to the low ring. A bit slower makes the far side sink.";
  const eccentricity = (satellite.rMax - satellite.rMin) / (satellite.rMax + satellite.rMin);
  if (entry.maxEccentricity !== undefined && eccentricity > entry.maxEccentricity) return `Circling, but it's an oval, not a circle (stretch ${eccentricity.toFixed(2)}). Match the station's speed, straight ahead.`;
  return null;
}

const inBelt = (level: number, r: number) => (jugglerLevelOf(level).belts ?? []).some((belt) => r >= belt.inner && r <= belt.outer);
const inArc = (arc: NonNullable<JugglerLevel["arc"]>, angle: number) => {
  const degrees = wrapPi(angle) / DEG;
  return degrees >= arc.from && degrees <= arc.to;
};

export function stepJuggler(state: JugglerState, input: ArcadeInput, dt: number, level: number): JugglerState {
  const entry = jugglerLevelOf(level);
  let { aim, aiming, held, launches, counted, crashed, lastLaunch, message, events, fx, emissions } = state;
  const time = state.time + dt;
  const playing = counted < entry.target;

  // Aiming: hold keys turn and speed up the arrow, faster the longer they're held.
  const turn = (input.held.has("turn-left") ? 1 : 0) - (input.held.has("turn-right") ? 1 : 0);
  const push = (input.held.has("faster") ? 1 : 0) - (input.held.has("slower") ? 1 : 0);
  held = turn !== 0 || push !== 0 ? held + dt : 0;
  const ramp = 0.25 + Math.min(1, held);
  if (turn !== 0 || push !== 0) {
    aim = { angle: wrapPi(aim.angle + turn * ramp * 40 * DEG * dt), speed: Math.min(MAX_SPEED, Math.max(5, aim.speed + push * ramp * 14 * dt)) };
  }
  const pointer = input.pointer;
  const station = stationAt(time);
  let launch = input.pressed.has("launch");
  // A drag can start anywhere: the arrow always runs from the (moving) station to the finger.
  if (input.pressed.has(POINTER_DOWN) && pointer) aiming = true;
  if (aiming && pointer) {
    const at = fromStage(pointer.x, pointer.y);
    const dx = at.x - station.x;
    const dy = at.y - station.y;
    const length = Math.hypot(dx, dy);
    if (length >= 20) {
      let angle = wrapPi(Math.atan2(dy, dx) - (station.angle + Math.PI / 2));
      if (Math.abs(angle) < SNAP) angle = 0;
      aim = { angle, speed: Math.min(MAX_SPEED, Math.max(5, length / ARROW_SCALE)) };
    }
    if (input.pressed.has(POINTER_UP) || !pointer.down) {
      aiming = false;
      if (length >= 20) launch = true;
    }
  }

  let satellites = [...state.satellites];
  if (launch && playing && launches < entry.satellites) {
    const start = launchState(time, aim);
    const angle = Math.atan2(start.y, start.x);
    satellites.push({ ...start, id: launches + 1, status: "first-turn", turned: 0, lastAngle: angle, rMin: STATION_RADIUS, rMax: STATION_RADIUS, trail: [] });
    launches += 1;
    lastLaunch = { ...start, speed: aim.speed };
    events = addEvent(events, "whoosh");
    message = "Off it goes…";
  }

  const burst = (x: number, y: number, colours: readonly string[], shape: Particle["shape"]) => {
    emissions += 1;
    const at = toStage(x, y);
    fx = emitParticles(fx, { x: at.x, y: at.y, count: 18, speed: 120, life: 1, size: 6, colours, shape }, createRandom(emissions * 7919 + level));
  };

  const next: Satellite[] = [];
  for (const satellite of satellites) {
    const moved = stepSatellite(satellite, MU, dt);
    const r = Math.hypot(moved.x, moved.y);
    const angle = Math.atan2(moved.y, moved.x);
    if (r <= CRASH_RADIUS || inBelt(level, r)) {
      crashed += 1;
      burst(moved.x, moved.y, ["#ff9a1f", "#ffd23f", "#ff6b5a"], "spark");
      events = addEvent(events, "pop");
      message = r <= CRASH_RADIUS ? "Burned up in the air! Too slow (or aimed down): it fell too low." : "Crunch! It hit the space junk. Change the speed so the orbit stays clear of the belt.";
      continue;
    }
    if (r >= RANGE_RADIUS) {
      const free = calculateSatelliteEnergy(moved, MU) >= 0;
      if (entry.kind === "escape" && free && (!entry.arc || inArc(entry.arc, angle))) {
        counted += 1;
        burst(moved.x, moved.y, ["#3ed6a5", "#ffd23f", "#ffffff"], "star");
        events = addEvent(events, "star");
        message = "Escaped for ever! It's on its way.";
      } else {
        events = addEvent(events, "lose");
        if (free && entry.kind === "escape") message = "It escaped, but the wrong way. Launch from another spot, or aim differently.";
        else if (free) message = "It escaped for ever: too fast! Faster than the escape speed, gravity can't bring it back.";
        else message = "Out of radio range! It would come back one day, but we lost it. A bit slower.";
      }
      continue;
    }
    const turned = satellite.turned + wrapPi(angle - satellite.lastAngle);
    const trail = [...satellite.trail, { x: moved.x, y: moved.y }].slice(-90);
    let status = satellite.status;
    const rMin = Math.min(satellite.rMin, r);
    const rMax = Math.max(satellite.rMax, r);
    if (status === "first-turn" && Math.abs(turned) >= 2 * Math.PI) {
      const problem = orbitProblem(level, { rMin, rMax });
      if (problem === null) {
        status = "counted";
        counted += 1;
        burst(moved.x, moved.y, ["#3ed6a5", "#ffd23f", "#ffffff"], "star");
        events = addEvent(events, "star");
        message = counted >= entry.target ? "All circling!" : `In orbit! ${entry.target - counted} more to go.`;
      } else {
        status = "circling";
        events = addEvent(events, "tap");
        message = problem;
      }
    }
    next.push({ ...moved, id: satellite.id, status, turned, lastAngle: angle, rMin, rMax, trail });
  }
  satellites = next;
  return { time, aim, aiming, held, launches, satellites, counted, crashed, lastLaunch, message, fx: stepParticles(fx, dt, 0, 1.5), emissions, events };
}

function verdict(state: JugglerState, level: number) {
  const entry = jugglerLevelOf(level);
  if (state.counted >= entry.target) return { status: "won" as const, message: entry.kind === "escape" ? "The probe is free! Gravity will never pull it back." : `${state.counted} satellite${state.counted > 1 ? "s" : ""} circling. Nova cheers!` };
  const pending = state.satellites.some((satellite) => satellite.status === "first-turn");
  if (state.launches >= entry.satellites && !pending) return { status: "lost" as const, message: `Out of satellites. ${state.message}` };
  return { status: "playing" as const, message: state.message };
}

// ---------- drawing ----------

const JUNK = (() => {
  const random = createRandom(195);
  return Array.from({ length: 70 }, () => ({ angle: random() * 2 * Math.PI, depth: random(), size: 1.5 + random() * 2.5 }));
})();

function drawRing(context: CanvasRenderingContext2D, radius: number, colour: string, width: number, dash: readonly number[] = []): void {
  context.strokeStyle = colour;
  context.lineWidth = width;
  context.setLineDash([...dash]);
  context.beginPath();
  context.arc(CENTRE.x, CENTRE.y, radius, 0, 2 * Math.PI);
  context.stroke();
  context.setLineDash([]);
}

function drawSatelliteSprite(context: CanvasRenderingContext2D, x: number, y: number, status: SatelliteStatus): void {
  context.fillStyle = "#3f7fd1";
  context.fillRect(x - 15, y - 4, 9, 8);
  context.fillRect(x + 6, y - 4, 9, 8);
  context.fillStyle = status === "counted" ? "#3ed6a5" : status === "circling" ? "#7fd0ff" : "#ffd23f";
  context.beginPath();
  context.arc(x, y, 6, 0, 2 * Math.PI);
  context.fill();
  if (status === "counted") {
    context.strokeStyle = "#05061a";
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(x - 3, y);
    context.lineTo(x - 1, y + 3);
    context.lineTo(x + 3, y - 3);
    context.stroke();
  }
}

function drawJuggler(context: CanvasRenderingContext2D, state: JugglerState, _input: ArcadeInput, frame: ArcadeFrame, level: number): void {
  const entry = jugglerLevelOf(level);
  drawBackdrop(context, "space", { width: STAGE_WIDTH, height: STAGE_HEIGHT, horizon: STAGE_HEIGHT, time: frame.time, reducedMotion: frame.reducedMotion, hideSun: true });

  drawRing(context, RANGE_RADIUS, "rgb(233 243 255 / 35%)", 2, [6, 8]);
  drawLabel(context, "Radio range", CENTRE.x + RANGE_RADIUS * 0.72, CENTRE.y + RANGE_RADIUS * 0.72, "space");
  if (entry.arc) {
    context.strokeStyle = "#3ed6a5";
    context.lineWidth = 8;
    context.beginPath();
    context.arc(CENTRE.x, CENTRE.y, RANGE_RADIUS, -entry.arc.to * DEG, -entry.arc.from * DEG);
    context.stroke();
    // The comet, out beyond the arc.
    const cx = CENTRE.x + RANGE_RADIUS + 60;
    context.fillStyle = "rgb(191 233 255 / 45%)";
    context.beginPath();
    context.moveTo(cx, CENTRE.y - 10);
    context.lineTo(cx + 120, CENTRE.y - 34);
    context.lineTo(cx + 120, CENTRE.y + 20);
    context.closePath();
    context.fill();
    context.fillStyle = "#e9f3ff";
    context.beginPath();
    context.arc(cx, CENTRE.y - 2, 12, 0, 2 * Math.PI);
    context.fill();
    drawLabel(context, "Comet", cx + 10, CENTRE.y + 34, "space");
  }
  for (const belt of entry.belts ?? []) {
    drawRing(context, (belt.inner + belt.outer) / 2, "rgb(143 163 200 / 25%)", belt.outer - belt.inner);
    context.fillStyle = "#8fa3c8";
    for (const rock of JUNK) {
      const r = belt.inner + rock.depth * (belt.outer - belt.inner);
      const angle = rock.angle + (frame.reducedMotion ? 0 : frame.time * 0.05);
      context.fillRect(CENTRE.x + r * Math.cos(angle), CENTRE.y - r * Math.sin(angle), rock.size, rock.size);
    }
  }
  if (entry.belts?.length) drawLabel(context, "Space junk", CENTRE.x - (entry.belts[0]!.outer + 50), CENTRE.y + 70, "space");
  if (entry.reach) {
    drawRing(context, entry.reach.radius, "#ffd23f", 3, [10, 6]);
    drawLabel(context, entry.reach.name, CENTRE.x, CENTRE.y + entry.reach.radius + (entry.reach.side === "high" ? -16 : 16), "space");
  }

  // The planet with its air.
  const air = context.createRadialGradient(CENTRE.x, CENTRE.y, PLANET_RADIUS, CENTRE.x, CENTRE.y, CRASH_RADIUS);
  air.addColorStop(0, "rgb(127 208 255 / 55%)");
  air.addColorStop(1, "rgb(127 208 255 / 0%)");
  context.fillStyle = air;
  context.beginPath();
  context.arc(CENTRE.x, CENTRE.y, CRASH_RADIUS, 0, 2 * Math.PI);
  context.fill();
  context.fillStyle = "#3f7fd1";
  context.beginPath();
  context.arc(CENTRE.x, CENTRE.y, PLANET_RADIUS, 0, 2 * Math.PI);
  context.fill();
  context.fillStyle = "#5cc461";
  for (const [dx, dy, rx, ry] of [[-20, -18, 22, 14], [18, 14, 26, 16], [-8, 30, 14, 9]] as const) {
    context.beginPath();
    context.ellipse(CENTRE.x + dx, CENTRE.y + dy, rx, ry, 0.4, 0, 2 * Math.PI);
    context.fill();
  }

  // The station's orbit and the satellites with their trails.
  drawRing(context, STATION_RADIUS, "rgb(255 224 138 / 30%)", 1.5, [2, 6]);
  for (const satellite of state.satellites) {
    context.strokeStyle = satellite.status === "counted" ? "rgb(62 214 165 / 55%)" : satellite.status === "circling" ? "rgb(127 208 255 / 45%)" : "rgb(255 210 63 / 60%)";
    context.lineWidth = 2;
    context.beginPath();
    satellite.trail.forEach((point, index) => {
      const p = toStage(point.x, point.y);
      if (index === 0) context.moveTo(p.x, p.y);
      else context.lineTo(p.x, p.y);
    });
    context.stroke();
  }

  const station = stationAt(state.time);
  const at = toStage(station.x, station.y);
  context.save();
  context.translate(at.x, at.y);
  context.rotate(-station.angle);
  context.fillStyle = "#3f7fd1";
  context.fillRect(-6, -34, 12, 22);
  context.fillRect(-6, 12, 12, 22);
  context.fillStyle = "#e9f3ff";
  context.beginPath();
  context.roundRect(-14, -12, 28, 24, 6);
  context.fill();
  context.fillStyle = "#ff8fb1";
  context.beginPath();
  context.arc(0, 0, 6, 0, 2 * Math.PI);
  context.fill();
  context.restore();

  for (const satellite of state.satellites) {
    const p = toStage(satellite.x, satellite.y);
    drawSatelliteSprite(context, p.x, p.y, satellite.status);
  }
  drawParticles(context, state.fx);

  // The station's own motion (faint) and the launch arrow.
  const ahead = station.angle + Math.PI / 2;
  context.strokeStyle = "rgb(233 243 255 / 45%)";
  context.lineWidth = 2;
  context.setLineDash([5, 5]);
  context.beginPath();
  context.moveTo(at.x, at.y);
  context.lineTo(at.x + ARROW_SCALE * CIRCLE_SPEED * Math.cos(ahead), at.y - ARROW_SCALE * CIRCLE_SPEED * Math.sin(ahead));
  context.stroke();
  context.setLineDash([]);
  if (state.launches < entry.satellites && state.counted < entry.target) {
    const tip = arrowTip(state.time, state.aim);
    const direction = Math.atan2(tip.y - at.y, tip.x - at.x);
    context.strokeStyle = "#ffd23f";
    context.fillStyle = "#ffd23f";
    context.lineWidth = 5;
    context.beginPath();
    context.moveTo(at.x, at.y);
    context.lineTo(tip.x, tip.y);
    context.stroke();
    context.beginPath();
    context.moveTo(tip.x + 8 * Math.cos(direction), tip.y + 8 * Math.sin(direction));
    context.lineTo(tip.x + 12 * Math.cos(direction + 2.4), tip.y + 12 * Math.sin(direction + 2.4));
    context.lineTo(tip.x + 12 * Math.cos(direction - 2.4), tip.y + 12 * Math.sin(direction - 2.4));
    context.closePath();
    context.fill();
    drawLabel(context, `speed ${state.aim.speed.toFixed(1)}`, tip.x, tip.y - 22, "space");
  }
  drawWrappedLabel(context, state.message, 250, STAGE_HEIGHT - 18, "space", 44);
  drawArt(context, characterPicture("nova", state.counted >= entry.target ? "happy" : state.crashed > 0 && state.satellites.length === 0 ? "oops" : "idle"), 70, 440, 80);
}

/** Flies a launch to its end (for the "How it works" panel and tests): the event and when it happened. */
export function previewLaunch(level: number, time: number, aim: Aim): { readonly event: "counted" | "circling" | "crash" | "belt" | "lost" | "escaped" | "wrong-way"; readonly after: number } {
  const entry = jugglerLevelOf(level);
  let s = launchState(time, aim);
  let lastAngle = Math.atan2(s.y, s.x);
  let turned = 0;
  let rMin = STATION_RADIUS;
  let rMax = STATION_RADIUS;
  const dt = 1 / 60;
  for (let t = dt; t < 120; t += dt) {
    s = stepSatellite(s, MU, dt);
    const r = Math.hypot(s.x, s.y);
    const angle = Math.atan2(s.y, s.x);
    if (r <= CRASH_RADIUS) return { event: "crash", after: t };
    if (inBelt(level, r)) return { event: "belt", after: t };
    if (r >= RANGE_RADIUS) {
      const free = calculateSatelliteEnergy(s, MU) >= 0;
      if (!free) return { event: "lost", after: t };
      if (entry.kind === "escape") return { event: !entry.arc || inArc(entry.arc, angle) ? "counted" : "wrong-way", after: t };
      return { event: "escaped", after: t };
    }
    rMin = Math.min(rMin, r);
    rMax = Math.max(rMax, r);
    turned += wrapPi(angle - lastAngle);
    lastAngle = angle;
    if (Math.abs(turned) >= 2 * Math.PI) return { event: orbitProblem(level, { rMin, rMax }) === null ? "counted" : "circling", after: t };
  }
  return { event: "circling", after: 120 };
}

export const satelliteJuggler: ArcadeGameDefinition<JugglerState> = {
  id: "satellite-juggler",
  title: "Satellite Juggler",
  worldId: "astronomy",
  host: "nova",
  theme: "space",
  music: "space",
  howToPlay: "Drag on the stage: the arrow runs from the space station to your finger and sets the speed and direction. Let go to launch. Or hold ← → to turn the arrow, ↑ ↓ for speed, and press Space to launch.",
  levels: JUGGLER_LEVELS.map((entry) => ({ id: entry.id, title: entry.title, goal: entry.goal })),
  actions: [
    { id: "turn-left", label: "Turn left", keys: ["ArrowLeft", "a"], hold: true },
    { id: "turn-right", label: "Turn right", keys: ["ArrowRight", "d"], hold: true },
    { id: "faster", label: "Faster", keys: ["ArrowUp", "w"], hold: true },
    { id: "slower", label: "Slower", keys: ["ArrowDown", "s"], hold: true },
    { id: "launch", label: "Launch!", keys: [" ", "Enter"], touchButton: true },
  ],
  guess: {
    prompt: "How long should the arrow be? Tap where its tip goes for a perfect circle (or, to escape, the smallest escape speed).",
    start: arrowTip(0, { angle: 0, speed: 30 }),
    goodWithin: 14,
    answer: (_state, level) => arrowTip(0, { angle: 0, speed: jugglerLevelOf(level).kind === "escape" ? ESCAPE_SPEED : CIRCLE_SPEED }),
  },
  timing: { fixedTimeStepSeconds: 1 / 60 },
  create: createJuggler,
  step: stepJuggler,
  verdict,
  stars: (state, level, goodGuess) => Math.min(3, (state.launches <= jugglerLevelOf(level).target ? 2 : 1) + (goodGuess ? 1 : 0)) as 1 | 2 | 3,
  hud: (state, level) => {
    const entry = jugglerLevelOf(level);
    return { goal: { done: state.counted, total: entry.target, label: entry.kind === "escape" ? "Escaped" : "Circling" }, lives: entry.satellites - state.launches, maxLives: entry.satellites };
  },
  draw: drawJuggler,
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const entry = jugglerLevelOf(level);
    const station = stationAt(state.time);
    const clock = Math.round(((((Math.PI / 2 - station.angle) / (2 * Math.PI)) * 12) % 12 + 12) % 12) || 12;
    const counts = { flying: 0, circling: 0 };
    for (const satellite of state.satellites) counts[satellite.status === "first-turn" ? "flying" : "circling"] += 1;
    return `The station is at ${clock} o'clock round the planet. The arrow points ${Math.round(state.aim.angle / DEG)} degrees from straight ahead with speed ${state.aim.speed.toFixed(1)}; the station itself moves at ${CIRCLE_SPEED.toFixed(1)}. ${counts.flying} satellites on their first lap, ${counts.circling} circling, ${state.counted} of ${entry.target} done, ${entry.satellites - state.launches} left to launch. ${state.message}`;
  },
  science: {
    idea: "A satellite is always falling towards the planet, but it moves sideways so fast that it keeps missing it. At just the right speed it falls round in a circle. A bit faster and it swings out on an oval; a bit slower and it swoops in; much too fast and gravity can never bring it back.",
    formula: "Circle speed v = √(GM / r).  Escape speed v = √(2GM / r) = √2 × circle speed.  Energy E = v²/2 − GM/r: below zero it orbits, zero or above it escapes.",
    explain: (state) => {
      const items = [
        { label: "Circle speed at the station", value: `${CIRCLE_SPEED.toFixed(1)} (the station's own speed)` },
        { label: "Escape speed at the station", value: `${ESCAPE_SPEED.toFixed(1)} (√2 times faster)` },
        { label: "Station's lap", value: `${STATION_PERIOD} s` },
      ];
      if (state.lastLaunch) {
        const prediction = predictLaunch(MU, state.lastLaunch, CRASH_RADIUS, RANGE_RADIUS);
        const elements = prediction.elements;
        items.push({ label: "Your last launch", value: `speed ${state.lastLaunch.speed.toFixed(1)}: ${prediction.fate === "orbit" ? "an orbit" : prediction.fate === "crash" ? "falls into the air" : prediction.fate === "escape" ? "escapes for ever" : "leaves radio range"}` });
        items.push({ label: "Its closest and farthest", value: `${elements.periapsis.toFixed(0)} and ${elements.apoapsis === null ? "∞" : elements.apoapsis.toFixed(0)} (air at ${CRASH_RADIUS}, range ${RANGE_RADIUS})` });
        if (elements.period !== null) items.push({ label: "Its lap time", value: `${elements.period.toFixed(1)} s (Kepler: bigger orbits take longer)` });
      }
      return items;
    },
    assumptions: "The planet pulls like a single point mass and nothing else pulls: no Moon, no Sun, and the satellites don't pull on each other or bump into each other. There is no air drag above the air line, so an orbit lasts for ever; below it the satellite burns up. Lengths are stage pixels and times seconds, so this planet is tiny and its gravity weak; the satellites are drawn much bigger than they would be. The station gives each satellite exactly the speed and direction of your arrow.",
  },
};
