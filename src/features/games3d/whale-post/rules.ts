import { createRandom, emitParticles, stepParticles, type Particle } from "../../../game-engine/play3d/motion";
import { POINTER_DOWN, POINTER_UP, type ArcadeRules, type ArcadeInput } from "../../../game-engine/play3d/arcadeTypes";
import type { SoundEffect } from "../../../services/audio/arcadeAudio";
import {
  calculateAbsorptionLoss,
  calculateBeamHalfAngle,
  calculateSoundTravelTime,
  isInBeam,
  soundSpeedIn,
  type SoundMedium,
} from "../../../physics/waves";

/**
 * Whale Post (ROADMAP task 193). A whale delivers songs to friends across the sea and through the air. The
 * pitch decides the wavelength, λ = v / f, and v is 1500 m/s in seawater but 343 m/s in air
 * (src/physics/waves/underwaterSound.ts). Long waves (low notes) spread widely through a gap; short waves (high
 * notes) go on as a narrow beam that eavesdroppers to the side can't hear. High notes also fade fast in
 * seawater, and the pitch never changes the speed: only the medium does.
 */

export const PITCH_MIN = 20;
export const PITCH_MAX = 2000;
export const SONGS = 3;
/** Seconds the song takes to fly across the map before the result shows. */
const FLIGHT_SECONDS = 1.6;

export interface Delivery {
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  readonly friend: string;
  readonly media: readonly SoundMedium[];
  readonly distance: number;
  /** Most absorption the song can suffer and still be heard, dB (water only). */
  readonly maxLossDb?: number;
  readonly gap?: { readonly width: number; readonly friendAngle: number; readonly eavesdropper?: { readonly name: string; readonly angle: number } };
  /** Seconds before the friend leaves. */
  readonly deadline?: number;
  readonly startPitch: number;
}

export const DELIVERIES: readonly Delivery[] = Object.freeze([
  { id: "far-cousin", title: "Far-away cousin", friend: "cousin whale", goal: "Your cousin is 800 km away. High notes fade fast in the sea. Find a note that gets there!", media: ["water"], distance: 800_000, maxLossDb: 20, startPitch: 1200 },
  { id: "reef-gap", title: "The reef gap", friend: "turtle", goal: "The turtle is round the corner behind a reef gap. Which notes spread out through a gap?", media: ["water"], distance: 2000, gap: { width: 10, friendAngle: 40 }, startPitch: 900 },
  { id: "secret-song", title: "Secret song", friend: "dolphin", goal: "Sing to the dolphin straight through the gap, but don't let the shark to the side hear!", media: ["water"], distance: 3000, gap: { width: 8, friendAngle: 0, eavesdropper: { name: "shark", angle: 30 } }, startPitch: 100 },
  { id: "in-between", title: "In between", friend: "seal", goal: "Reach the seal a little to the side, but not the shark further round.", media: ["water"], distance: 3000, gap: { width: 6, friendAngle: 20, eavesdropper: { name: "shark", angle: 50 } }, startPitch: 150 },
  { id: "ocean-crossing", title: "Ocean crossing", friend: "grandpa whale", goal: "Grandpa is 2000 km away, across the whole ocean. Sing low!", media: ["water"], distance: 2_000_000, maxLossDb: 20, startPitch: 800 },
  { id: "seagull-cliff", title: "Seagull's cliff", friend: "seagull", goal: "Pop up and sing in the AIR to the seagull behind the rocks. Sound is slower in air, so the same note has a shorter wave.", media: ["air"], distance: 300, gap: { width: 2, friendAngle: 35 }, startPitch: 800 },
  { id: "crab-secret", title: "Nosy crab", friend: "pelican", goal: "Sing through the rock arch to the pelican, without the nosy crab hearing.", media: ["air"], distance: 200, gap: { width: 1.5, friendAngle: 0, eavesdropper: { name: "crab", angle: 25 } }, startPitch: 200 },
  { id: "storm-race", title: "Race the storm", friend: "fisher's boat", goal: "Warn the boat 6 km away before the storm comes in 10 s! Sing in the air or under water: which is faster?", media: ["air", "water"], distance: 6000, deadline: 10, startPitch: 300 },
  { id: "deep-canyon", title: "Deep canyon", friend: "narwhal", goal: "1200 km away, round a canyon corner, with a shark lurking. Not too high, not too low!", media: ["water"], distance: 1_200_000, maxLossDb: 20, gap: { width: 20, friendAngle: 30, eavesdropper: { name: "shark", angle: 70 } }, startPitch: 400 },
  { id: "grand-delivery", title: "Grand delivery", friend: "whale choir", goal: "The choir is 1500 km away through a narrow gap, and a shark listens far to the side. Find the one good note!", media: ["water"], distance: 1_500_000, maxLossDb: 25, gap: { width: 5, friendAngle: 15, eavesdropper: { name: "shark", angle: 75 } }, startPitch: 120 },
]);

export const deliveryOf = (level: number): Delivery => DELIVERIES[Math.min(DELIVERIES.length - 1, Math.max(0, level))] as Delivery;

const DEG = Math.PI / 180;

/** What happens to a song at this pitch, or null when it is delivered. */
export function songProblem(level: number, pitch: number, medium: SoundMedium): string | null {
  const delivery = deliveryOf(level);
  const wavelength = soundSpeedIn(medium) / pitch;
  if (delivery.deadline !== undefined && calculateSoundTravelTime(delivery.distance, medium) > delivery.deadline) {
    return `Too slow! In ${medium} the song takes ${calculateSoundTravelTime(delivery.distance, medium).toFixed(1)} s. A different pitch won't help: sound goes the same speed at every pitch. Try the other way.`;
  }
  if (medium === "water" && delivery.maxLossDb !== undefined && calculateAbsorptionLoss(pitch, delivery.distance) > delivery.maxLossDb) {
    return `Too faint! The sea soaked up ${Math.round(calculateAbsorptionLoss(pitch, delivery.distance))} dB of your song. High notes fade much faster: sing lower.`;
  }
  if (delivery.gap) {
    if (!isInBeam(wavelength, delivery.gap.width, delivery.gap.friendAngle * DEG)) {
      return `Missed! Your ${wavelength.toFixed(1)} m waves went through the ${delivery.gap.width} m gap as a narrow beam. Lower notes have longer waves that spread out more.`;
    }
    const spy = delivery.gap.eavesdropper;
    if (spy && isInBeam(wavelength, delivery.gap.width, spy.angle * DEG)) {
      return `The ${spy.name} heard it! Your ${wavelength.toFixed(1)} m waves spread too wide. Higher notes have shorter waves and a narrower beam.`;
    }
  }
  return null;
}

export interface WhaleState {
  readonly pitch: number;
  readonly medium: SoundMedium;
  readonly dragging: boolean;
  readonly songs: number;
  /** The song in flight: when it was sung, at what pitch, and what happens to it. */
  readonly flight: { readonly at: number; readonly pitch: number; readonly medium: SoundMedium; readonly problem: string | null } | null;
  readonly delivered: boolean;
  readonly lastProblem: string | null;
  readonly time: number;
  readonly fx: readonly Particle[];
  readonly emissions: number;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

export function createWhale(level: number): WhaleState {
  const delivery = deliveryOf(level);
  return { pitch: delivery.startPitch, medium: delivery.media[0] as SoundMedium, dragging: false, songs: 0, flight: null, delivered: false, lastProblem: null, time: 0, fx: [], emissions: 0, events: [] };
}

function addEvent(events: WhaleState["events"], effect: SoundEffect): WhaleState["events"] {
  const id = (events[events.length - 1]?.id ?? 0) + 1;
  return [...events, { id, effect }].slice(-8);
}

/** Stage geometry: a log-scale pitch slider. */
export const SLIDER = Object.freeze({ x0: 110, x1: 630, y: 430 });
export const sliderX = (pitch: number) => SLIDER.x0 + (Math.log(pitch / PITCH_MIN) / Math.log(PITCH_MAX / PITCH_MIN)) * (SLIDER.x1 - SLIDER.x0);
export const pitchAt = (x: number) => Math.round(PITCH_MIN * (PITCH_MAX / PITCH_MIN) ** Math.min(1, Math.max(0, (x - SLIDER.x0) / (SLIDER.x1 - SLIDER.x0))));
const PITCH_STEP = 1.02;
export const MEDIUM_BUTTONS = Object.freeze({ water: { x: 755, y: 135 }, air: { x: 882, y: 135 } });

export function stepWhale(state: WhaleState, input: ArcadeInput, dt: number, level: number): WhaleState {
  const delivery = deliveryOf(level);
  let { pitch, medium, dragging, songs, flight, delivered, lastProblem, events, fx, emissions } = state;
  const pointer = input.pointer;
  const busy = flight !== null;
  if (!busy) {
    if (input.pressed.has("higher")) pitch = Math.min(PITCH_MAX, Math.max(pitch + 1, Math.round(pitch * PITCH_STEP)));
    if (input.pressed.has("lower")) pitch = Math.max(PITCH_MIN, Math.min(pitch - 1, Math.round(pitch / PITCH_STEP)));
    if (input.pressed.has("medium") && delivery.media.length > 1) medium = medium === "water" ? "air" : "water";
    if (input.pressed.has(POINTER_DOWN) && pointer) {
      if (Math.abs(pointer.y - SLIDER.y) < 34 && pointer.x > SLIDER.x0 - 30 && pointer.x < SLIDER.x1 + 30) dragging = true;
      for (const option of delivery.media) {
        const button = MEDIUM_BUTTONS[option];
        if (delivery.media.length > 1 && Math.abs(pointer.x - button.x) < 62 && Math.abs(pointer.y - button.y) < 26) medium = option;
      }
    }
    if (dragging && pointer?.down) pitch = pitchAt(pointer.x);
  }
  if (input.pressed.has(POINTER_UP) || !pointer?.down) dragging = false;
  if (pitch !== state.pitch || medium !== state.medium) {
    events = addEvent(events, "tap");
    lastProblem = null;
  }
  if (input.pressed.has("sing") && !busy && !delivered && songs < SONGS) {
    songs += 1;
    flight = { at: state.time, pitch, medium, problem: songProblem(level, pitch, medium) };
    events = addEvent(events, "whoosh");
  }
  const time = state.time + dt;
  if (flight && time - flight.at >= FLIGHT_SECONDS) {
    if (flight.problem === null) {
      delivered = true;
      events = addEvent(events, "catch");
      emissions += 1;
      fx = emitParticles(fx, { x: 800, y: 240, count: 22, speed: 220, direction: 0, spread: Math.PI * 2, life: 1.4, size: 9, colours: ["#ffd23f", "#ff8fb1", "#3ed6a5"], shape: "star" }, createRandom(emissions * 7919 + level));
    } else {
      lastProblem = flight.problem;
      events = addEvent(events, "lose");
    }
    flight = null;
  }
  return { pitch, medium, dragging, songs, flight, delivered, lastProblem, time, fx: stepParticles(fx, dt, 0, 1), emissions, events };
}

function verdict(state: WhaleState, level: number) {
  const delivery = deliveryOf(level);
  if (state.delivered) return { status: "won" as const, message: `Delivered! The ${delivery.friend} got your ${state.pitch} Hz song.` };
  if (state.songs >= SONGS && state.flight === null) return { status: "lost" as const, message: `Out of songs. ${state.lastProblem ?? ""}` };
  if (state.flight) return { status: "playing" as const, message: "The song is on its way…" };
  if (state.lastProblem) return { status: "playing" as const, message: state.lastProblem };
  return { status: "playing" as const, message: "Slide the note, then press Sing!" };
}

// ---------- the stage ----------
export const WHALE = Object.freeze({ x: 130, y: 230 });
export const GAP = Object.freeze({ x: 470, y: 230, width: 70 });
export const FAR = 180;
/** The highest an eavesdropper is drawn: the top bar covers about the first 60 stage pixels. */
const SPY_TOP = 105;
export const friendSpot = (delivery: Delivery) => {
  const angle = (delivery.gap?.friendAngle ?? 0) * DEG;
  // Friends are drawn below the straight-ahead line and eavesdroppers above it.
  return delivery.gap ? { x: GAP.x + FAR * Math.cos(angle), y: GAP.y + FAR * Math.sin(angle) } : { x: 820, y: WHALE.y };
};
export const spySpot = (delivery: Delivery) => {
  const angle = (delivery.gap?.eavesdropper?.angle ?? 0) * DEG;
  // Only the bearing matters to the physics, so a wide angle is drawn closer in, clear of the top bar.
  const far = Math.min(FAR, (GAP.y - SPY_TOP) / Math.max(Math.sin(angle), 1e-6));
  return { x: GAP.x + far * Math.cos(angle), y: GAP.y - far * Math.sin(angle) };
};

/** The middle of the band of pitches that deliver (log scale), for the guess. */
export function goodPitches(level: number): number[] {
  const delivery = deliveryOf(level);
  const good: number[] = [];
  for (let pitch = PITCH_MIN; pitch <= PITCH_MAX; pitch += 1) {
    if (delivery.media.some((medium) => songProblem(level, pitch, medium) === null)) good.push(pitch);
  }
  return good;
}

export const whalePost: ArcadeRules<WhaleState> = {
  id: "whale-post",
  title: "Whale Post",
  worldId: "waves",
  host: "bubbles",
  theme: "underwater",
  music: "underwater",
  howToPlay: "Drag the note slider (or press ← → for lower and higher), then press Sing! (Space). Where there's a choice, tap Under water or In the air (or press M).",
  levels: DELIVERIES.map((delivery) => ({ id: delivery.id, title: delivery.title, goal: delivery.goal })),
  actions: [
    { id: "lower", label: "Lower", keys: ["ArrowLeft", "ArrowDown"] },
    { id: "higher", label: "Higher", keys: ["ArrowRight", "ArrowUp"] },
    { id: "medium", label: "Water or air", keys: ["m", "M"] },
    { id: "sing", label: "Sing!", keys: [" ", "Enter"], touchButton: true },
  ],
  guess: {
    prompt: "Which note will get through? Tap the slider where you'd sing.",
    start: { x: sliderX(200), y: SLIDER.y },
    goodWithin: 26,
    answer: (_state, level) => {
      const good = goodPitches(level);
      return { x: sliderX(Math.sqrt((good[0] ?? PITCH_MIN) * (good[good.length - 1] ?? PITCH_MAX))), y: SLIDER.y };
    },
  },
  timing: { fixedTimeStepSeconds: 1 / 60 },
  create: createWhale,
  step: stepWhale,
  verdict,
  stars: (state, _level, goodGuess) => Math.min(3, (state.songs === 1 ? 2 : 1) + (goodGuess ? 1 : 0)) as 1 | 2 | 3,
  hud: (state) => ({ lives: SONGS - state.songs, maxLives: SONGS }),
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const delivery = deliveryOf(level);
    const wavelength = soundSpeedIn(state.medium) / state.pitch;
    const gap = delivery.gap ? ` The gap is ${delivery.gap.width} metres wide; the ${delivery.friend} is ${delivery.gap.friendAngle} degrees to the side${delivery.gap.eavesdropper ? ` and a ${delivery.gap.eavesdropper.name} listens at ${delivery.gap.eavesdropper.angle} degrees` : ""}.` : ` The ${delivery.friend} is ${delivery.distance / 1000} kilometres away.`;
    return `Note ${state.pitch} hertz ${state.medium === "water" ? "under water" : "in the air"}: waves ${wavelength.toFixed(2)} metres long.${gap} ${SONGS - state.songs} songs left.`;
  },
  science: {
    idea: "A sound's pitch is how many waves pass each second. The waves always travel at the same speed in the same stuff (much faster in water than in air), so high notes have short waves and low notes long ones. Long waves spread out round the sides of a gap; short ones go straight through like a beam. And the sea soaks up high notes, so whales sing low to be heard far away.",
    formula: "λ = v / f  (v = 1500 m/s in seawater, 343 m/s in air).  Beam through a gap a: sin θ = λ / a.  Time = distance / v.",
    explain: (state, level) => {
      const delivery = deliveryOf(level);
      const wavelength = soundSpeedIn(state.medium) / state.pitch;
      const items = [
        { label: "Your note", value: `${state.pitch} Hz ${state.medium === "water" ? "under water" : "in the air"}` },
        { label: "Wavelength", value: `${wavelength.toFixed(2)} m (speed ${soundSpeedIn(state.medium)} m/s)` },
        { label: "Travel time", value: `${calculateSoundTravelTime(delivery.distance, state.medium).toFixed(1)} s for ${delivery.distance >= 10000 ? `${delivery.distance / 1000} km` : `${delivery.distance} m`}${delivery.deadline ? ` (must be under ${delivery.deadline} s)` : ""}` },
      ];
      if (state.medium === "water") items.push({ label: "Soaked up by the sea", value: `${calculateAbsorptionLoss(state.pitch, delivery.distance).toFixed(1)} dB${delivery.maxLossDb ? ` (heard up to ${delivery.maxLossDb} dB)` : ""}` });
      if (delivery.gap) items.push({ label: "Beam through the gap", value: `±${(calculateBeamHalfAngle(wavelength, delivery.gap.width) / DEG).toFixed(0)}° (friend at ${delivery.gap.friendAngle}°${delivery.gap.eavesdropper ? `, ${delivery.gap.eavesdropper.name} at ${delivery.gap.eavesdropper.angle}°` : ""})` });
      const good = goodPitches(level);
      items.push({ label: "Notes that work", value: good.length ? `${good[0]}–${good[good.length - 1]} Hz` : "none" });
      return items;
    },
    assumptions: "Sound travels at 1500 m/s in seawater and 343 m/s in air, at every pitch. The sea's absorption uses Thorp's formula, made for 100 Hz to 50 kHz in deep cold water; spreading, reflections and the deep sound channel that real whale songs use are left out. A friend hears the song if they are inside the main beam through the gap (sin θ < λ / a); the quieter side beams are ignored. The map is not to scale, but the gap and the drawn waves are.",
  },
};
