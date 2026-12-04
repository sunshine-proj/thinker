import { createRandom, emitParticles, stepParticles, type Particle } from "../../../game-engine/arcade/art/motion";
import { POINTER_DOWN, type ArcadeInput, type ArcadeRules } from "../../../game-engine/arcade/arcadeTypes";
import { stageDrag, type StageGrip } from "../../../game-engine/play3d/stageDrag";
import type { SoundEffect } from "../../../services/audio/arcadeAudio";
import {
  calculateElectronWavelengthFromVoltage,
  calculateEnvelopeHalfWidth,
  calculateFirstDarkStripe,
  calculatePatternOverlap,
  calculateStripeSpacing,
  createHitSampler,
  sampleHit,
  type HitSampler,
  type TwoSlitSetup,
} from "../../../physics/quantum";
import { BEAMS, BEAM_TRIES, beamText, createBeam, explainBeam, stepBeam, type BeamCase, type BeamState } from "./beam";

/**
 * Double-Slit Paintball (ROADMAP task 200). Electrons are fired one at a time at two slits. Each one lands as a
 * single dot, at a random place drawn from the true two-slit intensity (src/physics/quantum/twoSlit.ts), and dot by
 * dot the stripes appear: each electron behaves like a wave that went through both slits. Set the slit spacing, the
 * slit width and the electrons' speed (their wavelength, λ = h / p) to paint the target pattern. Watch which slit
 * each electron uses, and the stripes vanish. Drag a slit up or down for the spacing and across for the width, and
 * drag across the gun for the speed. The last three levels, from Wave or Particle?, are about matter waves (`beam.ts`).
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
  readonly slitGrip: StageGrip<{ readonly d: number; readonly a: number }> | null;
  readonly gunGrip: StageGrip<number> | null;
  /** The matter-wave case on the last levels, else null. */
  readonly beam: BeamState | null;
  readonly time: number;
  readonly message: string;
  readonly fx: readonly Particle[];
  readonly emissions: number;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

/** The matter-wave case at this level, or null on the painting levels. */
export const beamOf = (level: number): BeamCase | null => BEAMS[level - PAINT_LEVELS.length] ?? null;

function stepBeamLevel(state: PaintState, found: BeamCase, input: ArcadeInput, dt: number): PaintState {
  const step = stepBeam(found, state.beam!, input, dt);
  let { message, events, fx } = state;
  if (step.fired) {
    const judged = step.beam.judged!;
    message = judged.message;
    events = addEvent(events, judged.ok ? "win" : "lose");
    if (judged.ok) fx = emitParticles(fx, { x: WALL.x, y: WALL.mid, count: 30, speed: 180, life: 1.2, size: 6, colours: ["#ffd23f", "#3ed6a5", "#ffffff"], shape: "star" }, createRandom(step.beam.shots * 31));
  }
  return { ...state, beam: step.beam, time: state.time + dt, message, events, fx: stepParticles(fx, dt, 0, 1.5) };
}

export function createPaint(level: number): PaintState {
  const entry = paintLevelOf(level);
  const found = beamOf(level);
  return { settings: entry.start, raw: entry.start, dots: [], fired: 0, carry: 0, checked: false, matched: false, slitGrip: null, gunGrip: null, beam: found && createBeam(found), time: 0, message: found ? found.goal : entry.goal, fx: [], emissions: 0, events: [] };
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
/** Change per stage pixel dragged. */
export const DRAG = Object.freeze({ d: 0.0125, a: 0.002, v: 1.5 });
/** Where a drag takes hold of the slits, and of the gun. */
export const onSlits = (x: number, y: number) => Math.abs(x - BARRIER.x) < 70 && y > 60 && y < 470;
export const onGun = (x: number, y: number) => Math.hypot(x - GUN.x, y - GUN.y) < 120;

export function stepPaint(state: PaintState, input: ArcadeInput, dt: number, level: number): PaintState {
  const found = beamOf(level);
  if (found) return stepBeamLevel(state, found, input, dt);
  const entry = paintLevelOf(level);
  let { settings, dots, fired, carry, checked, matched, message, events, fx, emissions } = state;
  const time = state.time + dt;
  const can = (knob: PaintLevel["knobs"][number]) => entry.knobs.includes(knob);
  if (matched) return { ...state, time, fx: stepParticles(fx, dt, 0, 1.5) };
  let next = state.raw;
  const pointer = input.pointer;
  const down = input.pressed.has(POINTER_DOWN) && pointer !== null;
  if (down && can("detector") && Math.hypot(pointer.x - EYE.x, pointer.y - EYE.y) < 30) next = { ...next, detector: !next.detector };
  /** A drag belongs to whatever it started on. */
  const grab = <Value>(grip: StageGrip<Value> | null, value: Value, here: boolean) => stageDrag(grip, value, down && !here ? { ...input, pressed: new Set<string>() } : input);
  const slits = grab(state.slitGrip, { d: next.d, a: next.a }, down && (can("d") || can("a")) && onSlits(pointer.x, pointer.y));
  if (slits.axis === "y" && can("d")) next = { ...next, d: slits.from.d + slits.pixels * DRAG.d };
  if (slits.axis === "x" && can("a")) next = { ...next, a: slits.from.a + slits.pixels * DRAG.a };
  const gun = grab(state.gunGrip, next.v, down && can("v") && onGun(pointer.x, pointer.y));
  if (gun.axis === "x") next = { ...next, v: gun.from + gun.pixels * DRAG.v };
  const hold = (more: string, less: string) => (input.held.has(more) ? 1 : 0) - (input.held.has(less) ? 1 : 0);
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
  return { settings, raw, dots, fired, carry, checked, matched, slitGrip: slits.grip, gunGrip: gun.grip, beam: null, time, message, fx: stepParticles(fx, dt, 0, 1.5), emissions, events };
}

function verdict(state: PaintState, level: number) {
  if (state.beam) {
    if (state.beam.judged?.ok) return { status: "won" as const, message: state.message };
    if (state.beam.shots >= BEAM_TRIES) return { status: "lost" as const, message: `Out of shots. ${state.message}` };
    return { status: "playing" as const, message: state.message };
  }
  const entry = paintLevelOf(level);
  if (state.matched) return { status: "won" as const, message: state.message };
  if (state.fired >= entry.electrons && (state.checked || state.dots.length < NEEDED_DOTS)) return { status: "lost" as const, message: `Out of electrons. ${patternHint(state.settings, entry.target)}` };
  return { status: "playing" as const, message: state.message };
}

export const doubleSlitPaintball: ArcadeRules<PaintState> = {
  id: "double-slit-paintball",
  title: "Double-Slit Paintball",
  worldId: "modern-physics",
  host: "nova",
  theme: "night",
  music: "night",
  howToPlay: "Drag on the slits up or down to change their spacing, across to change their width, and across the gun for the speed; tap the eye to watch the slits. Hold Fire (Space). Keys: ↑ ↓ spacing, ← → width, R T speed, W eye. On the matter-wave levels drag across (or use the arrow keys), then fire.",
  levels: [...PAINT_LEVELS, ...BEAMS].map((entry) => ({ id: entry.id, title: entry.title, goal: entry.goal })),
  actions: [
    { id: "wider-apart", label: "Slits apart", keys: ["ArrowUp"], hold: true },
    { id: "closer", label: "Slits closer", keys: ["ArrowDown"], hold: true },
    { id: "wider-slits", label: "Wider slits", keys: ["ArrowRight"], hold: true },
    { id: "narrower-slits", label: "Narrower slits", keys: ["ArrowLeft"], hold: true },
    { id: "faster", label: "Faster electrons", keys: ["t", "T"], hold: true },
    { id: "slower", label: "Slower electrons", keys: ["r", "R"], hold: true },
    { id: "detector", label: "Watch the slits", keys: ["w", "W"] },
    { id: "fire-key", label: "Fire (keyboard)", keys: [" "], hold: true },
    { id: "fire", label: "Fire!", keys: ["f", "F"], hold: true, touchButton: true },
  ],
  guess: {
    applies: (level) => !beamOf(level),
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
  stars: (state, _level, goodGuess) => (state.beam ? (state.beam.shots <= 1 ? 3 : state.beam.shots <= 2 ? 2 : 1) : (Math.min(3, (state.fired <= NEEDED_DOTS + 30 ? 2 : 1) + (goodGuess ? 1 : 0)) as 1 | 2 | 3)),
  hud: (state, level) => {
    if (state.beam) return { lives: BEAM_TRIES - state.beam.shots, maxLives: BEAM_TRIES };
    const entry = paintLevelOf(level);
    return { meter: { label: "Electrons", value: 1 - state.fired / entry.electrons, text: `${entry.electrons - state.fired}` } };
  },
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const found = beamOf(level);
    if (found) return `${found.goal} The beam is set to ${beamText(found, state.beam!.tune.values.beam)}. ${BEAM_TRIES - state.beam!.shots} shots left. ${state.message}`;
    const entry = paintLevelOf(level);
    const s = state.settings;
    return `Electrons at ${s.v} volts (wavelength ${(calculateElectronWavelengthFromVoltage(s.v) * 1e12).toFixed(0)} picometres). Slits ${s.d.toFixed(2)} micrometres apart and ${s.a.toFixed(2)} wide; detector ${s.detector ? "on" : "off"}. ${state.dots.length} dots on the wall. You can change: ${entry.knobs.join(", ")}. ${state.message}`;
  },
  science: {
    idea: "Each electron lands as one tiny dot, like a particle. But where the dots pile up makes stripes, like waves from two slits adding and cancelling: each electron went through both slits as a wave. If you watch which slit it uses, it goes through only one, and the stripes disappear.",
    formula: "Wavelength λ = h / √(2 m e V).  Stripes λL/d apart.  Bright hump 2λL/a wide.  I ∝ cos²(π d sin θ / λ) · sinc²(π a sin θ / λ).",
    explain: (state, level) => {
      const found = beamOf(level);
      if (found) return explainBeam(found, state.beam!);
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
    assumptions: "Ideal slits in a thin barrier, electrons of one speed (non-relativistic, fine below 10 kV), a wall 1 m away, and far-field (Fraunhofer) diffraction. The slits are drawn about 15 000 times bigger than they are and the wall (1.2 mm tall) about 100 times bigger. Every dot is drawn at random from the exact intensity; whether you win depends on the settings (the patterns are compared over the middle two-thirds of the wall), once you have painted enough dots to see the pattern. The detector is a perfect which-slit detector. Different settings can make the same pattern (for example faster electrons with closer slits), just as in a real experiment. The matter-wave levels use the non-relativistic momentum and ideal narrow slits.",
  },
};
