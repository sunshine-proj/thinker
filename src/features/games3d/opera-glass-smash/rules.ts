import { createRandom, emitParticles, stepParticles, type Particle } from "../../../game-engine/arcade/art/motion";
import { POINTER_DOWN, POINTER_UP, type ArcadeRules, type ArcadeInput } from "../../../game-engine/arcade/arcadeTypes";
import type { SoundEffect } from "../../../services/audio/arcadeAudio";
import {
  QUIET,
  SOUND_SPEED_20C,
  calculateDetuningWindow,
  calculateRingTime,
  calculateSteadySize,
  envelopeSize,
  stepEnvelope,
  type Envelope,
  type ResonatorSpec,
} from "../../../physics/waves";
import { MAX_PUSHES, SWING_LEVELS, createSwing, fewestPushes, naturalHz, stepSwing, swingDegrees, type SwingLevel, type SwingState } from "./swing";

/**
 * Opera Glass Smash (ROADMAP task 191). A singing cat slides her note until a glass rings louder and louder and
 * shatters. Each glass is a lightly damped oscillator with its own natural frequency; the cat's voice drives it
 * (src/physics/waves/resonanceEnvelope.ts). Only a note within a few hertz of the glass's own note makes the
 * wobble big enough to break it. Tapping a glass makes it ring at its own note, and the sound waves drawn from
 * the glass and from the cat have wavelength λ = v / f, so matching their spacing gets the pitch close.
 *
 * Since ROADMAP task 296 ten playground swing levels follow, taken over from Resonance Swing (swing.ts): the same
 * resonance, pushed by hand.
 */

export const PITCH_MIN = 300;
export const PITCH_MAX = 1300;
/** The wobble is shown this many times slower than real life: a real glass reaches its biggest wobble in a blink. */
export const SLOW_MOTION = 40;
/** The cat's voice as a drive on the glass rim, m/s² (only ratios matter: each glass's strength is set from it). */
export const VOICE = 1;
export const BREATH_SECONDS = 10;
const PITCH_RATE = 40;
const HOLD_DELAY = 0.35;
/** A tap on the glass gives it this fraction of its breaking wobble. */
const TAP_KICK = 0.3;

export interface GlassSpec extends ResonatorSpec {
  readonly name: string;
  /** Singing exactly the glass's note would wobble it this many times more than it can take. */
  readonly peakRatio: number;
}

export interface GlassLevel {
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  readonly target: GlassSpec;
  /** Glasses that must NOT break. */
  readonly keep: readonly GlassSpec[];
  readonly startPitch: number;
}

const glass = (name: string, hz: number, dampingRatio: number, peakRatio: number): GlassSpec => ({ name, naturalHz: hz, dampingRatio, peakRatio });

export const GLASS_LEVELS: readonly GlassLevel[] = Object.freeze([
  { id: "first-note", title: "First note", goal: "Slide the cat's note, then hold Sing. Find the note that makes the big glass wobble until it smashes!", target: glass("big goblet", 520, 0.008, 1.6), keep: [], startPitch: 900 },
  { id: "little-flute", title: "Little flute glass", goal: "A small glass sings a high note. Find it!", target: glass("flute glass", 880, 0.008, 1.5), keep: [], startPitch: 500 },
  { id: "tap-first", title: "Tap and listen", goal: "Tap the glass to make it ring. Match the spacing of your sound waves to its waves.", target: glass("wine glass", 660, 0.008, 1.4), keep: [], startPitch: 1000 },
  { id: "tiny-tumbler", title: "Tiny tumbler", goal: "The tiniest glass has the highest note.", target: glass("tiny glass", 1050, 0.007, 1.35), keep: [], startPitch: 600 },
  { id: "grandmas-glass", title: "Grandma's glass", goal: "Smash the green glass, but NOT Grandma's golden one!", target: glass("green glass", 700, 0.008, 1.4), keep: [glass("Grandma's glass", 820, 0.008, 1.4)], startPitch: 1000 },
  { id: "thick-mug", title: "Thick bowl", goal: "A huge bowl with a low, dull note. Low and slow!", target: glass("big bowl", 430, 0.012, 1.3), keep: [], startPitch: 800 },
  { id: "close-call", title: "Close call", goal: "Two glasses with nearly the same note. Don't linger on the wrong one!", target: glass("blue glass", 760, 0.007, 1.4), keep: [glass("Grandma's glass", 730, 0.007, 1.4)], startPitch: 1000 },
  { id: "crystal-bell", title: "Crystal bell", goal: "Crystal rings for a long time and only at exactly its note.", target: glass("crystal bell", 1180, 0.006, 1.25), keep: [], startPitch: 700 },
  { id: "middle-glass", title: "In the middle", goal: "Break the middle glass and keep both of Grandma's.", target: glass("pink glass", 600, 0.007, 1.35), keep: [glass("Grandma's glass", 560, 0.007, 1.35), glass("Grandma's vase", 645, 0.007, 1.35)], startPitch: 900 },
  { id: "chandelier", title: "Grand chandelier", goal: "The grand finale: one crystal drop, right next to Grandma's best glass.", target: glass("crystal drop", 950, 0.005, 1.2), keep: [glass("Grandma's best glass", 990, 0.005, 1.25)], startPitch: 650 },
]);

export const isSwingLevel = (level: number): boolean => level >= GLASS_LEVELS.length;
export const swingLevelOf = (level: number): SwingLevel => SWING_LEVELS[Math.min(SWING_LEVELS.length - 1, Math.max(0, level - GLASS_LEVELS.length))] as SwingLevel;

export const glassLevelOf = (level: number): GlassLevel => GLASS_LEVELS[Math.min(GLASS_LEVELS.length - 1, Math.max(0, level))] as GlassLevel;
export const glassesOf = (level: number): readonly GlassSpec[] => [glassLevelOf(level).target, ...glassLevelOf(level).keep];

/** The wobble at which a glass breaks, set from its peak response to the cat's voice. */
export const breakSize = (spec: GlassSpec): number => calculateSteadySize(spec, spec.naturalHz, VOICE) / spec.peakRatio;

export interface GlassState {
  readonly pitch: number;
  readonly singing: boolean;
  readonly breathUsed: number;
  readonly holdFor: number;
  readonly draggingSlider: boolean;
  readonly wobbles: readonly Envelope[];
  readonly broken: readonly boolean[];
  /** Largest wobble each glass reached, as a fraction of its breaking wobble. */
  readonly peaks: readonly number[];
  /** The swing in the playground levels; null at the glass levels. */
  readonly swing: SwingState | null;
  readonly time: number;
  readonly fx: readonly Particle[];
  readonly emissions: number;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

export function createGlasses(level: number): GlassState {
  const count = glassesOf(level).length;
  return {
    pitch: glassLevelOf(level).startPitch,
    singing: false,
    breathUsed: 0,
    holdFor: 0,
    draggingSlider: false,
    wobbles: Array.from({ length: count }, () => QUIET),
    broken: Array.from({ length: count }, () => false),
    peaks: Array.from({ length: count }, () => 0),
    swing: isSwingLevel(level) ? createSwing(swingLevelOf(level)) : null,
    time: 0,
    fx: [],
    emissions: 0,
    events: [],
  };
}

function addEvent(events: GlassState["events"], effect: SoundEffect): GlassState["events"] {
  const id = (events[events.length - 1]?.id ?? 0) + 1;
  return [...events, { id, effect }].slice(-8);
}

/** Stage geometry. */
export const SLIDER = Object.freeze({ x0: 140, x1: 740, y: 160 });
export const sliderX = (pitch: number) => SLIDER.x0 + ((pitch - PITCH_MIN) / (PITCH_MAX - PITCH_MIN)) * (SLIDER.x1 - SLIDER.x0);
const pitchAt = (x: number) => Math.round(PITCH_MIN + ((x - SLIDER.x0) / (SLIDER.x1 - SLIDER.x0)) * (PITCH_MAX - PITCH_MIN));
const clampPitch = (pitch: number) => Math.min(PITCH_MAX, Math.max(PITCH_MIN, pitch));
export const TABLE_Y = 380;
export const CAT = Object.freeze({ x: 150, y: 330 });
/** Glasses stand on the table, spread out; a bigger glass has a lower note (bowl radius ∝ 1/√f). */
export function glassSpot(level: number, index: number): { x: number; y: number; radius: number } {
  const glasses = glassesOf(level);
  const order = glasses.map((spec, i) => ({ spec, i })).sort((a, b) => a.spec.naturalHz - b.spec.naturalHz);
  const place = order.findIndex((entry) => entry.i === index);
  const spec = glasses[index] as GlassSpec;
  const spacing = 150;
  const x = 600 - ((glasses.length - 1) * spacing) / 2 + place * spacing;
  return { x, y: TABLE_Y, radius: 36 * Math.sqrt(700 / spec.naturalHz) };
}

/** The swing on the stage: its pivot and the rope's length in pixels. */
export const SWING = Object.freeze({ x: 480, y: 130, rope: 270, grab: 70 });
export const swingSeat = (angle: number) => ({ x: SWING.x + SWING.rope * Math.sin(angle), y: SWING.y + SWING.rope * Math.cos(angle) });

function stepPlayground(state: GlassState, swing: SwingState, input: ArcadeInput, dt: number, level: number): GlassState {
  const spec = swingLevelOf(level);
  const pointer = input.pointer;
  const seat = swingSeat(swing.angle);
  const tapped = input.pressed.has(POINTER_DOWN) && pointer !== null && Math.hypot(pointer.x - seat.x, pointer.y - seat.y) <= SWING.grab;
  const button = input.held.has("sing") || input.pressed.has("sing");
  const braking = input.pressed.has("brake") || (tapped && spec.brake);
  // A tap on the rider is a push (or, on a braking level, a brake); it counts once.
  const pushing = button || (tapped && !spec.brake);
  const next = stepSwing(spec, swing, pushing, braking, dt);
  let { events, fx, emissions } = state;
  if (next.pushes > swing.pushes) events = addEvent(events, "tap");
  if (next.done && !swing.done) {
    events = addEvent(events, "catch");
    emissions += 1;
    const at = swingSeat(next.angle);
    fx = emitParticles(fx, { x: at.x, y: at.y - 30, count: 24, speed: 240, direction: -Math.PI / 2, spread: 3, life: 1.3, size: 8, colours: ["#ffd23f", "#ff8fb1", "#3ed6a5"], shape: "star" }, createRandom(emissions * 7919 + level));
  } else if (next.pushes >= MAX_PUSHES && swing.pushes < MAX_PUSHES) {
    events = addEvent(events, "lose");
  }
  return { ...state, swing: next, time: state.time + dt, fx: stepParticles(fx, dt, 600, 0.3), emissions, events };
}

export function stepGlasses(state: GlassState, input: ArcadeInput, dt: number, level: number): GlassState {
  if (state.swing) return stepPlayground(state, state.swing, input, dt, level);
  const glasses = glassesOf(level);
  let { pitch, holdFor, draggingSlider, breathUsed, events, fx, emissions } = state;
  const direction = (input.held.has("higher") ? 1 : 0) - (input.held.has("lower") ? 1 : 0);
  if (direction === 0) holdFor = 0;
  else {
    if (holdFor === 0) pitch = Math.round(pitch) + direction;
    else if (holdFor > HOLD_DELAY) pitch += direction * PITCH_RATE * dt;
    holdFor += dt;
  }
  const pointer = input.pointer;
  let wobbles = [...state.wobbles];
  if (input.pressed.has(POINTER_DOWN) && pointer) {
    if (Math.abs(pointer.y - SLIDER.y) < 34 && pointer.x > SLIDER.x0 - 30 && pointer.x < SLIDER.x1 + 30) draggingSlider = true;
    glasses.forEach((spec, index) => {
      const spot = glassSpot(level, index);
      if (!state.broken[index] && Math.abs(pointer.x - spot.x) < spot.radius + 14 && pointer.y > spot.y - 150 && pointer.y < spot.y + 10) {
        // A tap gives the glass a kick; it then rings freely at its own note.
        const wobble = wobbles[index] as Envelope;
        wobbles[index] = { re: wobble.re + TAP_KICK * breakSize(spec), im: wobble.im };
        events = addEvent(events, "tap");
      }
    });
  }
  if (draggingSlider && pointer?.down) pitch = pitchAt(pointer.x);
  if (input.pressed.has(POINTER_UP) || !pointer?.down) draggingSlider = false;
  pitch = clampPitch(pitch);
  const voiceHz = Math.round(pitch);

  const singing = input.held.has("sing") && breathUsed < BREATH_SECONDS;
  if (singing) breathUsed = Math.min(BREATH_SECONDS, breathUsed + dt);
  const physicsDt = dt / SLOW_MOTION;
  const broken = [...state.broken];
  const peaks = [...state.peaks];
  wobbles = wobbles.map((wobble, index) => {
    const spec = glasses[index] as GlassSpec;
    if (broken[index]) return QUIET;
    const next = stepEnvelope(wobble, spec, voiceHz, singing ? VOICE : 0, physicsDt);
    const fraction = envelopeSize(next) / breakSize(spec);
    peaks[index] = Math.max(peaks[index] as number, fraction);
    if (fraction >= 1) {
      broken[index] = true;
      events = addEvent(events, index === 0 ? "pop" : "lose");
      emissions += 1;
      const spot = glassSpot(level, index);
      fx = emitParticles(fx, { x: spot.x, y: spot.y - 70, count: 24, speed: 280, direction: -Math.PI / 2, spread: 2.8, life: 1.3, size: 7, colours: ["#e9f6ff", "#bfe9ff", "#ffffff"], shape: "spark" }, createRandom(emissions * 7919 + level));
      return QUIET;
    }
    return next;
  });
  return { pitch, singing, breathUsed, holdFor, draggingSlider, wobbles, broken, peaks, swing: null, time: state.time + dt, fx: stepParticles(fx, dt, 600, 0.3), emissions, events };
}

function swingVerdict(swing: SwingState, level: number) {
  const spec = swingLevelOf(level);
  if (swing.done) return { status: "won" as const, message: `${spec.brake ? "Stopped" : `Reached ${spec.target}°`} with ${swing.pushes} ${swing.pushes === 1 ? "push" : "pushes"}.` };
  if (swing.pushes >= MAX_PUSHES) return { status: "lost" as const, message: "Out of pushes. Time them with the swing's own rhythm: just as it passes the bottom." };
  const how = spec.brake ? "Brake as the swing passes the bottom." : "Push as the swing passes the bottom.";
  return { status: "playing" as const, message: `Swinging ${swingDegrees(swing).toFixed(0)}°, aiming ${spec.brake ? "below" : "for"} ${spec.target}°. ${how}` };
}

function verdict(state: GlassState, level: number) {
  if (state.swing) return swingVerdict(state.swing, level);
  const target = glassLevelOf(level).target;
  const keptBroken = state.broken.slice(1).some(Boolean);
  if (keptBroken) {
    const which = glassesOf(level)[state.broken.slice(1).findIndex(Boolean) + 1]?.name ?? "the wrong glass";
    return { status: "lost" as const, message: `Oh no, you broke ${which}! Each glass breaks only at its own note, so stay away from that one.` };
  }
  if (state.broken[0]) return { status: "won" as const, message: `Smash! You found the ${target.name}'s note: ${Math.round(state.pitch)} Hz.` };
  if (state.breathUsed >= BREATH_SECONDS && !state.singing) {
    return { status: "lost" as const, message: `Out of breath. The ${target.name} wobbled to only ${Math.round((state.peaks[0] ?? 0) * 100)} % of breaking. Tap it and listen for its note.` };
  }
  const wobble = state.wobbles[0] ? envelopeSize(state.wobbles[0]) / breakSize(target) : 0;
  if (state.singing) {
    return { status: "playing" as const, message: wobble > 0.5 ? "It's wobbling! Hold that note!" : wobble > 0.15 ? "Closer… try a little higher or lower." : "Not much wobble. Slide your note." };
  }
  return { status: "playing" as const, message: "Slide the note, then hold Sing. Tap a glass to hear it ring." };
}

/** The swing size a braking level starts from, degrees: the full calm meter. */
const startDegrees = (spec: SwingLevel) => Math.max(1, (spec.start * 180) / Math.PI);

export const operaGlassSmash: ArcadeRules<GlassState> = {
  id: "opera-glass-smash",
  title: "Opera Glass Smash",
  worldId: "waves",
  host: "ember",
  theme: "night",
  music: "night",
  howToPlay: "Glasses: drag the note slider (or hold Lower and Higher, ← →), then hold Sing (Space); tap a glass to hear it ring, and keep Grandma's glasses safe. Swing: tap the rider or press Push (Space) in time with the swing; Brake (B) pushes against it.",
  levels: [...GLASS_LEVELS, ...SWING_LEVELS].map((entry) => ({ id: entry.id, title: entry.title, goal: entry.goal })),
  actions: [
    { id: "lower", label: "Lower", keys: ["ArrowLeft", "ArrowDown"], hold: true, touchButton: true },
    { id: "higher", label: "Higher", keys: ["ArrowRight", "ArrowUp"], hold: true, touchButton: true },
    { id: "sing", label: "Sing", keys: [" ", "Enter"], hold: true, touchButton: true },
    { id: "brake", label: "Brake", keys: ["b", "B"], touchButton: true },
  ],
  guess: {
    prompt: "Big glasses sing low notes, small ones high notes. Tap the slider where you think this glass's note is.",
    start: { x: sliderX(800), y: SLIDER.y },
    goodWithin: 30,
    applies: (level) => !isSwingLevel(level),
    answer: (_state, level) => ({ x: sliderX(glassLevelOf(level).target.naturalHz), y: SLIDER.y }),
  },
  timing: { fixedTimeStepSeconds: 1 / 60 },
  create: createGlasses,
  step: stepGlasses,
  verdict,
  stars: (state, level, goodGuess) => {
    if (state.swing) {
      const best = fewestPushes(swingLevelOf(level));
      return state.swing.pushes <= best + 2 ? 3 : state.swing.pushes <= best * 1.5 ? 2 : 1;
    }
    return Math.min(3, (state.breathUsed <= BREATH_SECONDS / 2 ? 2 : 1) + (goodGuess ? 1 : 0)) as 1 | 2 | 3;
  },
  hud: (state, level) => {
    if (state.swing) {
      const spec = swingLevelOf(level);
      const size = swingDegrees(state.swing);
      return { meter: { label: spec.brake ? "Calm" : "Swing", value: spec.brake ? 1 - size / startDegrees(spec) : size / spec.target, text: `${size.toFixed(0)}°` } };
    }
    return { meter: { label: "Breath", value: 1 - state.breathUsed / BREATH_SECONDS, text: `${Math.round(BREATH_SECONDS - state.breathUsed)} s` } };
  },
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    if (state.swing) {
      return `The swing is at ${((state.swing.angle * 180) / Math.PI).toFixed(0)} degrees, moving ${state.swing.angularVelocity > 0 ? "right" : state.swing.angularVelocity < 0 ? "left" : "nowhere"}, and swinging ${swingDegrees(state.swing).toFixed(0)} degrees. The goal is ${swingLevelOf(level).brake ? "below" : "at least"} ${swingLevelOf(level).target} degrees. ${state.swing.pushes} of ${MAX_PUSHES} pushes used.`;
    }
    const glasses = glassesOf(level);
    const parts = glasses.map((spec, index) => (state.broken[index] ? `the ${spec.name} is broken` : `the ${spec.name} wobbles at ${Math.round((envelopeSize(state.wobbles[index] as Envelope) / breakSize(spec)) * 100)} percent of breaking`));
    return `The cat's note is ${Math.round(state.pitch)} hertz${state.singing ? " and she is singing" : ""}. ${parts.join("; ")}. ${Math.round(BREATH_SECONDS - state.breathUsed)} seconds of breath left.`;
  },
  science: {
    idea: "Every glass has its own note, its natural frequency: tap it and it rings at that note. Sing exactly that note and each push from your voice arrives just in time to add to the wobble, so it grows bigger and bigger. That's resonance! A note even a little off pushes at the wrong moments, and the wobble stays small. A playground swing is the same: push in time with its own rhythm and it climbs.",
    formula: "Biggest wobble when f_voice = f_glass.  Steady wobble ∝ 1 / √(γ² + (2π Δf)²), with γ how fast the ringing dies away.  Wavelength λ = v / f.",
    explain: (state, level) => {
      if (state.swing) {
        return [
          { label: "Swing", value: `${swingDegrees(state.swing).toFixed(1)}°` },
          { label: "Its own rhythm", value: `one swing every ${(1 / naturalHz()).toFixed(2)} s` },
          { label: "Pushes used", value: `${state.swing.pushes} of ${MAX_PUSHES} (the best timing needs ${fewestPushes(swingLevelOf(level))})` },
        ];
      }
      const target = glassLevelOf(level).target;
      return [
        { label: "Your note", value: `${Math.round(state.pitch)} Hz (wavelength ${(SOUND_SPEED_20C / state.pitch).toFixed(2)} m)` },
        { label: "The glass's own note", value: `${target.naturalHz} Hz (wavelength ${(SOUND_SPEED_20C / target.naturalHz).toFixed(2)} m)` },
        { label: "Notes that can break it", value: `${target.naturalHz} ± ${calculateDetuningWindow(target, 1 / target.peakRatio).toFixed(1)} Hz` },
        { label: "Biggest wobble reached", value: `${Math.round((state.peaks[0] ?? 0) * 100)} % of breaking` },
        { label: "Ringing dies away in", value: `${(calculateRingTime(target) * 1000).toFixed(0)} ms in real life` },
      ];
    },
    assumptions: `Each glass is a simple wobbling spring with light damping, driven by the voice. Real crystal rings for longer and breaks only within a fraction of a hertz; our glasses ring for a shorter time so you can find the note, and the wobble is shown ${SLOW_MOTION} times slower than real life. Each glass's strength is set so that its exact note breaks it with room to spare. Bigger glasses are drawn with lower notes, as real wine glasses have. Real opera singers rarely break glasses: they need a very loud, very steady note. The swing is a rigid 2.5 m pendulum with a little air damping, and every push or brake changes its angular speed by the same amount.`,
  },
};
