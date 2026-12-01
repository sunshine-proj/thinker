import { drawBackdrop, drawLabel, drawParticles, drawWrappedLabel } from "../../game-engine/arcade/art/backdrop";
import { createRandom, emitParticles, stepParticles, type Particle } from "../../game-engine/arcade/art/motion";
import { drawArt } from "../../game-engine/arcade/art/shapes";
import { POINTER_DOWN, POINTER_UP, STAGE_HEIGHT, STAGE_WIDTH, type ArcadeFrame, type ArcadeGameDefinition, type ArcadeInput } from "../../game-engine/arcade/arcadeTypes";
import { characterPicture } from "../../game-engine/arcade/cast";
import type { SoundEffect } from "../../services/audio/arcadeAudio";
import {
  calculateElectronWavelengthFromVoltage,
  calculateEnvelopeHalfWidth,
  calculateFirstDarkStripe,
  calculatePatternOverlap,
  calculateStripeSpacing,
  calculateTwoSlitIntensity,
  createHitSampler,
  sampleHit,
  type HitSampler,
  type TwoSlitSetup,
} from "../../physics/quantum";

/**
 * Double-Slit Paintball (ROADMAP task 200). Electrons are fired one at a time at two slits. Each one lands as a
 * single dot, at a random place drawn from the true two-slit intensity (src/physics/quantum/twoSlit.ts), and dot by
 * dot the stripes appear: each electron behaves like a wave that went through both slits. Set the slit spacing, the
 * slit width and the electrons' speed (their wavelength, λ = h / p) to paint the target pattern. Watch which slit
 * each electron uses, and the stripes vanish.
 */

const UM = 1e-6;
export const DISTANCE = 1;
/** The wall shows ±600 µm. */
export const HALF_WALL = 600 * UM;
export const WALL = Object.freeze({ x: 600, mid: 270, half: 220 });
export const BARRIER = Object.freeze({ x: 330 });
/** Slits are drawn 60 px per µm. */
const SLIT_PX = 60;
export const GUN = Object.freeze({ x: 80, y: 270 });
export const EYE = Object.freeze({ x: 330, y: 470 });
export const NEEDED_DOTS = 600;
const FIRE_RATE = 90;
export const OVERLAP_TO_WIN = 0.85;
/** Patterns are compared over the middle two-thirds of the wall, where the dots are thickest. */
export const JUDGED_HALF = 400 * UM;

export const LIMITS = Object.freeze({ d: [0.4, 4], a: [0.1, 1], v: [50, 800] as const });
const STEPS = Object.freeze({ d: 0.05, a: 0.02, v: 10 });

export interface SlitSettings {
  /** Slit spacing and width (µm), accelerating voltage (V), which-slit detector. */
  readonly d: number;
  readonly a: number;
  readonly v: number;
  readonly detector: boolean;
}

export interface PaintLevel {
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  readonly target: SlitSettings;
  readonly start: SlitSettings;
  readonly knobs: readonly ("d" | "a" | "v" | "detector")[];
  /** Electrons in the box. */
  readonly electrons: number;
}

const T = (d: number, a: number, v: number, detector = false): SlitSettings => ({ d, a, v, detector });

export const PAINT_LEVELS: readonly PaintLevel[] = Object.freeze([
  { id: "first-stripes", title: "First stripes", goal: "Drag the slits closer together or further apart until the stripes match the target. Then hold Fire!", target: T(1, 0.2, 200), start: T(2, 0.2, 200), knobs: ["d"], electrons: 2400 },
  { id: "wide-stripes", title: "Wide stripes", goal: "The target's stripes are far apart. Which way should the slits move?", target: T(0.6, 0.2, 200), start: T(1.5, 0.2, 200), knobs: ["d"], electrons: 2400 },
  { id: "narrow-slits", title: "The hump", goal: "Now change the slit WIDTH: it sets how wide the bright hump is.", target: T(1.2, 0.4, 200), start: T(1.2, 0.16, 200), knobs: ["a"], electrons: 2400 },
  { id: "both-knobs", title: "Both knobs", goal: "Match the stripes with the spacing and the hump with the width.", target: T(1.6, 0.3, 200), start: T(0.8, 0.5, 200), knobs: ["d", "a"], electrons: 3000 },
  { id: "faster-electrons", title: "Faster electrons", goal: "The slits are fixed. Turn the gun's dial: faster electrons have shorter waves.", target: T(1, 0.2, 500), start: T(1, 0.2, 100), knobs: ["v"], electrons: 2400 },
  { id: "peek-slits", title: "Peek at the slits", goal: "The target has NO stripes. What happens if you watch which slit each electron goes through?", target: T(1, 0.24, 200, true), start: T(1.5, 0.24, 200), knobs: ["d", "detector"], electrons: 2400 },
  { id: "mystery", title: "Mystery mural", goal: "Spacing, width and speed: match the mystery pattern.", target: T(2, 0.36, 300), start: T(1, 0.2, 150), knobs: ["d", "a", "v"], electrons: 3600 },
  { id: "grand-mural", title: "Grand mural", goal: "Everything is yours, including the detector. Paint the big mural!", target: T(2.5, 0.5, 120), start: T(1.2, 0.3, 300, true), knobs: ["d", "a", "v", "detector"], electrons: 3600 },
]);

export const paintLevelOf = (level: number): PaintLevel => PAINT_LEVELS[Math.min(PAINT_LEVELS.length - 1, Math.max(0, level))] as PaintLevel;

export const setupFor = (settings: SlitSettings): TwoSlitSetup => ({
  wavelength: calculateElectronWavelengthFromVoltage(settings.v),
  separation: settings.d * UM,
  width: settings.a * UM,
  distance: DISTANCE,
  detector: settings.detector,
});

/** How alike the two patterns are on the wall (1: identical). */
export const matchOf = (settings: SlitSettings, target: SlitSettings): number => calculatePatternOverlap(setupFor(settings), setupFor(target), JUDGED_HALF);

const samplers = new Map<string, HitSampler>();
function samplerFor(settings: SlitSettings): HitSampler {
  const key = JSON.stringify(settings);
  let sampler = samplers.get(key);
  if (!sampler) {
    if (samplers.size > 40) samplers.clear();
    sampler = createHitSampler(setupFor(settings), HALF_WALL, 2001);
    samplers.set(key, sampler);
  }
  return sampler;
}

export const wallY = (y: number) => WALL.mid - (y / HALF_WALL) * WALL.half;

/** Why a pattern doesn't match yet, in words. */
export function patternHint(settings: SlitSettings, target: SlitSettings): string {
  const mine = setupFor(settings);
  const goal = setupFor(target);
  if (target.detector !== settings.detector) return target.detector ? "Your dots make stripes, but the target has none. Something must spoil the interference…" : "The target has stripes, but you are watching the slits. Switch the detector off!";
  const stripes = calculateStripeSpacing(mine) / calculateStripeSpacing(goal);
  const hump = calculateEnvelopeHalfWidth(mine) / calculateEnvelopeHalfWidth(goal);
  if (!target.detector && Math.abs(stripes - 1) > 0.04) return stripes < 1 ? "Your stripes are too close together: bring the slits closer (or slow the electrons down)." : "Your stripes are too far apart: move the slits further apart (or speed the electrons up).";
  if (Math.abs(hump - 1) > 0.04) return hump < 1 ? "Your bright hump is too narrow: make the slits narrower." : "Your bright hump is too wide: make the slits wider.";
  return "Very close! Fine-tune a little.";
}

export interface PaintState {
  readonly settings: SlitSettings;
  /** The knobs' exact positions; `settings` is these snapped to the notches. */
  readonly raw: SlitSettings;
  readonly dots: readonly { readonly y: number; readonly jitter: number }[];
  readonly fired: number;
  readonly carry: number;
  readonly checked: boolean;
  readonly matched: boolean;
  readonly dragging: "slits" | "width" | "gun" | null;
  readonly time: number;
  readonly message: string;
  readonly fx: readonly Particle[];
  readonly emissions: number;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

export function createPaint(level: number): PaintState {
  const entry = paintLevelOf(level);
  return { settings: entry.start, raw: entry.start, dots: [], fired: 0, carry: 0, checked: false, matched: false, dragging: null, time: 0, message: entry.goal, fx: [], emissions: 0, events: [] };
}

function addEvent(events: PaintState["events"], effect: SoundEffect): PaintState["events"] {
  const id = (events[events.length - 1]?.id ?? 0) + 1;
  return [...events, { id, effect }].slice(-8);
}

const snap = (value: number, step: number) => Math.round(value / step) * step;
const clampTo = (value: number, [low, high]: readonly [number, number] | readonly number[]) => Math.min(high as number, Math.max(low as number, value));

/** Keeps settings inside the limits and the slits narrower than their spacing. */
export function tidy(settings: SlitSettings): SlitSettings {
  const d = Number(clampTo(snap(settings.d, STEPS.d), LIMITS.d).toFixed(2));
  const a = Number(clampTo(snap(settings.a, STEPS.a), [LIMITS.a[0] as number, Math.min(LIMITS.a[1] as number, d - 0.1)]).toFixed(2));
  return { d, a, v: clampTo(snap(settings.v, STEPS.v), LIMITS.v), detector: settings.detector };
}

export const slitY = (d: number) => ({ upper: WALL.mid - (d * SLIT_PX) / 2, lower: WALL.mid + (d * SLIT_PX) / 2 });
export const WIDTH_KNOB = Object.freeze({ x: 250, top: 120, bottom: 420 });
export const widthKnobY = (a: number) => WIDTH_KNOB.bottom - ((a - (LIMITS.a[0] as number)) / ((LIMITS.a[1] as number) - (LIMITS.a[0] as number))) * (WIDTH_KNOB.bottom - WIDTH_KNOB.top);
export const gunDialY = (v: number) => GUN.y + 90 - ((v - LIMITS.v[0]) / (LIMITS.v[1] - LIMITS.v[0])) * 180;

export function stepPaint(state: PaintState, input: ArcadeInput, dt: number, level: number): PaintState {
  const entry = paintLevelOf(level);
  let { settings, dots, fired, carry, checked, matched, dragging, message, events, fx, emissions } = state;
  const time = state.time + dt;
  const can = (knob: PaintLevel["knobs"][number]) => entry.knobs.includes(knob);
  if (matched) return { ...state, time, fx: stepParticles(fx, dt, 0, 1.5) };
  let next = state.raw;
  const pointer = input.pointer;
  if (input.pressed.has(POINTER_DOWN) && pointer) {
    const slits = slitY(settings.d);
    if (can("d") && Math.abs(pointer.x - BARRIER.x) < 40 && (Math.abs(pointer.y - slits.upper) < 30 || Math.abs(pointer.y - slits.lower) < 30)) dragging = "slits";
    else if (can("a") && Math.abs(pointer.x - WIDTH_KNOB.x) < 30 && pointer.y > WIDTH_KNOB.top - 20 && pointer.y < WIDTH_KNOB.bottom + 20) dragging = "width";
    else if (can("v") && Math.abs(pointer.x - GUN.x) < 60 && Math.abs(pointer.y - GUN.y) < 110) dragging = "gun";
    else if (can("detector") && Math.hypot(pointer.x - EYE.x, pointer.y - EYE.y) < 30) next = { ...next, detector: !next.detector };
  }
  if (dragging && pointer?.down) {
    if (dragging === "slits") next = { ...next, d: (2 * Math.abs(pointer.y - WALL.mid)) / SLIT_PX };
    if (dragging === "width") next = { ...next, a: (LIMITS.a[0] as number) + ((WIDTH_KNOB.bottom - pointer.y) / (WIDTH_KNOB.bottom - WIDTH_KNOB.top)) * ((LIMITS.a[1] as number) - (LIMITS.a[0] as number)) };
    if (dragging === "gun") next = { ...next, v: LIMITS.v[0] + ((GUN.y + 90 - pointer.y) / 180) * (LIMITS.v[1] - LIMITS.v[0]) };
  }
  if (input.pressed.has(POINTER_UP) || !pointer?.down) dragging = null;
  const hold = (up: string, down: string) => (input.held.has(up) ? 1 : 0) - (input.held.has(down) ? 1 : 0);
  if (can("d")) next = { ...next, d: next.d + hold("wider-apart", "closer") * 0.3 * dt };
  if (can("a")) next = { ...next, a: next.a + hold("wider-slits", "narrower-slits") * 0.12 * dt };
  if (can("v")) next = { ...next, v: next.v + hold("faster", "slower") * 60 * dt };
  if (can("detector") && input.pressed.has("detector")) next = { ...next, detector: !next.detector };
  // Held keys move less than a notch per frame, so the exact knob position is kept and only the notch is used.
  const raw = { d: clampTo(next.d, LIMITS.d), a: clampTo(next.a, LIMITS.a), v: clampTo(next.v, LIMITS.v), detector: next.detector };
  const tidied = tidy(raw);
  if (JSON.stringify(tidied) !== JSON.stringify(settings)) {
    settings = tidied;
    dots = [];
    checked = false;
    message = "New slits: the wall is wiped clean. Fire!";
    events = addEvent(events, "tap");
  }
  const firing = (input.held.has("fire") || input.held.has("fire-key")) && fired < entry.electrons;
  if (firing) {
    carry += FIRE_RATE * dt;
    const sampler = samplerFor(settings);
    const added: { y: number; jitter: number }[] = [];
    while (carry >= 1 && fired < entry.electrons) {
      carry -= 1;
      fired += 1;
      const random = createRandom(level * 1_000_003 + fired * 7919);
      added.push({ y: sampleHit(sampler, random()), jitter: random() });
    }
    if (added.length) {
      dots = [...dots, ...added].slice(-2000);
      const last = added[added.length - 1]!;
      emissions += 1;
      fx = emitParticles(fx, { x: WALL.x, y: wallY(last.y), count: 2, speed: 40, life: 0.3, size: 3, colours: ["#ffd23f"], shape: "spark" }, createRandom(emissions));
    }
  } else carry = 0;
  if (!checked && dots.length >= NEEDED_DOTS) {
    checked = true;
    const match = matchOf(settings, entry.target);
    if (match >= OVERLAP_TO_WIN) {
      matched = true;
      message = `It matches! ${dots.length} electrons, one dot each, and together they paint the pattern.`;
      events = addEvent(events, "win");
    } else {
      message = `Not the same pattern (match ${Math.round(match * 100)}%). ${patternHint(settings, entry.target)}`;
      events = addEvent(events, "lose");
    }
  }
  return { settings, raw, dots, fired, carry, checked, matched, dragging, time, message, fx: stepParticles(fx, dt, 0, 1.5), emissions, events };
}

function verdict(state: PaintState, level: number) {
  const entry = paintLevelOf(level);
  if (state.matched) return { status: "won" as const, message: state.message };
  if (state.fired >= entry.electrons && (state.checked || state.dots.length < NEEDED_DOTS)) return { status: "lost" as const, message: `Out of electrons. ${patternHint(state.settings, entry.target)}` };
  return { status: "playing" as const, message: state.message };
}

// ---------- drawing ----------

function drawPaint(context: CanvasRenderingContext2D, state: PaintState, _input: ArcadeInput, frame: ArcadeFrame, level: number): void {
  const entry = paintLevelOf(level);
  const s = state.settings;
  drawBackdrop(context, "night", { width: STAGE_WIDTH, height: STAGE_HEIGHT, horizon: STAGE_HEIGHT, time: frame.time, reducedMotion: frame.reducedMotion, hideSun: true });

  // The electron gun with its speed dial.
  context.fillStyle = "#8fa3c8";
  context.beginPath();
  context.roundRect(GUN.x - 44, GUN.y - 26, 88, 52, 12);
  context.fill();
  context.fillStyle = "#3f7fd1";
  context.fillRect(GUN.x + 40, GUN.y - 8, 26, 16);
  if (entry.knobs.includes("v")) {
    context.strokeStyle = "rgb(233 243 255 / 50%)";
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(GUN.x - 60, GUN.y - 90);
    context.lineTo(GUN.x - 60, GUN.y + 90);
    context.stroke();
    context.fillStyle = "#ffd23f";
    context.beginPath();
    context.arc(GUN.x - 60, gunDialY(s.v), 12, 0, 2 * Math.PI);
    context.fill();
  }
  drawLabel(context, `${s.v} V`, GUN.x, GUN.y + 46, "night");
  drawLabel(context, `λ = ${(calculateElectronWavelengthFromVoltage(s.v) * 1e12).toFixed(0)} pm`, GUN.x, GUN.y + 74, "night");

  // The barrier with two slits (drawn about 15 000 times bigger).
  const slits = slitY(s.d);
  const half = (s.a * SLIT_PX) / 2;
  context.fillStyle = "#c9d1e0";
  context.fillRect(BARRIER.x - 8, 40, 16, slits.upper - half - 40);
  context.fillRect(BARRIER.x - 8, slits.upper + half, 16, slits.lower - half - slits.upper - half);
  context.fillRect(BARRIER.x - 8, slits.lower + half, 16, 500 - slits.lower - half);
  if (entry.knobs.includes("d")) {
    for (const y of [slits.upper, slits.lower]) {
      context.strokeStyle = "#ffd23f";
      context.lineWidth = 3;
      context.beginPath();
      context.arc(BARRIER.x, y, 16, 0, 2 * Math.PI);
      context.stroke();
    }
  }
  drawLabel(context, `slits ${s.d.toFixed(2)} µm apart, ${s.a.toFixed(2)} µm wide`, BARRIER.x, 36 + 46, "night");
  if (entry.knobs.includes("a")) {
    context.strokeStyle = "rgb(233 243 255 / 50%)";
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(WIDTH_KNOB.x, WIDTH_KNOB.top);
    context.lineTo(WIDTH_KNOB.x, WIDTH_KNOB.bottom);
    context.stroke();
    context.fillStyle = "#3ed6a5";
    context.beginPath();
    context.arc(WIDTH_KNOB.x, widthKnobY(s.a), 12, 0, 2 * Math.PI);
    context.fill();
    drawLabel(context, "width", WIDTH_KNOB.x, WIDTH_KNOB.bottom + 24, "night");
  }
  if (entry.knobs.includes("detector") || s.detector) {
    context.fillStyle = s.detector ? "#ffffff" : "rgb(255 255 255 / 35%)";
    context.beginPath();
    context.ellipse(EYE.x, EYE.y, 24, 13, 0, 0, 2 * Math.PI);
    context.fill();
    context.fillStyle = s.detector ? "#3f7fd1" : "#5a6080";
    context.beginPath();
    context.arc(EYE.x, EYE.y, 8, 0, 2 * Math.PI);
    context.fill();
    drawLabel(context, s.detector ? "Watching the slits: ON" : "Watching the slits: off", EYE.x, EYE.y + 30, "night");
  }

  // The wall, its dots, and the target pattern beside it.
  context.fillStyle = "#151638";
  context.fillRect(WALL.x - 22, WALL.mid - WALL.half, 44, 2 * WALL.half);
  context.fillStyle = "#ffd23f";
  for (const dot of state.dots) context.fillRect(WALL.x - 20 + dot.jitter * 38, wallY(dot.y) - 1, 2.5, 2.5);
  const target = setupFor(entry.target);
  context.strokeStyle = "#3ed6a5";
  context.lineWidth = 2;
  context.beginPath();
  for (let i = 0; i <= 220; i += 1) {
    const y = -HALF_WALL + (2 * HALF_WALL * i) / 220;
    const x = WALL.x + 32 + 90 * calculateTwoSlitIntensity(target, y);
    if (i === 0) context.moveTo(x, wallY(y));
    else context.lineTo(x, wallY(y));
  }
  context.stroke();
  drawLabel(context, "Target", WALL.x + 70, WALL.mid - WALL.half - 4, "night");
  drawLabel(context, `${state.dots.length} dots`, WALL.x - 64, WALL.mid - WALL.half - 4, "night");
  // A streak for the newest electron.
  const newest = state.dots[state.dots.length - 1];
  if (newest && !frame.reducedMotion && state.fx.length > 0) {
    context.strokeStyle = "rgb(255 210 63 / 35%)";
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(GUN.x + 66, GUN.y);
    context.lineTo(BARRIER.x, WALL.mid);
    context.lineTo(WALL.x, wallY(newest.y));
    context.stroke();
  }
  drawParticles(context, state.fx);
  drawWrappedLabel(context, state.message, 400, STAGE_HEIGHT - 14, "night", 80);
  drawArt(context, characterPicture("nova", state.matched ? "happy" : state.checked ? "oops" : "idle"), 880, 90, 70);
}

export const doubleSlitPaintball: ArcadeGameDefinition<PaintState> = {
  id: "double-slit-paintball",
  title: "Double-Slit Paintball",
  worldId: "modern-physics",
  host: "nova",
  theme: "night",
  music: "night",
  howToPlay: "Drag a slit up or down to change the spacing, the green knob for the width, and the gun's dial for the speed; tap the eye to watch the slits. Hold Fire (Space). Keys: ↑ ↓ spacing, ← → width, Q E speed, P eye.",
  levels: PAINT_LEVELS.map((entry) => ({ id: entry.id, title: entry.title, goal: entry.goal })),
  actions: [
    { id: "wider-apart", label: "Slits apart", keys: ["ArrowUp"], hold: true },
    { id: "closer", label: "Slits closer", keys: ["ArrowDown"], hold: true },
    { id: "wider-slits", label: "Wider slits", keys: ["ArrowRight"], hold: true },
    { id: "narrower-slits", label: "Narrower slits", keys: ["ArrowLeft"], hold: true },
    { id: "faster", label: "Faster electrons", keys: ["e", "E"], hold: true },
    { id: "slower", label: "Slower electrons", keys: ["q", "Q"], hold: true },
    { id: "detector", label: "Watch the slits", keys: ["p", "P"] },
    { id: "fire-key", label: "Fire (keyboard)", keys: [" "], hold: true },
    { id: "fire", label: "Fire!", keys: ["f", "F"], hold: true, touchButton: true },
  ],
  guess: {
    prompt: "Look at the target: where will the first DARK gap above the middle be? Tap that spot on the wall.",
    start: { x: WALL.x, y: WALL.mid - 60 },
    goodWithin: 10,
    answer: (_state, level) => {
      const target = setupFor(paintLevelOf(level).target);
      return { x: WALL.x, y: wallY(target.detector ? calculateEnvelopeHalfWidth(target) : calculateFirstDarkStripe(target)) };
    },
  },
  timing: { fixedTimeStepSeconds: 1 / 60 },
  create: createPaint,
  step: stepPaint,
  verdict,
  stars: (state, _level, goodGuess) => Math.min(3, (state.fired <= NEEDED_DOTS + 30 ? 2 : 1) + (goodGuess ? 1 : 0)) as 1 | 2 | 3,
  hud: (state, level) => {
    const entry = paintLevelOf(level);
    return { meter: { label: "Electrons", value: 1 - state.fired / entry.electrons, text: `${entry.electrons - state.fired}` } };
  },
  draw: drawPaint,
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const entry = paintLevelOf(level);
    const s = state.settings;
    return `Electrons at ${s.v} volts (wavelength ${(calculateElectronWavelengthFromVoltage(s.v) * 1e12).toFixed(0)} picometres). Slits ${s.d.toFixed(2)} micrometres apart and ${s.a.toFixed(2)} wide; detector ${s.detector ? "on" : "off"}. ${state.dots.length} dots on the wall. You can change: ${entry.knobs.join(", ")}. ${state.message}`;
  },
  science: {
    idea: "Each electron lands as one tiny dot, like a particle. But where the dots pile up makes stripes, like waves from two slits adding and cancelling: each electron went through both slits as a wave. If you watch which slit it uses, it goes through only one, and the stripes disappear.",
    formula: "Wavelength λ = h / √(2 m e V).  Stripes λL/d apart.  Bright hump 2λL/a wide.  I ∝ cos²(π d sin θ / λ) · sinc²(π a sin θ / λ).",
    explain: (state, level) => {
      const entry = paintLevelOf(level);
      const mine = setupFor(state.settings);
      const goal = setupFor(entry.target);
      return [
        { label: "Electron wavelength", value: `${(mine.wavelength * 1e12).toFixed(1)} pm at ${state.settings.v} V` },
        { label: "Your stripes", value: state.settings.detector ? "none (you are watching the slits)" : `${(calculateStripeSpacing(mine) * 1e6).toFixed(0)} µm apart` },
        { label: "Target stripes", value: entry.target.detector ? "none" : `${(calculateStripeSpacing(goal) * 1e6).toFixed(0)} µm apart` },
        { label: "Your bright hump", value: `${(2 * calculateEnvelopeHalfWidth(mine) * 1e6).toFixed(0)} µm wide (target ${(2 * calculateEnvelopeHalfWidth(goal) * 1e6).toFixed(0)} µm)` },
        { label: "Match", value: `${Math.round(matchOf(state.settings, entry.target) * 100)}% (${Math.round(OVERLAP_TO_WIN * 100)}% needed, after ${NEEDED_DOTS} dots)` },
      ];
    },
    assumptions: "Ideal slits in a thin barrier, electrons of one speed (non-relativistic, fine below 10 kV), a wall 1 m away, and far-field (Fraunhofer) diffraction. The slits are drawn about 15 000 times bigger than they are and the wall (1.2 mm tall) about 100 times bigger. Every dot is drawn at random from the exact intensity; whether you win depends on the settings (the patterns are compared over the middle two-thirds of the wall), once you have painted enough dots to see the pattern. The detector is a perfect which-slit detector. Different settings can make the same pattern (for example faster electrons with closer slits), just as in a real experiment.",
  },
};
