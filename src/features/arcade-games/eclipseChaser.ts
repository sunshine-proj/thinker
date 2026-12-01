import { drawBackdrop, drawLabel, drawParticles, drawWrappedLabel } from "../../game-engine/arcade/art/backdrop";
import { createRandom, emitParticles, stepParticles, type Particle } from "../../game-engine/arcade/art/motion";
import { drawArt } from "../../game-engine/arcade/art/shapes";
import { POINTER_DOWN, POINTER_UP, STAGE_HEIGHT, STAGE_WIDTH, type ArcadeFrame, type ArcadeGameDefinition, type ArcadeInput } from "../../game-engine/arcade/arcadeTypes";
import { characterPicture } from "../../game-engine/arcade/cast";
import type { SoundEffect } from "../../services/audio/arcadeAudio";
import { EARTH_MOON_DISTANCE } from "../../physics/core";
import {
  MOON_APOGEE,
  MOON_ORBIT_TILT_RADIANS,
  MOON_PERIGEE,
  NODE_SHIFT_PER_MONTH,
  calculateIlluminatedFraction,
  calculateMoonLatitude,
  calculateMoonShadowOnEarth,
  calculateShadowGroundSpeed,
  calculateSkyView,
  isWaxing,
  lunarEclipseAtFullMoon,
  moonPhaseAt,
  phaseElongation,
  solarEclipseAtNewMoon,
  type MoonPhase,
} from "../../physics/astronomy";

/**
 * Eclipse Chaser (ROADMAP task 196). Two kinds of level.
 *
 * Sky levels: drag the Moon round Earth (seen from above the north pole, the Sun far to the left) to show the
 * phase Nova asks for. The lit fraction is (1 − cos E)/2 for the Moon's angle E from the Sun. Season levels add the
 * Moon's 5° tilt: an eclipse needs a new or full moon AND the Moon at a crossing point (node) of its tilted orbit,
 * which happens only in "eclipse seasons". Press Next month to let the Sun line turn 30.7° past the nodes.
 *
 * Chase levels: the Moon's shadow sweeps across a map of the ocean at its real speed over the ground (about half a
 * kilometre per second, shown 180 times faster). Fly Nova's plane into the dark umbra and stay there: the sky view
 * is worked out from the real sizes and distances of the Sun and the Moon (src/physics/astronomy/eclipses.ts).
 */

const DEG = Math.PI / 180;
const TURN = 2 * Math.PI;
const wrap = (angle: number) => ((angle % TURN) + TURN) % TURN;
const wrapPi = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

export type SkyTarget = MoonPhase | "solar-eclipse" | "lunar-eclipse";

interface SkyLevel {
  readonly mode: "sky";
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  readonly targets: readonly SkyTarget[];
  /** Start: the Moon's angle from the Sun (degrees) and the node's angle from the Sun line (degrees). */
  readonly start: number;
  readonly node?: number;
}

export interface Storm {
  readonly x: number;
  readonly y: number;
  readonly r: number;
}

interface ChaseLevel {
  readonly mode: "chase";
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  readonly moonDistance: number;
  readonly kind: "total" | "annular";
  /** Minutes (real time) of totality or of the ring of fire to watch. */
  readonly minutes: number;
  /** The shadow's centre at the start (map px) and its direction of travel (degrees, anticlockwise from right). */
  readonly shadow: { readonly x: number; readonly y: number; readonly direction: number };
  readonly plane: { readonly x: number; readonly y: number; readonly heading: number };
  readonly storms: readonly Storm[];
}

export type EclipseLevel = SkyLevel | ChaseLevel;

export const ECLIPSE_LEVELS: readonly EclipseLevel[] = Object.freeze([
  { mode: "sky", id: "full-moon", title: "Full moon", goal: "Drag the Moon round Earth until Nova sees a FULL moon, then press Look!", targets: ["full"], start: 60 },
  { mode: "sky", id: "half-moon", title: "Half moon", goal: "Show a half moon that is growing: the first quarter.", targets: ["first-quarter"], start: 200 },
  { mode: "sky", id: "evening-crescent", title: "Evening crescent", goal: "Show a thin, growing crescent, lit on the right.", targets: ["waxing-crescent"], start: 180 },
  { mode: "sky", id: "moon-diary", title: "Moon diary", goal: "Show three phases in order: waxing gibbous, last quarter, waning crescent.", targets: ["waxing-gibbous", "last-quarter", "waning-crescent"], start: 0 },
  { mode: "sky", id: "red-moon", title: "Red moon", goal: "Make a lunar eclipse: the full moon must pass through Earth's shadow. Use Next month to wait for the right season!", targets: ["lunar-eclipse"], start: 120, node: 100 },
  { mode: "sky", id: "eclipse-season", title: "Eclipse season", goal: "Now a solar eclipse: the new moon's shadow must land on Earth. Find the season!", targets: ["solar-eclipse"], start: 120, node: 50 },
  { mode: "chase", id: "first-totality", title: "First totality", goal: "The Moon's shadow is coming! Fly into the dark middle and watch 2 minutes of total eclipse.", moonDistance: MOON_PERIGEE, kind: "total", minutes: 2, shadow: { x: -40, y: 250, direction: -8 }, plane: { x: 420, y: 380, heading: 270 }, storms: [] },
  { mode: "chase", id: "storm-dodge", title: "Storm dodge", goal: "Fly round the storms and catch 3 minutes of totality where the sky is clear.", moonDistance: MOON_PERIGEE, kind: "total", minutes: 3, shadow: { x: -40, y: 140, direction: -14 }, plane: { x: 560, y: 440, heading: 90 }, storms: [{ x: 560, y: 355, r: 50 }, { x: 370, y: 250, r: 42 }] },
  { mode: "chase", id: "ring-of-fire", title: "Ring of fire", goal: "The Moon is far away today, so it can't cover the whole Sun. Catch 3 minutes of the ring of fire!", moonDistance: MOON_APOGEE, kind: "annular", minutes: 3, shadow: { x: -40, y: 380, direction: 10 }, plane: { x: 480, y: 160, heading: 180 }, storms: [{ x: 640, y: 250, r: 45 }] },
  { mode: "chase", id: "shadow-race", title: "Shadow race", goal: "Make totality last 9 minutes: fly along WITH the shadow!", moonDistance: MOON_PERIGEE, kind: "total", minutes: 9, shadow: { x: -40, y: 270, direction: 0 }, plane: { x: 240, y: 330, heading: 0 }, storms: [] },
]);

export const eclipseLevelOf = (level: number): EclipseLevel => ECLIPSE_LEVELS[Math.min(ECLIPSE_LEVELS.length - 1, Math.max(0, level))] as EclipseLevel;

// ---------- sky geometry ----------

export const EARTH = Object.freeze({ x: 330, y: 290 });
export const ORBIT_RADIUS = 160;
export const VIEW = Object.freeze({ x: 770, y: 205, r: 78 });
export const LOOK_BUTTON = Object.freeze({ x: 840, y: 470, w: 150, h: 56 });
export const MONTH_BUTTON = Object.freeze({ x: 650, y: 470, w: 170, h: 56 });
/** How close to the exact phase a Look must be (named phases), and to new or full moon (eclipses). */
export const PHASE_TOLERANCE = 15 * DEG;
export const SYZYGY_TOLERANCE = 8 * DEG;

/** Stage position of the Moon at elongation E (the Sun is to the left; the Moon goes anticlockwise). */
export function moonSpot(elongation: number) {
  const angle = Math.PI + elongation;
  return { x: EARTH.x + ORBIT_RADIUS * Math.cos(angle), y: EARTH.y - ORBIT_RADIUS * Math.sin(angle) };
}

export function elongationAt(x: number, y: number): number {
  return wrap(Math.atan2(EARTH.y - y, x - EARTH.x) - Math.PI);
}

export const targetElongation = (target: SkyTarget): number => (target === "solar-eclipse" ? 0 : target === "lunar-eclipse" ? Math.PI : phaseElongation(target));

const PHASE_WORDS: Readonly<Record<MoonPhase, string>> = Object.freeze({
  new: "new moon",
  "waxing-crescent": "waxing crescent",
  "first-quarter": "first quarter",
  "waxing-gibbous": "waxing gibbous",
  full: "full moon",
  "waning-gibbous": "waning gibbous",
  "last-quarter": "last quarter",
  "waning-crescent": "waning crescent",
});
export const targetWords = (target: SkyTarget): string => (target === "solar-eclipse" ? "solar eclipse" : target === "lunar-eclipse" ? "lunar eclipse" : PHASE_WORDS[target]);

/** The node's angle from the Sun line after some months (degrees in, radians out). */
export const nodeAfter = (startDegrees: number, months: number): number => wrap(startDegrees * DEG - months * NODE_SHIFT_PER_MONTH);

export interface SkyResult {
  readonly ok: boolean;
  /** "phase" for a named phase; otherwise which eclipse happened (or none). */
  readonly show: { readonly kind: "phase" } | { readonly kind: "solar"; readonly eclipse: string } | { readonly kind: "lunar"; readonly eclipse: string };
  readonly message: string;
  /** False when the Look doesn't cost a try (right phase, wrong season). */
  readonly costly: boolean;
}

/** What a Look shows, for the Moon at elongation E with the node at `node` (radians from the Sun line). */
export function judgeLook(target: SkyTarget, elongation: number, node: number): SkyResult {
  const phase = moonPhaseAt(elongation);
  const lit = Math.round(calculateIlluminatedFraction(elongation) * 100);
  if (target === "solar-eclipse" || target === "lunar-eclipse") {
    const solar = target === "solar-eclipse";
    const off = Math.abs(wrapPi(elongation - targetElongation(target)));
    if (off > SYZYGY_TOLERANCE) {
      return { ok: false, costly: true, show: { kind: "phase" }, message: `That's a ${PHASE_WORDS[phase]} (${lit}% lit). A ${solar ? "solar eclipse needs a NEW moon, right between Earth and the Sun" : "lunar eclipse needs a FULL moon, right behind Earth"}.` };
    }
    // The Moon's angle from the node at the exact new or full moon.
    const fromNode = targetElongation(target) - node;
    if (solar) {
      const eclipse = solarEclipseAtNewMoon(fromNode);
      if (eclipse === "none") return { ok: false, costly: false, show: { kind: "solar", eclipse }, message: `No eclipse: the Moon's shadow passed ${calculateMoonLatitude(fromNode) > 0 ? "above" : "below"} Earth. Its orbit is tilted! Try Next month.` };
      return { ok: true, costly: false, show: { kind: "solar", eclipse }, message: eclipse === "partial" ? "A partial solar eclipse! The edge of the shadow brushed Earth." : eclipse === "annular" ? "A ring of fire! At its usual distance the Moon looks a bit smaller than the Sun." : "A total solar eclipse!" };
    }
    const eclipse = lunarEclipseAtFullMoon(fromNode);
    if (eclipse === "none" || eclipse === "penumbral") {
      return { ok: false, costly: false, show: { kind: "lunar", eclipse }, message: `${eclipse === "penumbral" ? "Only Earth's faint half-shadow touched the Moon." : "No eclipse:"} the Moon passed ${calculateMoonLatitude(fromNode) > 0 ? "above" : "below"} Earth's dark shadow. Try Next month.` };
    }
    return { ok: true, costly: false, show: { kind: "lunar", eclipse }, message: eclipse === "total" ? "A total lunar eclipse: the Moon glows red!" : "A partial lunar eclipse: Earth's shadow bites the Moon!" };
  }
  const off = Math.abs(wrapPi(elongation - targetElongation(target)));
  if (off <= PHASE_TOLERANCE) return { ok: true, costly: false, show: { kind: "phase" }, message: `Yes! A ${PHASE_WORDS[target]}: ${lit}% of the Moon's face is lit.` };
  return { ok: false, costly: true, show: { kind: "phase" }, message: `That's a ${PHASE_WORDS[phase]} (${lit}% lit, ${isWaxing(elongation) ? "growing" : "shrinking"}), not a ${PHASE_WORDS[target]}.` };
}

// ---------- chase geometry ----------

export const KM_PER_PX = 4000 / STAGE_WIDTH;
export const TIME_SCALE = 180;
export const PLANE_SPEED = 250;
export const PLANE_PX_PER_S = (PLANE_SPEED * TIME_SCALE) / 1000 / KM_PER_PX;
const TURN_RATE = 100 * DEG;

/** Shadow speed over the ground (m/s) and in map px per game second. */
export const shadowSpeed = (moonDistance: number) => calculateShadowGroundSpeed(moonDistance);
const shadowPxPerS = (moonDistance: number) => (shadowSpeed(moonDistance) * TIME_SCALE) / 1000 / KM_PER_PX;

/** The shadow's centre at game time t, map px. */
export function shadowCentre(level: ChaseLevel, time: number) {
  const step = shadowPxPerS(level.moonDistance) * time;
  const direction = level.shadow.direction * DEG;
  return { x: level.shadow.x + step * Math.cos(direction), y: level.shadow.y - step * Math.sin(direction) };
}

/** The point on the shadow's path nearest the plane's start: where to fly to meet it. */
export function meetingPoint(level: ChaseLevel) {
  const direction = level.shadow.direction * DEG;
  const ux = Math.cos(direction);
  const uy = -Math.sin(direction);
  const along = (level.plane.x - level.shadow.x) * ux + (level.plane.y - level.shadow.y) * uy;
  return { x: level.shadow.x + along * ux, y: level.shadow.y + along * uy };
}

/** The sky seen from a map point at game time t. */
export function skyFrom(level: ChaseLevel, x: number, y: number, time: number) {
  const centre = shadowCentre(level, time);
  return calculateSkyView(Math.hypot(x - centre.x, y - centre.y) * KM_PER_PX * 1000, level.moonDistance);
}

// ---------- state ----------

export interface EclipseState {
  readonly time: number;
  // sky
  readonly elongation: number;
  readonly dragging: boolean;
  readonly months: number;
  readonly done: number;
  readonly wrong: number;
  readonly looks: number;
  readonly lastLook: SkyResult | null;
  // chase
  readonly plane: { readonly x: number; readonly y: number; readonly heading: number };
  readonly steering: boolean;
  /** Real seconds watched in totality (or annularity). */
  readonly watched: number;
  readonly crashed: boolean;
  readonly message: string;
  readonly fx: readonly Particle[];
  readonly emissions: number;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

export const SKY_TRIES = 3;

export function createEclipse(level: number): EclipseState {
  const entry = eclipseLevelOf(level);
  const sky = entry.mode === "sky" ? entry : null;
  const chase = entry.mode === "chase" ? entry : null;
  return {
    time: 0,
    elongation: (sky?.start ?? 0) * DEG,
    dragging: false,
    months: 0,
    done: 0,
    wrong: 0,
    looks: 0,
    lastLook: null,
    plane: chase ? { ...chase.plane, heading: chase.plane.heading * DEG } : { x: 0, y: 0, heading: 0 },
    steering: false,
    watched: 0,
    crashed: false,
    message: entry.goal,
    fx: [],
    emissions: 0,
    events: [],
  };
}

function addEvent(events: EclipseState["events"], effect: SoundEffect): EclipseState["events"] {
  const id = (events[events.length - 1]?.id ?? 0) + 1;
  return [...events, { id, effect }].slice(-8);
}

const inButton = (button: { x: number; y: number; w: number; h: number }, x: number, y: number) => Math.abs(x - button.x) <= button.w / 2 && Math.abs(y - button.y) <= button.h / 2;

function stepSky(state: EclipseState, input: ArcadeInput, dt: number, entry: SkyLevel, level: number): EclipseState {
  let { elongation, dragging, months, done, wrong, looks, lastLook, message, events, fx, emissions } = state;
  if (done >= entry.targets.length || wrong >= SKY_TRIES) return { ...state, time: state.time + dt };
  const pointer = input.pointer;
  let look = input.pressed.has("look");
  let month = input.pressed.has("month") && entry.node !== undefined;
  if (input.pressed.has(POINTER_DOWN) && pointer) {
    const moon = moonSpot(elongation);
    if (Math.hypot(pointer.x - moon.x, pointer.y - moon.y) < 44 || Math.abs(Math.hypot(pointer.x - EARTH.x, pointer.y - EARTH.y) - ORBIT_RADIUS) < 26) dragging = true;
    if (inButton(LOOK_BUTTON, pointer.x, pointer.y)) look = true;
    if (entry.node !== undefined && inButton(MONTH_BUTTON, pointer.x, pointer.y)) month = true;
  }
  if (dragging && pointer?.down) elongation = elongationAt(pointer.x, pointer.y);
  if (input.pressed.has(POINTER_UP) || !pointer?.down) dragging = false;
  const turn = (input.held.has("left") ? 1 : 0) - (input.held.has("right") ? 1 : 0);
  if (turn !== 0) elongation = wrap(elongation + turn * 50 * DEG * dt);
  if (elongation !== state.elongation) lastLook = null;
  if (month) {
    months += 1;
    lastLook = null;
    message = `A month later: the Sun line has turned ${(NODE_SHIFT_PER_MONTH / DEG).toFixed(1)}° past the Moon's crossing points.`;
    events = addEvent(events, "tap");
  }
  if (look) {
    looks += 1;
    const target = entry.targets[done] as SkyTarget;
    const result = judgeLook(target, elongation, nodeAfter(entry.node ?? 0, months));
    lastLook = result;
    message = result.message;
    if (result.ok) {
      done += 1;
      events = addEvent(events, "star");
      emissions += 1;
      const moon = moonSpot(elongation);
      fx = emitParticles(fx, { x: moon.x, y: moon.y, count: 18, speed: 140, life: 1.1, size: 7, colours: ["#ffe08a", "#ffffff", "#3ed6a5"], shape: "star" }, createRandom(emissions * 7919 + level));
      if (done < entry.targets.length) message = `${result.message} Next: ${targetWords(entry.targets[done] as SkyTarget)}.`;
    } else {
      if (result.costly) wrong += 1;
      events = addEvent(events, result.costly ? "lose" : "tap");
    }
  }
  return { ...state, time: state.time + dt, elongation, dragging, months, done, wrong, looks, lastLook, message, events, fx: stepParticles(fx, dt, 0, 1.5), emissions };
}

const inStorm = (entry: ChaseLevel, x: number, y: number) => entry.storms.some((storm) => Math.hypot(x - storm.x, y - storm.y) < storm.r);
/** The shadow has gone off the map (its centre well past the right or left edge). */
export const shadowGone = (entry: ChaseLevel, time: number) => {
  const centre = shadowCentre(entry, time);
  return centre.x > STAGE_WIDTH + 120 || centre.x < -200;
};

function stepChase(state: EclipseState, input: ArcadeInput, dt: number, entry: ChaseLevel, level: number): EclipseState {
  if (state.crashed || state.watched >= entry.minutes * 60 || shadowGone(entry, state.time)) return { ...state, time: state.time + dt };
  let { plane, steering, watched, message, events, fx, emissions } = state;
  let crashed: boolean = state.crashed;
  const pointer = input.pointer;
  if (input.pressed.has(POINTER_DOWN)) steering = true;
  if (input.pressed.has(POINTER_UP) || !pointer?.down) steering = false;
  let heading = plane.heading;
  if (steering && pointer) {
    const want = Math.atan2(plane.y - pointer.y, pointer.x - plane.x);
    const change = wrapPi(want - heading);
    heading += Math.max(-TURN_RATE * dt, Math.min(TURN_RATE * dt, change));
  }
  const turn = (input.held.has("left") ? 1 : 0) - (input.held.has("right") ? 1 : 0);
  heading = wrapPi(heading + turn * TURN_RATE * dt);
  const x = Math.min(STAGE_WIDTH - 10, Math.max(10, plane.x + PLANE_PX_PER_S * Math.cos(heading) * dt));
  const y = Math.min(STAGE_HEIGHT - 10, Math.max(10, plane.y - PLANE_PX_PER_S * Math.sin(heading) * dt));
  plane = { x, y, heading };
  const time = state.time + dt;
  if (inStorm(entry, x, y)) {
    crashed = true;
    message = "Into the storm! Too bumpy: the pilot had to turn back. Fly round the storms.";
    events = addEvent(events, "lose");
  } else {
    const sky = skyFrom(entry, x, y, time);
    if (sky.kind === entry.kind) {
      const before = watched;
      watched += dt * TIME_SCALE;
      if (Math.floor(watched / 60) > Math.floor(before / 60)) events = addEvent(events, "star");
      message = entry.kind === "total" ? "Totality! The Sun is hidden and its glowing crown shows." : "Ring of fire! The Moon sits inside the Sun.";
      if (watched >= entry.minutes * 60) {
        emissions += 1;
        fx = emitParticles(fx, { x, y, count: 24, speed: 160, life: 1.2, size: 8, colours: ["#ffe08a", "#ffffff", "#ff8fb1"], shape: "star" }, createRandom(emissions * 7919 + level));
      }
    } else if (sky.kind === "partial") {
      message = `Partial eclipse: ${Math.round(sky.covered * 100)}% of the Sun covered. Find the dark middle!`;
    } else {
      message = "The Moon's shadow is coming. Head for its path!";
    }
  }
  return { ...state, time, plane, steering, watched, crashed, message, events, fx: stepParticles(fx, dt, 0, 1.5), emissions };
}

export function stepEclipse(state: EclipseState, input: ArcadeInput, dt: number, level: number): EclipseState {
  const entry = eclipseLevelOf(level);
  return entry.mode === "sky" ? stepSky(state, input, dt, entry, level) : stepChase(state, input, dt, entry, level);
}

function verdict(state: EclipseState, level: number) {
  const entry = eclipseLevelOf(level);
  if (entry.mode === "sky") {
    if (state.done >= entry.targets.length) return { status: "won" as const, message: state.message };
    if (state.wrong >= SKY_TRIES) return { status: "lost" as const, message: `Out of tries. ${state.message}` };
    return { status: "playing" as const, message: state.message };
  }
  const minutes = (state.watched / 60).toFixed(1);
  if (state.watched >= entry.minutes * 60) return { status: "won" as const, message: `${minutes} minutes of ${entry.kind === "total" ? "totality" : "ring of fire"}! What a view.` };
  if (state.crashed) return { status: "lost" as const, message: state.message };
  if (shadowGone(entry, state.time)) return { status: "lost" as const, message: `The shadow raced away after ${minutes} minutes. Get into the middle of its path earlier${entry.minutes > 6 ? ", and fly along with it" : ""}.` };
  return { status: "playing" as const, message: state.message };
}

// ---------- drawing ----------

/** The Moon's face as Nova sees it: lit fraction k, lit on the right while waxing. */
function drawMoonFace(context: CanvasRenderingContext2D, x: number, y: number, r: number, elongation: number, tint: string | null): void {
  context.fillStyle = "#2a2b46";
  context.beginPath();
  context.arc(x, y, r, 0, TURN);
  context.fill();
  const lit = tint ?? "#f4f1de";
  const right = isWaxing(elongation);
  const k = calculateIlluminatedFraction(elongation);
  context.fillStyle = lit;
  context.beginPath();
  context.arc(x, y, r, -Math.PI / 2, Math.PI / 2, !right);
  context.fill();
  // The terminator is a half-ellipse: it eats into the lit half for a crescent and adds to it for a gibbous moon.
  const half = Math.abs(1 - 2 * k) * r;
  context.fillStyle = k < 0.5 ? "#2a2b46" : lit;
  context.beginPath();
  context.ellipse(x, y, Math.max(0.01, half), r, 0, -Math.PI / 2, Math.PI / 2, k < 0.5 ? !right : right);
  context.fill();
  context.strokeStyle = "rgb(255 255 255 / 35%)";
  context.lineWidth = 1.5;
  context.beginPath();
  context.arc(x, y, r, 0, TURN);
  context.stroke();
}

function drawButton(context: CanvasRenderingContext2D, button: { x: number; y: number; w: number; h: number }, text: string, active: boolean): void {
  context.fillStyle = active ? "#ffd23f" : "#e9f3ff";
  context.beginPath();
  context.roundRect(button.x - button.w / 2, button.y - button.h / 2, button.w, button.h, 16);
  context.fill();
  context.fillStyle = "#05061a";
  context.font = "800 18px 'DM Sans', 'Segoe UI', sans-serif";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(text, button.x, button.y + 1);
}

function drawSky(context: CanvasRenderingContext2D, state: EclipseState, frame: ArcadeFrame, entry: SkyLevel): void {
  drawBackdrop(context, "space", { width: STAGE_WIDTH, height: STAGE_HEIGHT, horizon: STAGE_HEIGHT, time: frame.time, reducedMotion: frame.reducedMotion, hideSun: true });
  // The Sun, far to the left, and its parallel light.
  const sun = context.createRadialGradient(-40, EARTH.y, 20, -40, EARTH.y, 160);
  sun.addColorStop(0, "#fff6c8");
  sun.addColorStop(0.5, "rgb(255 210 63 / 60%)");
  sun.addColorStop(1, "rgb(255 210 63 / 0%)");
  context.fillStyle = sun;
  context.fillRect(0, EARTH.y - 200, 160, 400);
  context.strokeStyle = "rgb(255 224 138 / 18%)";
  context.lineWidth = 2;
  for (let y = EARTH.y - 200; y <= EARTH.y + 200; y += 40) {
    context.beginPath();
    context.moveTo(90, y);
    context.lineTo(560, y);
    context.stroke();
  }
  drawLabel(context, "Sunlight →", 20, 96, "space", "left");

  const node = entry.node !== undefined ? nodeAfter(entry.node, state.months) : null;
  // Earth's shadow behind it (for lunar eclipses), then the orbit: the half above Earth's path solid, below dashed.
  context.fillStyle = "rgb(5 6 26 / 55%)";
  context.fillRect(EARTH.x, EARTH.y - 30, ORBIT_RADIUS + 40, 60);
  for (let i = 0; i < 72; i += 1) {
    const a = (i / 72) * TURN;
    const b = ((i + 1) / 72) * TURN;
    const above = node === null || Math.sin((a + b) / 2 - node) >= 0;
    const p = moonSpot(a);
    const q = moonSpot(b);
    context.strokeStyle = node === null ? "rgb(233 243 255 / 35%)" : above ? "rgb(127 208 255 / 75%)" : "rgb(127 208 255 / 30%)";
    context.lineWidth = node === null ? 2 : above ? 3 : 2;
    context.beginPath();
    context.moveTo(p.x, p.y);
    context.lineTo(q.x, q.y);
    context.stroke();
  }
  if (node !== null) {
    for (const at of [node, node + Math.PI]) {
      const p = moonSpot(at);
      context.fillStyle = "#ffd23f";
      context.beginPath();
      context.moveTo(p.x, p.y - 9);
      context.lineTo(p.x + 9, p.y);
      context.lineTo(p.x, p.y + 9);
      context.lineTo(p.x - 9, p.y);
      context.closePath();
      context.fill();
    }
    drawLabel(context, `Month ${state.months + 1} · ◆ = where the Moon crosses Earth's path`, EARTH.x, EARTH.y - ORBIT_RADIUS - 34, "space");
  }

  // Earth: day side towards the Sun, night side away.
  context.fillStyle = "#1a2a5a";
  context.beginPath();
  context.arc(EARTH.x, EARTH.y, 30, 0, TURN);
  context.fill();
  context.fillStyle = "#3f7fd1";
  context.beginPath();
  context.arc(EARTH.x, EARTH.y, 30, Math.PI / 2, (3 * Math.PI) / 2);
  context.fill();
  context.fillStyle = "#5cc461";
  context.beginPath();
  context.ellipse(EARTH.x - 10, EARTH.y - 6, 10, 14, 0.3, 0, TURN);
  context.fill();

  // The Moon in its orbit, lit on the Sun's side.
  const moon = moonSpot(state.elongation);
  context.fillStyle = "#3a3d5c";
  context.beginPath();
  context.arc(moon.x, moon.y, 16, 0, TURN);
  context.fill();
  context.fillStyle = "#f4f1de";
  context.beginPath();
  context.arc(moon.x, moon.y, 16, Math.PI / 2, (3 * Math.PI) / 2);
  context.fill();
  if (state.dragging) {
    context.strokeStyle = "#ffd23f";
    context.lineWidth = 3;
    context.beginPath();
    context.arc(moon.x, moon.y, 22, 0, TURN);
    context.stroke();
  }

  // What Nova sees from Earth.
  const show = state.lastLook?.show;
  context.fillStyle = show?.kind === "solar" && show.eclipse !== "none" ? "#0b1030" : "#101a44";
  context.beginPath();
  context.arc(VIEW.x, VIEW.y, VIEW.r + 14, 0, TURN);
  context.fill();
  if (show?.kind === "solar") {
    // The Sun with the new moon in front of it (or beside it, if the shadow missed).
    const shift = show.eclipse === "none" ? 52 : show.eclipse === "partial" ? 24 : 0;
    context.fillStyle = "#ffd23f";
    context.beginPath();
    context.arc(VIEW.x, VIEW.y, 44, 0, TURN);
    context.fill();
    context.fillStyle = "#05061a";
    context.beginPath();
    context.arc(VIEW.x + shift * 0.6, VIEW.y - shift * (node !== null && calculateMoonLatitude(-node) > 0 ? 1 : -1), show.eclipse === "annular" ? 40 : 46, 0, TURN);
    context.fill();
  } else {
    const tint = show?.kind === "lunar" ? (show.eclipse === "total" ? "#c4512d" : show.eclipse === "partial" ? "#d9906c" : null) : null;
    drawMoonFace(context, VIEW.x, VIEW.y, VIEW.r - 18, state.elongation, tint);
  }
  drawLabel(context, "What Nova sees", VIEW.x, VIEW.y + VIEW.r + 30, "space");

  // The side view: the Moon above or below the Sun–Earth line (tilt drawn bigger).
  if (node !== null) {
    const side = { x: VIEW.x, y: 362, w: 230 };
    context.strokeStyle = "rgb(255 224 138 / 70%)";
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(side.x - side.w / 2, side.y);
    context.lineTo(side.x + side.w / 2, side.y);
    context.stroke();
    context.fillStyle = "#3f7fd1";
    context.beginPath();
    context.arc(side.x, side.y, 8, 0, TURN);
    context.fill();
    const height = (calculateMoonLatitude(state.elongation - node) / MOON_ORBIT_TILT_RADIANS) * 26;
    const across = Math.cos(state.elongation) * 70;
    context.fillStyle = "#f4f1de";
    context.beginPath();
    context.arc(side.x - across, side.y - height, 6, 0, TURN);
    context.fill();
    drawLabel(context, "Side view (tilt not to scale)", side.x, side.y + 30, "space");
  }

  // The order card.
  const next = entry.targets[Math.min(state.done, entry.targets.length - 1)] as SkyTarget;
  drawLabel(context, `Show: ${targetWords(next)}${entry.targets.length > 1 ? ` (${Math.min(state.done + 1, entry.targets.length)} of ${entry.targets.length})` : ""}`, VIEW.x, 80, "space");
  drawButton(context, LOOK_BUTTON, "Look!", false);
  if (entry.node !== undefined) drawButton(context, MONTH_BUTTON, "Next month ▸", false);
  drawWrappedLabel(context, state.message, 300, STAGE_HEIGHT - 18, "space", 70);
  drawParticles(context, state.fx);
  drawArt(context, characterPicture("nova", state.done >= entry.targets.length ? "happy" : state.lastLook && !state.lastLook.ok ? "oops" : "idle"), EARTH.x + 34, EARTH.y - 44, 40);
}

const ISLANDS = (() => {
  const random = createRandom(196);
  return Array.from({ length: 9 }, () => ({ x: random() * STAGE_WIDTH, y: 40 + random() * (STAGE_HEIGHT - 80), r: 14 + random() * 30, tilt: random() * 3 }));
})();

function drawChase(context: CanvasRenderingContext2D, state: EclipseState, entry: ChaseLevel): void {
  // The ocean from high above, with islands.
  context.fillStyle = "#1f6fb8";
  context.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);
  context.fillStyle = "#e6d38a";
  for (const island of ISLANDS) {
    context.beginPath();
    context.ellipse(island.x, island.y, island.r, island.r * 0.6, island.tilt, 0, TURN);
    context.fill();
  }
  context.fillStyle = "#5cc461";
  for (const island of ISLANDS) {
    context.beginPath();
    context.ellipse(island.x, island.y, island.r * 0.7, island.r * 0.4, island.tilt, 0, TURN);
    context.fill();
  }
  for (const storm of entry.storms) {
    context.fillStyle = "rgb(60 64 90 / 85%)";
    for (const [dx, dy, r] of [[0, 0, 1], [-0.5, 0.2, 0.6], [0.5, 0.15, 0.65], [0.1, -0.45, 0.55]] as const) {
      context.beginPath();
      context.arc(storm.x + dx * storm.r, storm.y + dy * storm.r, r * storm.r, 0, TURN);
      context.fill();
    }
    context.fillStyle = "#ffd23f";
    context.beginPath();
    context.moveTo(storm.x + 4, storm.y - 18);
    context.lineTo(storm.x - 8, storm.y + 4);
    context.lineTo(storm.x + 2, storm.y + 4);
    context.lineTo(storm.x - 4, storm.y + 22);
    context.lineTo(storm.x + 10, storm.y - 2);
    context.lineTo(storm.x, storm.y - 2);
    context.closePath();
    context.fill();
    drawLabel(context, "Storm", storm.x, storm.y + storm.r + 14, "night");
  }

  // The Moon's shadow: the wide half-shadow, then the dark middle (or, when the Moon is far, the lighter ring zone).
  const centre = shadowCentre(entry, state.time);
  const size = calculateMoonShadowOnEarth(entry.moonDistance);
  const penumbra = size.penumbra / 1000 / KM_PER_PX;
  const middle = Math.abs(size.umbra) / 1000 / KM_PER_PX;
  const shade = context.createRadialGradient(centre.x, centre.y, middle, centre.x, centre.y, penumbra);
  shade.addColorStop(0, "rgb(5 6 26 / 60%)");
  shade.addColorStop(1, "rgb(5 6 26 / 0%)");
  context.fillStyle = shade;
  context.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);
  context.fillStyle = entry.kind === "total" ? "rgb(5 6 26 / 92%)" : "rgb(5 6 26 / 72%)";
  context.beginPath();
  context.arc(centre.x, centre.y, middle, 0, TURN);
  context.fill();
  context.strokeStyle = entry.kind === "total" ? "#e9f3ff" : "#ffd23f";
  context.lineWidth = 2;
  context.setLineDash([4, 4]);
  context.beginPath();
  context.arc(centre.x, centre.y, middle, 0, TURN);
  context.stroke();
  context.setLineDash([]);
  const direction = entry.shadow.direction * DEG;
  if (centre.x < STAGE_WIDTH) {
    const ax = Math.max(20, centre.x) + 40 * Math.cos(direction);
    const ay = centre.y - 40 * Math.sin(direction);
    context.strokeStyle = "#ffffff";
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(ax - 30 * Math.cos(direction), ay + 30 * Math.sin(direction));
    context.lineTo(ax, ay);
    context.lineTo(ax - 10 * Math.cos(direction - 0.5), ay + 10 * Math.sin(direction - 0.5));
    context.moveTo(ax, ay);
    context.lineTo(ax - 10 * Math.cos(direction + 0.5), ay + 10 * Math.sin(direction + 0.5));
    context.stroke();
  }
  drawLabel(context, entry.kind === "total" ? "Dark middle (umbra)" : "Ring-of-fire zone", Math.max(90, Math.min(STAGE_WIDTH - 90, centre.x)), Math.min(STAGE_HEIGHT - 20, centre.y + middle + 18), "night");

  // Nova's plane.
  const { x, y, heading } = state.plane;
  context.save();
  context.translate(x, y);
  context.rotate(-heading);
  context.fillStyle = "#ffffff";
  context.beginPath();
  context.ellipse(0, 0, 16, 4.5, 0, 0, TURN);
  context.fill();
  context.fillStyle = "#ff6b5a";
  context.beginPath();
  context.moveTo(2, 0);
  context.lineTo(-6, -15);
  context.lineTo(-10, -15);
  context.lineTo(-6, 0);
  context.lineTo(-10, 15);
  context.lineTo(-6, 15);
  context.closePath();
  context.fill();
  context.restore();
  drawParticles(context, state.fx);

  // The sky from the plane: the Sun, and the Moon in front of it at their true sizes.
  const sky = skyFrom(entry, x, y, state.time);
  const view = { x: 850, y: 156, r: 62 };
  const dark = sky.kind === "total" ? 1 : sky.covered * 0.7;
  context.fillStyle = `rgb(${Math.round(90 - 85 * dark)} ${Math.round(160 - 154 * dark)} ${Math.round(230 - 204 * dark)})`;
  context.beginPath();
  context.arc(view.x, view.y, view.r, 0, TURN);
  context.fill();
  const sunR = 30;
  const moonR = (sunR * sky.moonRadius) / sky.sunRadius;
  const shift = Math.min(view.r, (sunR * sky.separation) / sky.sunRadius);
  if (sky.kind === "total") {
    const corona = context.createRadialGradient(view.x, view.y, sunR * 0.9, view.x, view.y, sunR * 2);
    corona.addColorStop(0, "rgb(233 243 255 / 90%)");
    corona.addColorStop(1, "rgb(233 243 255 / 0%)");
    context.fillStyle = corona;
    context.beginPath();
    context.arc(view.x, view.y, sunR * 2, 0, TURN);
    context.fill();
  }
  context.fillStyle = "#ffd23f";
  context.beginPath();
  context.arc(view.x, view.y, sunR, 0, TURN);
  context.fill();
  const away = Math.atan2(y - centre.y, x - centre.x);
  context.fillStyle = "#1d2440";
  context.beginPath();
  context.arc(view.x - shift * Math.cos(away), view.y - shift * Math.sin(away), moonR, 0, TURN);
  context.fill();
  drawLabel(context, sky.kind === "total" ? "TOTAL" : sky.kind === "annular" ? "RING OF FIRE" : sky.kind === "partial" ? `${Math.round(sky.covered * 100)}% covered` : "Sun", view.x, view.y + view.r + 16, "night");
  drawLabel(context, `Watched ${(state.watched / 60).toFixed(1)} of ${entry.minutes} min · time ×${TIME_SCALE}`, 820, 264, "night");
  drawWrappedLabel(context, state.message, 330, STAGE_HEIGHT - 22, "night", 66);
}

function drawEclipse(context: CanvasRenderingContext2D, state: EclipseState, _input: ArcadeInput, frame: ArcadeFrame, level: number): void {
  const entry = eclipseLevelOf(level);
  if (entry.mode === "sky") drawSky(context, state, frame, entry);
  else drawChase(context, state, entry);
}

export const eclipseChaser: ArcadeGameDefinition<EclipseState> = {
  id: "eclipse-chaser",
  title: "Eclipse Chaser",
  worldId: "astronomy",
  host: "nova",
  theme: "space",
  music: "space",
  howToPlay: "Drag the Moon round Earth (or hold ← →), then press Look! (Space). Next month (N) moves the calendar on. In the plane, hold your finger where you want to fly, or steer with ← →.",
  levels: ECLIPSE_LEVELS.map((entry) => ({ id: entry.id, title: entry.title, goal: entry.goal })),
  actions: [
    { id: "left", label: "Left", keys: ["ArrowLeft", "a"], hold: true },
    { id: "right", label: "Right", keys: ["ArrowRight", "d"], hold: true },
    { id: "look", label: "Look!", keys: [" ", "Enter"] },
    { id: "month", label: "Next month", keys: ["n", "N"] },
  ],
  guess: {
    prompt: "Predict: where should the Moon be? (In the plane: where will you meet the shadow?) Tap the spot.",
    start: { x: 480, y: 270 },
    goodWithin: 34,
    answer: (_state, level) => {
      const entry = eclipseLevelOf(level);
      return entry.mode === "sky" ? moonSpot(targetElongation(entry.targets[0] as SkyTarget)) : meetingPoint(entry);
    },
  },
  timing: { fixedTimeStepSeconds: 1 / 60 },
  create: createEclipse,
  step: stepEclipse,
  verdict,
  stars: (state, level, goodGuess) => {
    const entry = eclipseLevelOf(level);
    // Sky levels: no wrong Looks. Chase levels: reaching the goal at all is the achievement (never speed).
    const clean = entry.mode === "sky" ? state.wrong === 0 : true;
    return Math.min(3, (clean ? 2 : 1) + (goodGuess ? 1 : 0)) as 1 | 2 | 3;
  },
  hud: (state, level) => {
    const entry = eclipseLevelOf(level);
    if (entry.mode === "sky") return { goal: { done: state.done, total: entry.targets.length, label: "Shown" }, lives: SKY_TRIES - state.wrong, maxLives: SKY_TRIES };
    return { meter: { label: entry.kind === "total" ? "Totality" : "Ring", value: Math.min(1, state.watched / (entry.minutes * 60)), text: `${(state.watched / 60).toFixed(1)} min` } };
  },
  draw: drawEclipse,
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const entry = eclipseLevelOf(level);
    if (entry.mode === "sky") {
      const phase = moonPhaseAt(state.elongation);
      const season = entry.node !== undefined ? ` Month ${state.months + 1}; the crossing points are ${Math.round(nodeAfter(entry.node, state.months) / DEG)} degrees from the Sun line.` : "";
      return `The Moon is ${Math.round(state.elongation / DEG)} degrees round from the Sun: a ${PHASE_WORDS[phase]}, ${Math.round(calculateIlluminatedFraction(state.elongation) * 100)} percent lit.${season} Show: ${targetWords(entry.targets[Math.min(state.done, entry.targets.length - 1)] as SkyTarget)}. ${state.message}`;
    }
    const centre = shadowCentre(entry, state.time);
    const distance = Math.hypot(state.plane.x - centre.x, state.plane.y - centre.y) * KM_PER_PX;
    const sky = skyFrom(entry, state.plane.x, state.plane.y, state.time);
    return `The plane is ${Math.round(distance)} kilometres from the middle of the Moon's shadow, heading ${Math.round(state.plane.heading / DEG)} degrees. ${sky.kind === "none" ? "The Sun is uncovered." : `${Math.round(sky.covered * 100)} percent of the Sun is covered (${sky.kind}).`} Watched ${(state.watched / 60).toFixed(1)} of ${entry.minutes} minutes.`;
  },
  science: {
    idea: "The Sun always lights half of the Moon. As the Moon goes round Earth we see more or less of that lit half: the phases. An eclipse needs the Sun, Earth and Moon in a perfect line, which happens only when the Moon crosses Earth's path at new or full moon, because its orbit is tilted. The Sun is 400 times wider than the Moon but about 400 times farther away, so they look almost the same size, and the Moon's dark shadow on Earth is only a couple of hundred kilometres wide.",
    formula: "Lit part = (1 − cos E) / 2.  Umbra width at Earth: r = R_moon − (R_sun − R_moon) × d / D_sun (below zero: a ring of fire).  The Moon's tilt: 5.1°.",
    explain: (state, level) => {
      const entry = eclipseLevelOf(level);
      if (entry.mode === "sky") {
        const items = [
          { label: "The Moon's angle from the Sun", value: `${Math.round(state.elongation / DEG)}° (${PHASE_WORDS[moonPhaseAt(state.elongation)]})` },
          { label: "Lit part of its face", value: `${Math.round(calculateIlluminatedFraction(state.elongation) * 100)}%` },
        ];
        if (entry.node !== undefined) {
          const node = nodeAfter(entry.node, state.months);
          items.push({ label: "Crossing points from the Sun line", value: `${Math.round(Math.min(wrap(node), wrap(-node)) / DEG)}° (eclipses need under about 17° for the Sun, 11° for the Moon)` });
          items.push({ label: "Turn per month", value: `${(NODE_SHIFT_PER_MONTH / DEG).toFixed(1)}°` });
        }
        return items;
      }
      const size = calculateMoonShadowOnEarth(entry.moonDistance);
      return [
        { label: "Moon's distance", value: `${Math.round(entry.moonDistance / 1e6) * 1000} km (average ${Math.round(EARTH_MOON_DISTANCE / 1e6) * 1000} km)` },
        { label: size.umbra > 0 ? "Dark middle (umbra) width" : "Ring-of-fire zone width", value: `${Math.round((2 * Math.abs(size.umbra)) / 1000)} km` },
        { label: "Half-shadow width", value: `${Math.round((2 * size.penumbra) / 1000)} km` },
        { label: "Shadow's speed over the sea", value: `${Math.round(shadowSpeed(entry.moonDistance))} m/s; the plane flies at ${PLANE_SPEED} m/s` },
        { label: "Watched", value: `${(state.watched / 60).toFixed(1)} min` },
      ];
    },
    assumptions: "Sizes and distances of the Sun, Moon and Earth are real; the Earth's orbit is a circle. The top view is not to scale: the Moon really orbits about 30 Earth-widths away. The tilt in the side view is drawn bigger. The calendar steps by the Sun's average turn past the crossing points (30.7° a month). The map is a flat patch of ocean 4000 km wide; the shadow keeps the same size and speed across it (the speed for a place on the equator with the Sun overhead), and time runs 180 times faster. Real shadows curve and stretch across the round Earth.",
  },
};
