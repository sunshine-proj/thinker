import { holdSteps } from "../../../game-engine/play3d/holdSteps";
import { createRandom, emitParticles, stepParticles, type Particle } from "../../../game-engine/arcade/art/motion";
import { POINTER_DOWN, POINTER_UP, type ArcadeInput, type ArcadeRules, type ArcadeTone } from "../../../game-engine/arcade/arcadeTypes";
import type { SoundEffect } from "../../../services/audio/arcadeAudio";
import { calculateJarFrequency, calculateSpeedOfSound, calculateWaterDepthForFrequency } from "../../../physics/waves";
import { STRING_ROUNDS, adjustString, createString, stringProblem, stringHz, type StringSetting } from "./strings";

/**
 * Bottle Band (ROADMAP tasks 296 and 297): pour water into jars until they play a song's notes, then three strings
 * from Virtual Guitar (strings.ts). A jar is a pipe closed at the water: f = v / 4L (src/physics/waves/airColumn.ts).
 */
export const JAR_HEIGHT = 0.25;
export const JAR_RADIUS = 0.03;
export const SOUND_SPEED = calculateSpeedOfSound(20);
export const TOLERANCE = 0.015;
export const MAX_WATER_CM = 22;
export const WATER_STEP = 0.1;
export const CHECKS = 6;
const START_WATER = 2;

interface Note { readonly name: string; readonly hz: number }
export interface Song { readonly id: string; readonly title: string; readonly goal: string; readonly notes: readonly Note[] }
const note = (name: string, hz: number): Note => ({ name, hz });

export const SONGS: readonly Song[] = Object.freeze([
  { id: "song-1", title: "Tuning fork", goal: "Tune one jar to the note A (440 Hz), the note orchestras tune to.", notes: [note("A4", 440)] },
  { id: "song-2", title: "Happy chord", goal: "Tune three jars to C, E and G: together they make a happy major chord.", notes: [note("C5", 523.25), note("E5", 659.26), note("G5", 783.99)] },
  { id: "song-3", title: "Little tune", goal: "Tune four jars to C, D, E and G, then play your tune.", notes: [note("C5", 523.25), note("D5", 587.33), note("E5", 659.26), note("G5", 783.99)] },
  { id: "song-4", title: "Low hum", goal: "Two low notes, E and A. Low notes need lots of air, so only a little water.", notes: [note("E4", 329.63), note("A4", 440)] },
  { id: "song-5", title: "Octave jump", goal: "Tune one jar to A (440 Hz) and the other an octave higher, to 880 Hz.", notes: [note("A4", 440), note("A5", 880)] },
  { id: "song-6", title: "Sad chord", goal: "A, C and E make a minor chord, which sounds a little sad.", notes: [note("A4", 440), note("C5", 523.25), note("E5", 659.26)] },
  { id: "song-7", title: "Twinkle", goal: "The first notes of a famous lullaby: C, G and A.", notes: [note("C5", 523.25), note("G5", 783.99), note("A5", 880)] },
  { id: "song-8", title: "Scale climb", goal: "Four steps up the scale: C, D, E and F.", notes: [note("C5", 523.25), note("D5", 587.33), note("E5", 659.26), note("F5", 698.46)] },
  { id: "song-9", title: "High bells", goal: "Three high notes, up to a high C. Very little air is left in that jar!", notes: [note("E5", 659.26), note("G5", 783.99), note("C6", 1046.5)] },
  { id: "song-10", title: "Grand concert", goal: "C, E, G and the C an octave above: the big finish!", notes: [note("C5", 523.25), note("E5", 659.26), note("G5", 783.99), note("C6", 1046.5)] },
]);

export const isString = (level: number): boolean => level >= SONGS.length;
export const songOf = (level: number): Song => SONGS[Math.min(SONGS.length - 1, Math.max(0, level))] as Song;
export const jarFrequency = (waterCm: number): number => calculateJarFrequency(JAR_HEIGHT, waterCm / 100, JAR_RADIUS, SOUND_SPEED);
export const waterForNote = (hz: number): number => calculateWaterDepthForFrequency(JAR_HEIGHT, JAR_RADIUS, SOUND_SPEED, hz) * 100;
export const inTune = (waterCm: number, hz: number): boolean => Math.abs(jarFrequency(waterCm) / hz - 1) <= TOLERANCE;

// ---------- the stage ----------
export const JAR = Object.freeze({ bottom: 420, perCm: 10, width: 90, spacing: 180 });
export const jarX = (level: number, index: number) => 480 + (index - (songOf(level).notes.length - 1) / 2) * JAR.spacing;
export const waterY = (waterCm: number) => JAR.bottom - waterCm * JAR.perCm;

export interface BandState {
  readonly water: readonly number[];
  readonly selected: number;
  /** The string in the guitar levels; null for jars. */
  readonly string: StringSetting | null;
  readonly dragging: boolean;
  /** Where a drag on the string started, for dragging relative to it. */
  readonly anchor: { readonly x: number; readonly y: number; readonly value: number } | null;
  readonly holdFor: number;
  readonly checks: number;
  /** The last check, jar by jar; null before it and after any change. */
  readonly tuned: readonly boolean[] | null;
  readonly listens: number;
  readonly tones: readonly ArcadeTone[];
  readonly time: number;
  readonly fx: readonly Particle[];
  readonly emissions: number;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

export function createBand(level: number): BandState {
  return {
    water: isString(level) ? [] : songOf(level).notes.map(() => START_WATER),
    selected: 0,
    string: isString(level) ? createString(level - SONGS.length) : null,
    dragging: false,
    anchor: null,
    holdFor: 0,
    checks: 0,
    tuned: null,
    listens: 0,
    tones: [],
    time: 0,
    fx: [],
    emissions: 0,
    events: [],
  };
}

function addEvent(events: BandState["events"], effect: SoundEffect): BandState["events"] {
  const id = (events[events.length - 1]?.id ?? 0) + 1;
  return [...events, { id, effect }].slice(-8);
}

const clampWater = (cm: number) => Math.round(Math.min(MAX_WATER_CM, Math.max(0, cm)) * 10) / 10;

export function stepBand(state: BandState, input: ArcadeInput, dt: number, level: number): BandState {
  let { water, selected, string, dragging, anchor, holdFor, checks, tuned, listens, tones, events, fx, emissions } = state;
  const down = (id: string) => input.held.has(id) || input.pressed.has(id);
  const way = (down("more") ? 1 : 0) - (down("less") ? 1 : 0);
  const sideways = (input.pressed.has("next") ? 1 : 0) - (input.pressed.has("previous") ? 1 : 0);
  const pointer = input.pointer;
  const done = tuned !== null && tuned.every(Boolean);
  if (!done && checks < CHECKS) {
    if (string) {
      const moved = adjustString(level - SONGS.length, { string, anchor, holdFor }, input, dt);
      if (moved.string.value !== string.value) tuned = null;
      ({ string, anchor, holdFor } = moved);
    } else {
      const count = water.length;
      if (sideways !== 0) selected = (selected + sideways + count) % count;
      const next = [...water];
      if (way === 0) holdFor = 0;
      else {
        next[selected] = clampWater(next[selected]! + way * holdSteps(holdFor, dt, 5) * WATER_STEP);
        holdFor += dt;
      }
      if (input.pressed.has(POINTER_DOWN) && pointer && pointer.y > JAR.bottom - 270 && pointer.y < JAR.bottom + 12) {
        const hit = water.findIndex((_, index) => Math.abs(pointer.x - jarX(level, index)) <= JAR.width / 2 + 20);
        if (hit >= 0) {
          selected = hit;
          dragging = true;
        }
      }
      if (dragging && pointer?.down) next[selected] = clampWater((JAR.bottom - pointer.y) / JAR.perCm);
      if (next.some((value, index) => value !== water[index])) {
        water = next;
        tuned = null;
      }
    }
  }
  if (input.pressed.has(POINTER_UP) || !pointer?.down) dragging = false;

  if (input.pressed.has("listen")) {
    // Listen plays what you have, then the note wanted, in turn.
    const target = listens % 2 === 1;
    const hz = string ? (target ? STRING_ROUNDS[level - SONGS.length]!.targetHz : stringHz(level - SONGS.length, string)) : target ? songOf(level).notes[selected]!.hz : jarFrequency(water[selected]!);
    listens += 1;
    tones = [...tones, { id: listens, frequency: hz, seconds: 0.6, type: target ? ("triangle" as const) : ("sine" as const) }].slice(-4);
  }

  if (input.pressed.has("check") && checks < CHECKS && !(tuned !== null && tuned.every(Boolean))) {
    tuned = string ? [stringProblem(level - SONGS.length, string) === null] : songOf(level).notes.map((wanted, index) => inTune(water[index]!, wanted.hz));
    if (tuned.every(Boolean)) {
      events = addEvent(events, "catch");
      emissions += 1;
      fx = emitParticles(fx, { x: 480, y: 220, count: 28, speed: 260, direction: 0, spread: Math.PI * 2, life: 1.3, size: 9, colours: ["#ffd23f", "#ff8fb1", "#3ed6a5"], shape: "star" }, createRandom(emissions * 7919 + level));
      // The finished tune, note after note, is played by the shell from these.
      const notes = string ? [STRING_ROUNDS[level - SONGS.length]!.targetHz] : songOf(level).notes.map((wanted) => wanted.hz);
      tones = [...tones, ...notes.map((hz, index) => ({ id: listens + index + 1, frequency: hz, seconds: 0.4, type: "triangle" as const }))].slice(-4);
      listens += notes.length;
    } else {
      checks += 1;
      events = addEvent(events, checks >= CHECKS ? "lose" : "tap");
    }
  }
  return { water, selected, string, dragging, anchor, holdFor, checks, tuned, listens, tones, time: state.time + dt, fx: stepParticles(fx, dt, 300, 0.5), emissions, events };
}

function verdict(state: BandState, level: number) {
  const won = state.tuned !== null && state.tuned.every(Boolean);
  if (state.string) {
    const round = STRING_ROUNDS[level - SONGS.length]!;
    if (won) return { status: "won" as const, message: `In tune! The string rings ${stringHz(level - SONGS.length, state.string).toFixed(1)} Hz.` };
    const why = state.tuned ? stringProblem(level - SONGS.length, state.string) : null;
    if (state.checks >= CHECKS) return { status: "lost" as const, message: `Six plucks and still out of tune. ${why ?? round.hint}` };
    return { status: "playing" as const, message: why ?? round.goal };
  }
  const song = songOf(level);
  if (won) return { status: "won" as const, message: `In tune! Your jars play ${song.notes.map((wanted) => wanted.name).join(", ")}.` };
  const off = state.tuned ? state.tuned.flatMap((ok, index) => (ok ? [] : [index + 1])) : [];
  const which = off.length ? `Jar${off.length > 1 ? "s" : ""} ${off.join(" and ")} ${off.length > 1 ? "are" : "is"} out of tune.` : "";
  if (state.checks >= CHECKS) return { status: "lost" as const, message: `The band gave up after six checks. ${which} More water makes a higher note.` };
  return { status: "playing" as const, message: which ? `${which} Listen and pour again.` : "Fill the jars, listen, then check your tuning." };
}

export const bottleBand: ArcadeRules<BandState> = {
  id: "bottle-band",
  title: "Bottle Band",
  worldId: "waves",
  host: "ember",
  theme: "day",
  music: "sunny",
  howToPlay: "Drag the water in a jar up or down (← → choose a jar, ↑ ↓ pour). L plays your note and then the wanted one. Check (Space) when your band sounds right: six checks a song.",
  levels: [...SONGS, ...STRING_ROUNDS].map((entry) => ({ id: entry.id, title: entry.title, goal: entry.goal })),
  actions: [
    { id: "previous", label: "Left jar", keys: ["ArrowLeft"] },
    { id: "next", label: "Right jar", keys: ["ArrowRight"] },
    { id: "less", label: "Less", keys: ["ArrowDown"], hold: true, touchButton: true },
    { id: "more", label: "More", keys: ["ArrowUp"], hold: true, touchButton: true },
    { id: "listen", label: "Listen", keys: ["l", "L"], touchButton: true },
    { id: "check", label: "Check", keys: [" ", "Enter"], touchButton: true },
  ],
  timing: { fixedTimeStepSeconds: 1 / 60 },
  create: createBand,
  step: stepBand,
  verdict,
  stars: (state) => (state.checks === 0 ? 3 : state.checks <= 2 ? 2 : 1),
  hud: (state) => ({ lives: CHECKS - state.checks, maxLives: CHECKS }),
  sounds: (state) => state.events,
  tones: (state) => state.tones,
  describe: (state, _input, level) => {
    if (state.string) return `${STRING_ROUNDS[level - SONGS.length]!.describe(state.string)} It rings ${stringHz(level - SONGS.length, state.string).toFixed(1)} hertz. ${CHECKS - state.checks} plucks left.`;
    return `${songOf(level).notes.map((wanted, index) => `Jar ${index + 1} has ${state.water[index]!.toFixed(1)} centimetres of water and plays ${jarFrequency(state.water[index]!).toFixed(0)} hertz; the note wanted is ${wanted.name}`).join(". ")}. Jar ${state.selected + 1} is chosen. ${CHECKS - state.checks} checks left.`;
  },
  science: {
    idea: "Blowing across a jar makes the air inside hum. The air column fits a quarter of a sound wave, so less air (more water) means a higher note. A string is the same idea: shorter, tighter or lighter strings sound higher.",
    formula: "Jar: f = v / 4L.  String: fₙ = (n / 2L) √(T / μ).  An octave up is double the frequency.",
    explain: (state, level) => {
      if (state.string) return STRING_ROUNDS[level - SONGS.length]!.explain(state.string);
      return songOf(level).notes.map((wanted, index) => ({ label: `Jar ${index + 1}: ${wanted.name} (${wanted.hz.toFixed(0)} Hz)`, value: `${jarFrequency(state.water[index]!).toFixed(0)} Hz with ${state.water[index]!.toFixed(1)} cm of water` }));
    },
    assumptions: `Straight-sided jars 25 cm tall and 6 cm wide, blown across the top, air at 20 °C (${SOUND_SPEED.toFixed(0)} m/s), the open-end correction 0.6 r and only the lowest note; in tune means within ${TOLERANCE * 100} %. Real bottles with narrow necks sound lower. The strings are ideal: perfectly flexible, with no damping and no instrument body.`,
  },
};
