import { drawBackdrop, drawLabel, drawParticles, drawWrappedLabel } from "../../game-engine/arcade/art/backdrop";
import { createRandom, emitParticles, stepParticles, type Particle } from "../../game-engine/arcade/art/motion";
import { drawArt } from "../../game-engine/arcade/art/shapes";
import { POINTER_DOWN, POINTER_UP, STAGE_HEIGHT, STAGE_WIDTH, type ArcadeGameDefinition, type ArcadeInput } from "../../game-engine/arcade/arcadeTypes";
import { characterPicture } from "../../game-engine/arcade/cast";
import type { SoundEffect } from "../../services/audio/arcadeAudio";
import { DIAMOND_KITE, calculateKiteCoefficients, calculateKiteEquilibrium, calculateKiteForces, calculateStallAngle, stepKite, type KiteState } from "../../physics/fluids";

/**
 * Kite Festival (ROADMAP task 204). Fly a kite through gusts and lulls to collect ribbons. You change only the
 * kite's tilt on its line (the bridle). More tilt meets the wind at a bigger angle (angle of attack), so the kite
 * gets more lift and climbs, and as it climbs the angle shrinks again, so it settles higher. Tilt it too far and the
 * flow breaks away from the back of the kite (the stall): the lift drops, the drag jumps and the kite sinks. Strong
 * gusts pull hard on the line, so flatten the kite before the line snaps. The kite moves on its line
 * (src/physics/fluids/kite.ts) and settles where tan φ = (L − m g) / D.
 */

const KITE = DIAMOND_KITE;
const DEG = Math.PI / 180;
export const FLYER = Object.freeze({ x: 110, y: 470 });
const LINE_PX = 360;
export const TILT_MIN = 10;
export const TILT_MAX = 100;
/** The line breaks above this pull, N. */
export const LINE_STRENGTH = 30;
/** Below this elevation the kite hits the bushes. */
export const CRASH_ELEVATION = 6 * DEG;
const RIBBON_REACH = 2.5 * DEG;
const SUBSTEPS = 4;
const START_ABOVE = 15 * DEG;

export interface KiteDay {
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  /** Wind keyframes [time s, speed m/s], straight lines between them. */
  readonly wind: readonly (readonly [number, number])[];
  /** Ribbon elevations in degrees, collected in order. */
  readonly ribbons: readonly number[];
  readonly seconds: number;
  /** Bridle tilt at the start, degrees. */
  readonly startTilt: number;
}

export const KITE_DAYS: readonly KiteDay[] = Object.freeze([
  { id: "first-flight", title: "First flight", goal: "A steady breeze. Tilt the kite more to climb, less to sink, and catch each ribbon!", wind: [[0, 6]], ribbons: [45, 62], seconds: 50, startTilt: 30 },
  { id: "up-and-down", title: "Up and down", goal: "High, low, then high again.", wind: [[0, 6]], ribbons: [64, 25, 58], seconds: 60, startTilt: 50 },
  { id: "gentle-breeze", title: "Gentle breeze", goal: "Only a light wind today. Climb as high as you can, but don't stall!", wind: [[0, 3.5]], ribbons: [44, 25], seconds: 60, startTilt: 30 },
  { id: "the-lull", title: "The lull", goal: "The wind will drop for a while. Keep the kite flying!", wind: [[0, 6], [10, 6], [13, 3.2], [25, 3.2], [28, 6]], ribbons: [60, 25, 62], seconds: 60, startTilt: 40 },
  { id: "gusty-day", title: "Gusty day", goal: "Strong gusts! Use them to climb, but don't let the line snap.", wind: [[0, 5], [8, 5], [10, 11], [18, 11], [20, 5], [30, 5], [32, 11]], ribbons: [55, 68, 40, 66], seconds: 60, startTilt: 40 },
  { id: "storm-front", title: "Storm front", goal: "Very windy! Catch the ribbons without snapping the line.", wind: [[0, 9], [6, 12]], ribbons: [50, 70, 35], seconds: 50, startTilt: 70 },
  { id: "changing-sky", title: "Changing sky", goal: "Calm, then gusty, then calm again. Keep an eye on the windsock!", wind: [[0, 4], [12, 4], [15, 9], [27, 9], [30, 4]], ribbons: [42, 62, 70, 30, 50], seconds: 70, startTilt: 35 },
  { id: "festival-finale", title: "Festival finale", goal: "The big show! Six ribbons through a lull and a storm.", wind: [[0, 6], [8, 6], [11, 3.5], [20, 3.5], [23, 11], [33, 11], [36, 6]], ribbons: [50, 66, 30, 52, 70, 28], seconds: 80, startTilt: 35 },
]);

export const kiteDayOf = (level: number): KiteDay => KITE_DAYS[Math.min(KITE_DAYS.length - 1, Math.max(0, level))] as KiteDay;

/** Wind speed (m/s) at time t. */
export function windAt(day: KiteDay, t: number): number {
  const keys = day.wind;
  if (t <= (keys[0] as readonly [number, number])[0]) return (keys[0] as readonly [number, number])[1];
  for (let i = 1; i < keys.length; i += 1) {
    const [t1, w1] = keys[i] as readonly [number, number];
    const [t0, w0] = keys[i - 1] as readonly [number, number];
    if (t <= t1) return w0 + ((w1 - w0) * (t - t0)) / (t1 - t0);
  }
  return (keys[keys.length - 1] as readonly [number, number])[1];
}

export interface KiteGameState {
  readonly kite: KiteState;
  /** Bridle tilt (angle between line and kite), whole degrees. */
  readonly tilt: number;
  /** Angle of attack now, rad. */
  readonly alpha: number;
  readonly dragging: boolean;
  readonly time: number;
  readonly ribbon: number;
  readonly stalls: number;
  readonly stalled: boolean;
  readonly tension: number;
  readonly maxTension: number;
  readonly ended: "crash" | "snap" | "time" | null;
  readonly fx: readonly Particle[];
  readonly emissions: number;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

export function createKiteDay(level: number): KiteGameState {
  const day = kiteDayOf(level);
  // A helper lets go of the kite a little above where it will settle.
  const kite = { elevation: Math.min(80 * DEG, (calculateKiteEquilibrium(KITE, day.startTilt * DEG, windAt(day, 0)) ?? 20 * DEG) + START_ABOVE), rate: 0 };
  const forces = calculateKiteForces(KITE, kite, day.startTilt * DEG, windAt(day, 0));
  return { kite, tilt: day.startTilt, alpha: forces.angleOfAttack, dragging: false, time: 0, ribbon: 0, stalls: 0, stalled: forces.stalled, tension: forces.tension, maxTension: forces.tension, ended: null, fx: [], emissions: 0, events: [] };
}

function addEvent(events: KiteGameState["events"], effect: SoundEffect): KiteGameState["events"] {
  const id = (events[events.length - 1]?.id ?? 0) + 1;
  return [...events, { id, effect }].slice(-8);
}

export const kiteSpot = (elevation: number) => ({ x: FLYER.x + LINE_PX * Math.cos(elevation), y: FLYER.y - LINE_PX * Math.sin(elevation) });
export const SLIDER = Object.freeze({ x: 640, top: 110, bottom: 290 });
export const tiltY = (tilt: number) => SLIDER.bottom - ((tilt - TILT_MIN) / (TILT_MAX - TILT_MIN)) * (SLIDER.bottom - SLIDER.top);
export const tiltAtY = (y: number) => Math.round(Math.min(TILT_MAX, Math.max(TILT_MIN, TILT_MIN + ((SLIDER.bottom - y) / (SLIDER.bottom - SLIDER.top)) * (TILT_MAX - TILT_MIN))));

export function stepKiteDay(state: KiteGameState, input: ArcadeInput, dt: number, level: number): KiteGameState {
  const day = kiteDayOf(level);
  if (state.ended || state.ribbon >= day.ribbons.length) return state;
  let { tilt, dragging, ribbon, stalls, events, fx, emissions, maxTension } = state;
  const pointer = input.pointer;
  if (input.pressed.has("more-angle")) tilt = Math.min(TILT_MAX, tilt + 1);
  if (input.pressed.has("less-angle")) tilt = Math.max(TILT_MIN, tilt - 1);
  if (input.pressed.has(POINTER_DOWN) && pointer && Math.abs(pointer.x - SLIDER.x) < 70 && pointer.y > SLIDER.top - 30 && pointer.y < SLIDER.bottom + 30) dragging = true;
  if (dragging && pointer?.down) tilt = tiltAtY(pointer.y);
  if (input.pressed.has(POINTER_UP) || !pointer?.down) dragging = false;
  if (tilt !== state.tilt) events = addEvent(events, "tap");

  let kite = state.kite;
  let forces = calculateKiteForces(KITE, kite, tilt * DEG, windAt(day, state.time));
  const h = dt / SUBSTEPS;
  for (let i = 0; i < SUBSTEPS; i += 1) {
    const t = state.time + h * i;
    kite = stepKite(KITE, kite, tilt * DEG, windAt(day, t), h);
    forces = calculateKiteForces(KITE, kite, tilt * DEG, windAt(day, t + h));
    maxTension = Math.max(maxTension, forces.tension);
  }
  const time = state.time + dt;
  const tension = forces.tension;
  const alpha = forces.angleOfAttack;
  const stalled = forces.stalled;
  if (stalled && !state.stalled) {
    stalls += 1;
    events = addEvent(events, "lose");
  }
  const target = day.ribbons[ribbon];
  if (target !== undefined && Math.abs(kite.elevation - target * DEG) <= RIBBON_REACH) {
    ribbon += 1;
    emissions += 1;
    const spot = kiteSpot(kite.elevation);
    fx = emitParticles(fx, { x: spot.x, y: spot.y, count: 18, speed: 180, spread: Math.PI * 2, life: 1, size: 7, colours: ["#ff6b5a", "#ffd23f", "#7b5cff", "#3ed6a5"], shape: "star" }, createRandom(emissions * 7919 + level));
    events = addEvent(events, ribbon >= day.ribbons.length ? "win" : "catch");
  }
  let ended: KiteGameState["ended"] = null;
  if (kite.elevation <= CRASH_ELEVATION) ended = "crash";
  else if (tension > LINE_STRENGTH) ended = "snap";
  else if (time >= day.seconds && ribbon < day.ribbons.length) ended = "time";
  if (ended && ended !== "time") events = addEvent(events, ended === "crash" ? "bounce" : "pop");
  return { kite, tilt, alpha, dragging, time, ribbon, stalls, stalled, tension, maxTension, ended, fx: stepParticles(fx, dt, 120, 0.8), emissions, events };
}

function verdict(state: KiteGameState, level: number) {
  const day = kiteDayOf(level);
  if (state.ribbon >= day.ribbons.length) return { status: "won" as const, message: `All ${day.ribbons.length} ribbons! ${state.stalls === 0 ? "And not a single stall." : ""}`.trim() };
  if (state.ended === "crash") return { status: "lost" as const, message: state.stalled ? "Crash! The kite stalled: too steep, so the air stopped flowing smoothly over it and the lift dropped." : "Crash! Not enough lift to hold the kite up: it met the wind too flat. Tilt it more, but keep the angle gauge out of the red." };
  if (state.ended === "snap") return { status: "lost" as const, message: `Snap! The line pulled ${state.tension.toFixed(0)} N. Change the tilt slowly, and flatten the kite in strong wind to pull less.` };
  if (state.ended === "time") return { status: "lost" as const, message: `The festival is over: ${state.ribbon} of ${day.ribbons.length} ribbons.` };
  if (state.stalled) return { status: "playing" as const, message: "Stall! The kite meets the wind too steeply. Flatten it!" };
  if (state.tension > LINE_STRENGTH * 0.8) return { status: "playing" as const, message: "The line is straining! Flatten the kite." };
  return { status: "playing" as const, message: "Fly up or down to the next ribbon." };
}

// ---------- drawing ----------

function drawKite(context: CanvasRenderingContext2D, x: number, y: number, faceAngle: number, stalled: boolean, time: number): void {
  // Side-on kite: its face is tipped up from the horizontal by `faceAngle` (rad), nose into the wind.
  context.save();
  context.translate(x, y);
  context.rotate(Math.PI + faceAngle);
  const wobble = stalled ? Math.sin(time * 18) * 0.15 : 0;
  context.rotate(wobble);
  context.fillStyle = "#ff6b5a";
  context.strokeStyle = "#1d2440";
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(30, 0);
  context.lineTo(0, -16);
  context.lineTo(-18, 0);
  context.lineTo(0, 16);
  context.closePath();
  context.fill();
  context.stroke();
  context.fillStyle = "#ffd23f";
  context.beginPath();
  context.moveTo(30, 0);
  context.lineTo(0, -16);
  context.lineTo(0, 16);
  context.closePath();
  context.fill();
  context.restore();
  // Tail streams downwind.
  context.strokeStyle = "#7b5cff";
  context.lineWidth = 3;
  context.beginPath();
  context.moveTo(x, y);
  for (let i = 1; i <= 6; i += 1) context.lineTo(x + i * 9, y + 10 + i * 4 + Math.sin(time * 6 + i) * 4);
  context.stroke();
}

function drawKiteDay(context: CanvasRenderingContext2D, state: KiteGameState, _input: ArcadeInput, frame: { time: number; reducedMotion: boolean }, level: number): void {
  const day = kiteDayOf(level);
  const wind = windAt(day, state.time);
  const motion = frame.reducedMotion ? 0 : state.time;
  drawBackdrop(context, "day", { width: STAGE_WIDTH, height: STAGE_HEIGHT, horizon: FLYER.y, time: frame.time * (wind / 6), reducedMotion: frame.reducedMotion });
  context.fillStyle = "#7fd0a0";
  context.fillRect(0, FLYER.y, STAGE_WIDTH, STAGE_HEIGHT - FLYER.y);
  // Bushes that end a low kite.
  context.fillStyle = "#2f7a3a";
  const crash = kiteSpot(CRASH_ELEVATION);
  for (let x = 250; x < 560; x += 34) {
    context.beginPath();
    context.arc(x, FLYER.y - 6, 22, Math.PI, 0);
    context.fill();
  }
  drawLabel(context, "bushes", (crash.x + 250) / 2, FLYER.y - 44, "day");
  // Wind streaks, faster in stronger wind.
  if (!frame.reducedMotion) {
    context.strokeStyle = "rgb(255 255 255 / 70%)";
    context.lineWidth = 2;
    for (let i = 0; i < 9; i += 1) {
      const y = 70 + i * 40;
      const x = ((i * 137 + motion * wind * 40) % (STAGE_WIDTH + 120)) - 60;
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(x + 20 + wind * 5, y);
      context.stroke();
    }
  }
  // The circle the kite can fly on.
  context.setLineDash([3, 9]);
  context.strokeStyle = "rgb(29 36 64 / 30%)";
  context.lineWidth = 2;
  context.beginPath();
  context.arc(FLYER.x, FLYER.y, LINE_PX, -Math.PI / 2, 0);
  context.stroke();
  context.setLineDash([]);
  // Ribbons: the next one bright, later ones faint.
  day.ribbons.forEach((elevation, index) => {
    if (index < state.ribbon) return;
    const spot = kiteSpot(elevation * DEG);
    context.globalAlpha = index === state.ribbon ? 1 : 0.35;
    context.fillStyle = ["#ff8fb1", "#ffd23f", "#3ed6a5", "#7b5cff"][index % 4] as string;
    context.beginPath();
    context.moveTo(spot.x - 12, spot.y - 6);
    context.quadraticCurveTo(spot.x, spot.y - 18 + Math.sin(motion * 3 + index) * 4, spot.x + 12, spot.y - 6);
    context.lineTo(spot.x + 6, spot.y + 16);
    context.lineTo(spot.x, spot.y + 4);
    context.lineTo(spot.x - 6, spot.y + 16);
    context.closePath();
    context.fill();
    if (index === state.ribbon) drawLabel(context, `${elevation}°`, spot.x + 34, spot.y - 4, "day");
    context.globalAlpha = 1;
  });

  // Line, kite and flyer.
  const spot = kiteSpot(state.kite.elevation);
  const strain = state.tension / LINE_STRENGTH;
  context.strokeStyle = strain > 0.8 ? "#e2463b" : "#1d2440";
  context.lineWidth = strain > 0.8 ? 3 : 1.5;
  context.beginPath();
  context.moveTo(FLYER.x, FLYER.y - 40);
  context.lineTo(spot.x, spot.y);
  context.stroke();
  // The kite's face makes angle γ with the line, so it is tipped γ − φ from the horizontal.
  drawKite(context, spot.x, spot.y, state.tilt * DEG - state.kite.elevation, state.stalled, motion);
  drawArt(context, characterPicture("bubbles", state.ended ? "oops" : state.ribbon >= day.ribbons.length ? "happy" : state.stalled ? "surprised" : "idle"), FLYER.x - 20, FLYER.y - 30, 76);
  drawParticles(context, state.fx);

  // Windsock and wind speed.
  const sock = { x: 800, y: 280 };
  context.fillStyle = "#4a5578";
  context.fillRect(sock.x - 2, sock.y, 4, FLYER.y - sock.y);
  const droop = Math.max(0, 1 - wind / 8);
  context.fillStyle = "#ff9f43";
  context.beginPath();
  context.moveTo(sock.x, sock.y - 8);
  context.lineTo(sock.x + 60 * Math.cos(droop), sock.y - 3 + 60 * Math.sin(droop));
  context.lineTo(sock.x + 60 * Math.cos(droop), sock.y + 3 + 60 * Math.sin(droop));
  context.lineTo(sock.x, sock.y + 8);
  context.fill();
  const soon = windAt(day, state.time + 2.5);
  drawLabel(context, `Wind ${wind.toFixed(1)} m/s${soon > wind + 1.5 ? " · gust coming!" : soon < wind - 1.5 ? " · dropping…" : ""}`, sock.x, sock.y - 40, "day");

  // Tilt slider.
  context.fillStyle = "rgb(255 255 255 / 65%)";
  context.beginPath();
  context.roundRect(SLIDER.x - 18, SLIDER.top - 18, 36, SLIDER.bottom - SLIDER.top + 36, 18);
  context.fill();
  context.fillStyle = state.stalled ? "#e2463b" : "#ffd23f";
  context.beginPath();
  context.arc(SLIDER.x, tiltY(state.tilt), 15, 0, 2 * Math.PI);
  context.fill();
  context.strokeStyle = "#1d2440";
  context.lineWidth = 2;
  context.stroke();
  drawLabel(context, `Kite tilt ${state.tilt}°`, SLIDER.x, SLIDER.top - 40, "day");
  // Angle-of-attack gauge: 0 to 40°, red past the stall.
  const gauge = { x: 745, y: 175, r: 40 };
  const stall = calculateStallAngle(KITE) / DEG;
  const toGauge = (degrees: number) => Math.PI + (Math.min(40, Math.max(0, degrees)) / 40) * Math.PI;
  context.lineWidth = 10;
  context.strokeStyle = "rgb(255 255 255 / 80%)";
  context.beginPath();
  context.arc(gauge.x, gauge.y, gauge.r, Math.PI, toGauge(stall));
  context.stroke();
  context.strokeStyle = "#e2463b";
  context.beginPath();
  context.arc(gauge.x, gauge.y, gauge.r, toGauge(stall), 2 * Math.PI);
  context.stroke();
  const needle = toGauge(state.alpha / DEG);
  context.strokeStyle = "#1d2440";
  context.lineWidth = 3;
  context.beginPath();
  context.moveTo(gauge.x, gauge.y);
  context.lineTo(gauge.x + (gauge.r + 6) * Math.cos(needle), gauge.y + (gauge.r + 6) * Math.sin(needle));
  context.stroke();
  drawLabel(context, `Angle to the wind ${Math.round(state.alpha / DEG)}°${state.stalled ? " · STALL" : ""}`, gauge.x, gauge.y + 24, "day");

  drawWrappedLabel(context, verdict(state, level).message, 300, 522, "day", 52);
}

/** Elevation the kite would settle at with this angle and wind (or null if it comes down). */
export const settleElevation = (tilt: number, wind: number) => calculateKiteEquilibrium(KITE, tilt * DEG, wind);

export const kiteFestival: ArcadeGameDefinition<KiteGameState> = {
  id: "kite-festival",
  title: "Kite Festival",
  worldId: "fluids",
  host: "bubbles",
  theme: "day",
  music: "sunny",
  howToPlay: "Drag the kite-tilt slider up to tilt the kite more into the wind (it climbs) or down to flatten it (it sinks). Keep the angle gauge out of the red stall zone, and flatten the kite in strong gusts. Keys: Up and Down change the tilt.",
  levels: KITE_DAYS.map((day) => ({ id: day.id, title: day.title, goal: day.goal })),
  actions: [
    { id: "more-angle", label: "Steeper", keys: ["ArrowUp", "w", "W"], touchButton: true },
    { id: "less-angle", label: "Flatter", keys: ["ArrowDown", "s", "S"], touchButton: true },
  ],
  guess: {
    prompt: "Where will the kite settle with its starting angle? Tap that spot on its dotted circle.",
    start: kiteSpot(45 * DEG),
    goodWithin: 45,
    answer: (_state, level) => {
      const day = kiteDayOf(level);
      return kiteSpot(settleElevation(day.startTilt, windAt(day, 0)) ?? 0);
    },
  },
  timing: { fixedTimeStepSeconds: 1 / 60 },
  create: createKiteDay,
  step: stepKiteDay,
  verdict,
  stars: (state, _level, goodGuess) => Math.min(3, 1 + (state.stalls === 0 ? 1 : 0) + (goodGuess ? 1 : 0)) as 1 | 2 | 3,
  hud: (state, level) => {
    const day = kiteDayOf(level);
    return {
      goal: { done: state.ribbon, total: day.ribbons.length, label: "Ribbons" },
      meter: { label: "Line pull", value: Math.min(1, state.tension / LINE_STRENGTH), text: `${state.tension.toFixed(0)} of ${LINE_STRENGTH} N` },
    };
  },
  draw: drawKiteDay,
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const day = kiteDayOf(level);
    const next = day.ribbons[state.ribbon];
    return `Wind ${windAt(day, state.time).toFixed(1)} metres per second. Kite tilt ${state.tilt} degrees, meeting the wind at ${Math.round(state.alpha / DEG)} degrees${state.stalled ? ", stalled" : ""}. The kite flies ${Math.round(state.kite.elevation / DEG)} degrees up${next !== undefined ? `; the next ribbon is at ${next} degrees` : ""}. Line pull ${state.tension.toFixed(0)} newtons. ${Math.max(0, Math.ceil(day.seconds - state.time))} seconds left.`;
  },
  science: {
    idea: "A kite tipped up into the wind turns the air downwards, and the air pushes the kite up and back: lift and drag. More angle means more lift, until the air can't follow the kite's back any more and breaks away: the stall. Lift is not about air 'having to meet up' at the back of the kite; it comes from turning the airflow.",
    formula: "Lift L = ½ ρ v² S C_L,  drag D = ½ ρ v² S C_D.  C_L ≈ a α up to the stall.  The kite settles where tan φ = (L − m g) / D.",
    explain: (state, level) => {
      const day = kiteDayOf(level);
      const wind = windAt(day, state.time);
      const coefficients = calculateKiteCoefficients(KITE, state.alpha);
      const settle = settleElevation(state.tilt, wind);
      return [
        { label: "Kite", value: `${KITE.mass * 1000} g, ${KITE.area} m², on ${KITE.lineLength} m of line` },
        { label: "Tilt and wind now", value: `tilt ${state.tilt}° in ${wind.toFixed(1)} m/s` },
        { label: "Angle of attack", value: `${(state.alpha / DEG).toFixed(1)}° (tilt − elevation, plus the effect of the kite's own motion)` },
        { label: "Lift and drag numbers", value: `C_L ${coefficients.lift.toFixed(2)}, C_D ${coefficients.drag.toFixed(2)}${coefficients.stalled ? " (stalled)" : ""}` },
        { label: "Stall angle", value: `${(calculateStallAngle(KITE) / DEG).toFixed(1)}°` },
        { label: "Where it would settle", value: settle === null ? "it can't stay up: lift is less than its weight" : `${(settle / DEG).toFixed(0)}° up` },
        { label: "Biggest line pull", value: `${state.maxTension.toFixed(1)} N (snaps at ${LINE_STRENGTH} N)` },
      ];
    },
    assumptions: "A side view: the kite moves only up and down its circle. The bridle holds the kite at a set tilt to its line, so its angle to the wind is the tilt minus the line's elevation (plus a little from its own motion). Lift rises in a straight line with angle up to a sharp stall at about 24°; after it, lift drops to just over half and drag jumps like a flat plate's. The wind is the same at every height and gusts ramp up over a couple of seconds. The line is straight, never sags and weighs nothing.",
  },
};
