import { drawBackdrop, drawLabel, drawParticles } from "../../game-engine/arcade/art/backdrop";
import { createRandom, emitParticles, stepParticles, type Particle } from "../../game-engine/arcade/art/motion";
import { drawArt } from "../../game-engine/arcade/art/shapes";
import { POINTER_DOWN, POINTER_UP, STAGE_HEIGHT, STAGE_WIDTH, type ArcadeGameDefinition, type ArcadeInput } from "../../game-engine/arcade/arcadeTypes";
import { characterPicture } from "../../game-engine/arcade/cast";
import type { SoundEffect } from "../../services/audio/arcadeAudio";
import { SOUND_SPEED_20C, addPhasors, calculatePropagationPhase, travellingDisplacement, type Phasor } from "../../physics/waves";

/**
 * Monster Hush (ROADMAP task 192). Monsters roar at a sleeping baby dragon. A hush horn by the cradle sends out
 * an "anti-wave": when its crests line up with the roar's troughs and it is the same size, the two add up to
 * nothing (destructive interference, src/physics/waves/superposition.ts). Waves from monsters at different
 * distances arrive at different points in their cycle, so they add up (or partly cancel) before the horn
 * sees them.
 */

/** The roar's real pitch, Hz; the waves are shown this many times slower, so one cycle takes a second. */
export const ROAR_HZ = 110;
export const SLOW_MOTION = ROAR_HZ;
export const WAVELENGTH = SOUND_SPEED_20C / ROAR_HZ;
/** Where the cradle is, m from the left edge of the path. */
export const CRADLE_X = 14;
/** Sound at the cradle below this size does not disturb the baby. */
export const QUIET = 0.15;
/** How fast the baby wakes for each unit of sound above QUIET, per second. */
export const WAKE_RATE = 0.25;
export const MAX_HUSH = 2;
const TIMING_RATE = 0.3;
const SIZE_RATE = 0.6;

export interface MonsterSpec {
  readonly name: string;
  readonly colour: string;
  /** Position, m: either fixed or moving between two points over a time span. */
  readonly x: number;
  readonly moveTo?: { readonly x: number; readonly from: number; readonly to: number };
  readonly amplitude: number;
  readonly louder?: { readonly amplitude: number; readonly at: number };
  readonly start: number;
  readonly end: number;
}

export interface HushLevel {
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  readonly monsters: readonly MonsterSpec[];
  readonly duration: number;
  /** Where the horn starts: size and timing (fraction of a cycle for its crest). */
  readonly horn: { readonly size: number; readonly crest: number };
}

const monster = (name: string, colour: string, x: number, amplitude: number, start: number, end: number, extra: Partial<MonsterSpec> = {}): MonsterSpec => ({ name, colour, x, amplitude, start, end, ...extra });

export const HUSH_LEVELS: readonly HushLevel[] = Object.freeze([
  { id: "one-grumble", title: "One grumble", goal: "Slide the blue hush wave so its tops sit under the red roar's dips.", monsters: [monster("Grumble", "#7b5cff", 0, 0.8, 0, 12)], duration: 15, horn: { size: 0.8, crest: 0.6 } },
  { id: "big-roar", title: "Big roar", goal: "The timing is right, but the hush is too small. Make it as big as the roar.", monsters: [monster("Boomer", "#e2463b", 0, 1.3, 0, 12)], duration: 15, horn: { size: 0.3, crest: 0.5 } },
  { id: "both", title: "Size and timing", goal: "Set the size AND the timing of your hush wave.", monsters: [monster("Snarl", "#3ed6a5", 0, 1, 0, 12)], duration: 15, horn: { size: 0.4, crest: 0.15 } },
  { id: "louder", title: "Getting louder", goal: "Snarl gets louder halfway through. Keep up!", monsters: [monster("Snarl", "#3ed6a5", 0, 0.8, 0, 14, { louder: { amplitude: 1.5, at: 8 } })], duration: 17, horn: { size: 0.5, crest: 0.3 } },
  { id: "creeping", title: "Creeping closer", goal: "Grumble creeps closer, so its roar arrives at a different point in its wave. Keep sliding!", monsters: [monster("Grumble", "#7b5cff", 0, 1, 0, 15, { moveTo: { x: 3, from: 6, to: 14 } })], duration: 18, horn: { size: 0.6, crest: 0.2 } },
  { id: "two-monsters", title: "Two monsters", goal: "Two monsters roar together. Their roars add up first, then hush the total.", monsters: [monster("Grumble", "#7b5cff", 0, 0.7, 0, 13), monster("Boomer", "#e2463b", 0.8, 0.7, 0, 13)], duration: 16, horn: { size: 0.5, crest: 0.4 } },
  { id: "joins-in", title: "Someone joins in", goal: "A second monster joins in later. Watch the roar change and fix your hush.", monsters: [monster("Snarl", "#3ed6a5", 0, 0.8, 0, 16), monster("Boomer", "#e2463b", 2, 0.6, 7, 16)], duration: 19, horn: { size: 0.4, crest: 0.8 } },
  { id: "hushing-each-other", title: "Hushing each other", goal: "These two are half a wave apart: they already cancel! Then one stops…", monsters: [monster("Grumble", "#7b5cff", 0, 0.9, 0, 16), monster("Boomer", "#e2463b", WAVELENGTH / 2, 0.9, 0, 9)], duration: 19, horn: { size: 0.5, crest: 0.5 } },
  { id: "three-monsters", title: "Monster choir", goal: "Three monsters! Add up their roars and hush them all.", monsters: [monster("Grumble", "#7b5cff", 0, 0.6, 0, 14), monster("Snarl", "#3ed6a5", 0.4, 0.5, 0, 14), monster("Boomer", "#e2463b", 0.9, 0.7, 0, 14)], duration: 17, horn: { size: 0.3, crest: 0.1 } },
  { id: "finale", title: "Monster party", goal: "The grand finale: louder, closer and one more monster. Keep the baby asleep!", monsters: [monster("Grumble", "#7b5cff", 0, 0.8, 0, 17, { louder: { amplitude: 1.2, at: 6 }, moveTo: { x: 2, from: 9, to: 15 } }), monster("Boomer", "#e2463b", 1.2, 0.6, 10, 17)], duration: 20, horn: { size: 0.5, crest: 0.5 } },
]);

export const hushLevelOf = (level: number): HushLevel => HUSH_LEVELS[Math.min(HUSH_LEVELS.length - 1, Math.max(0, level))] as HushLevel;

/** A monster's position at a time, m. */
export function monsterX(spec: MonsterSpec, time: number): number {
  if (!spec.moveTo) return spec.x;
  const t = Math.min(1, Math.max(0, (time - spec.moveTo.from) / (spec.moveTo.to - spec.moveTo.from)));
  return spec.x + (spec.moveTo.x - spec.x) * t;
}

/** A monster's loudness as it roars at `time` (0 when not roaring). */
function loudnessAt(spec: MonsterSpec, time: number): number {
  if (time < spec.start || time >= spec.end) return 0;
  return spec.louder && time >= spec.louder.at ? spec.louder.amplitude : spec.amplitude;
}

/** Seconds (game time) for sound to go from x to the cradle: one wavelength per second in slow motion. */
const travel = (x: number) => (CRADLE_X - x) / WAVELENGTH;

/** One monster's wave as it reaches the cradle now: the roar sent one travel time ago, with the path's phase. */
export function roarAtCradle(spec: MonsterSpec, time: number): Phasor {
  const x = monsterX(spec, time);
  return { amplitude: loudnessAt(spec, time - travel(x)), phase: calculatePropagationPhase(CRADLE_X - x, WAVELENGTH) };
}

/** Everything the monsters send to the cradle now, added up. */
export const totalRoar = (level: number, time: number): Phasor => addPhasors(hushLevelOf(level).monsters.map((spec) => roarAtCradle(spec, time)));

/** The roar as it will be once every roaring monster's wave has arrived (what the horn's microphone hears coming). */
export function upcomingRoar(level: number, time: number): Phasor {
  return addPhasors(hushLevelOf(level).monsters.map((spec) => ({ amplitude: loudnessAt(spec, time), phase: calculatePropagationPhase(CRADLE_X - monsterX(spec, time), WAVELENGTH) })));
}

export interface HushState {
  /** The horn's wave at the cradle: size and phase. */
  readonly horn: Phasor;
  readonly dragging: boolean;
  readonly sleep: number;
  readonly loudest: number;
  readonly time: number;
  readonly fx: readonly Particle[];
  readonly emissions: number;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

/** What the baby hears: the roars plus the horn. */
export function soundAtCradle(state: Pick<HushState, "horn">, level: number, time: number): number {
  const roars = hushLevelOf(level).monsters.map((spec) => roarAtCradle(spec, time));
  const anyRoar = roars.some((roar) => roar.amplitude > 0);
  return addPhasors(anyRoar ? [...roars, state.horn] : roars).amplitude;
}

/** Panel geometry: one cycle of the sound at the cradle. */
export const PANEL = Object.freeze({ x0: 230, x1: 590, mid: 432, scale: 40 });
/** A wave's phasor A cos(2πs + φ) has its crest at s = −φ/2π. */
export const crestPoint = (wave: Phasor) => {
  const s = (((-wave.phase / (2 * Math.PI)) % 1) + 1) % 1;
  return { x: PANEL.x0 + s * (PANEL.x1 - PANEL.x0), y: PANEL.mid - wave.amplitude * PANEL.scale };
};
const hornFromPoint = (x: number, y: number): Phasor => {
  const s = Math.min(1, Math.max(0, (x - PANEL.x0) / (PANEL.x1 - PANEL.x0)));
  return { amplitude: Math.min(MAX_HUSH, Math.max(0, (PANEL.mid - y) / PANEL.scale)), phase: -2 * Math.PI * s };
};

export function createHush(level: number): HushState {
  const horn = hushLevelOf(level).horn;
  return { horn: { amplitude: horn.size, phase: -2 * Math.PI * horn.crest }, dragging: false, sleep: 1, loudest: 0, time: 0, fx: [], emissions: 0, events: [] };
}

function addEvent(events: HushState["events"], effect: SoundEffect): HushState["events"] {
  const id = (events[events.length - 1]?.id ?? 0) + 1;
  return [...events, { id, effect }].slice(-8);
}

export function stepHush(state: HushState, input: ArcadeInput, dt: number, level: number): HushState {
  let { horn, dragging, events, fx, emissions } = state;
  const pointer = input.pointer;
  if (input.pressed.has(POINTER_DOWN) && pointer && pointer.x > PANEL.x0 - 30 && pointer.x < PANEL.x1 + 30 && pointer.y > PANEL.mid - 110 && pointer.y < PANEL.mid + 90) dragging = true;
  if (dragging && pointer?.down) horn = hornFromPoint(pointer.x, pointer.y);
  if (input.pressed.has(POINTER_UP) || !pointer?.down) dragging = false;
  const shift = (input.held.has("later") ? 1 : 0) - (input.held.has("earlier") ? 1 : 0);
  const grow = (input.held.has("bigger") ? 1 : 0) - (input.held.has("smaller") ? 1 : 0);
  if (shift !== 0 || grow !== 0) {
    horn = { amplitude: Math.min(MAX_HUSH, Math.max(0, horn.amplitude + grow * SIZE_RATE * dt)), phase: horn.phase - shift * 2 * Math.PI * TIMING_RATE * dt };
  }
  const time = state.time + dt;
  const sound = soundAtCradle({ horn }, level, time);
  const sleep = Math.max(0, state.sleep - WAKE_RATE * Math.max(0, sound - QUIET) * dt);
  if (Math.floor(state.sleep * 10) > Math.floor(sleep * 10)) {
    events = addEvent(events, "bounce");
    emissions += 1;
    fx = emitParticles(fx, { x: 860, y: 250, count: 3, speed: 60, direction: -Math.PI / 2, spread: 1, life: 1, size: 8, colours: ["#ffd23f"], shape: "star" }, createRandom(emissions * 104729));
  }
  if (sleep === 0 && state.sleep > 0) events = addEvent(events, "lose");
  return { horn, dragging, sleep, loudest: Math.max(state.loudest, sound), time, fx: stepParticles(fx, dt, -40, 0.5), emissions, events };
}

function verdict(state: HushState, level: number) {
  const entry = hushLevelOf(level);
  if (state.sleep <= 0) return { status: "lost" as const, message: "WAAAH! The baby woke up. The hush wave must be as big as the roar, with its tops under the roar's dips." };
  if (state.time >= entry.duration) return { status: "won" as const, message: `Shhh… the baby slept through it${state.sleep > 0.95 ? " without a stir" : ""}!` };
  const sound = soundAtCradle(state, level, state.time);
  const roar = totalRoar(level, state.time).amplitude;
  if (roar === 0) return { status: "playing" as const, message: "Here comes the roar! Get your hush wave ready." };
  return { status: "playing" as const, message: sound <= QUIET ? "Perfect hush! The waves cancel." : sound > roar ? "Louder! Your wave is adding to the roar. Move its tops under the dips." : "Quieter, but not silent yet. Fix the size and timing." };
}

// ---------- drawing ----------

const PATH_Y = 210;
const PX_PER_M = 48;
const PATH_X0 = 150;
const toPathX = (x: number) => PATH_X0 + x * PX_PER_M;

function drawMonster(context: CanvasRenderingContext2D, x: number, y: number, colour: string, roaring: boolean, time: number): void {
  context.fillStyle = colour;
  context.beginPath();
  context.ellipse(x, y, 30, 36, 0, 0, 2 * Math.PI);
  context.fill();
  for (const side of [-1, 1]) {
    context.beginPath();
    context.moveTo(x + side * 14, y - 30);
    context.lineTo(x + side * 22, y - 52);
    context.lineTo(x + side * 4, y - 34);
    context.fill();
  }
  context.fillStyle = "#ffffff";
  context.beginPath();
  context.arc(x - 9, y - 10, 7, 0, 2 * Math.PI);
  context.arc(x + 11, y - 10, 7, 0, 2 * Math.PI);
  context.fill();
  context.fillStyle = "#1d2440";
  context.beginPath();
  context.arc(x - 8, y - 9, 3, 0, 2 * Math.PI);
  context.arc(x + 12, y - 9, 3, 0, 2 * Math.PI);
  context.fill();
  context.beginPath();
  if (roaring) context.ellipse(x + 2, y + 12, 12, 8 + 3 * Math.abs(Math.sin(time * 6)), 0, 0, 2 * Math.PI);
  else context.ellipse(x + 2, y + 14, 8, 2, 0, 0, 2 * Math.PI);
  context.fill();
}

function drawCradle(context: CanvasRenderingContext2D, x: number, y: number, sleep: number): void {
  context.fillStyle = "#c98a3c";
  context.beginPath();
  context.ellipse(x, y + 18, 54, 26, 0, 0, Math.PI);
  context.fill();
  context.fillStyle = "#3ed6a5";
  context.beginPath();
  context.arc(x, y, 22, 0, 2 * Math.PI);
  context.fill();
  context.strokeStyle = "#1d2440";
  context.lineWidth = 3;
  context.beginPath();
  if (sleep > 0.4) {
    context.arc(x - 8, y - 2, 5, 0.1 * Math.PI, 0.9 * Math.PI);
    context.moveTo(x + 13, y - 2);
    context.arc(x + 8, y - 2, 5, 0.1 * Math.PI, 0.9 * Math.PI);
  } else {
    context.arc(x - 8, y - 2, 4, 0, 2 * Math.PI);
    context.moveTo(x + 12, y - 2);
    context.arc(x + 8, y - 2, 4, 0, 2 * Math.PI);
  }
  context.stroke();
  context.fillStyle = "#ffe08a";
  context.beginPath();
  context.ellipse(x, y + 26, 56, 18, 0, 0, Math.PI);
  context.fill();
}

/** One cycle of a wave in the panel. */
function panelCurve(context: CanvasRenderingContext2D, wave: Phasor, colour: string, width: number): void {
  context.strokeStyle = colour;
  context.lineWidth = width;
  context.beginPath();
  for (let i = 0; i <= 60; i += 1) {
    const s = i / 60;
    const x = PANEL.x0 + s * (PANEL.x1 - PANEL.x0);
    const y = PANEL.mid - wave.amplitude * PANEL.scale * Math.cos(2 * Math.PI * s + wave.phase);
    if (i === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  }
  context.stroke();
}

function drawHush(context: CanvasRenderingContext2D, state: HushState, _input: ArcadeInput, frame: { time: number; reducedMotion: boolean }, level: number): void {
  const entry = hushLevelOf(level);
  drawBackdrop(context, "night", { width: STAGE_WIDTH, height: STAGE_HEIGHT, horizon: 300, time: frame.time, reducedMotion: frame.reducedMotion });
  context.fillStyle = "#2e6b45";
  context.fillRect(0, 290, STAGE_WIDTH, 250);
  const waveTime = frame.reducedMotion ? 0 : state.time;
  // The roar along the path: each monster's travelling wave, added up.
  context.strokeStyle = "#ff6b5a";
  context.lineWidth = 3;
  context.beginPath();
  for (let px = PATH_X0; px <= toPathX(CRADLE_X); px += 3) {
    const x = (px - PATH_X0) / PX_PER_M;
    let y = 0;
    for (const spec of entry.monsters) {
      const from = monsterX(spec, state.time);
      if (x < from) continue;
      const retarded = state.time - (x - from) / WAVELENGTH;
      y += travellingDisplacement({ amplitude: loudnessAt(spec, retarded), phase: 0 }, 1, WAVELENGTH, from, Number.NEGATIVE_INFINITY, x, waveTime);
    }
    if (px === PATH_X0) context.moveTo(px, PATH_Y - y * 34);
    else context.lineTo(px, PATH_Y - y * 34);
  }
  context.stroke();
  entry.monsters.forEach((spec) => {
    drawMonster(context, toPathX(monsterX(spec, state.time)), PATH_Y - 70, spec.colour, loudnessAt(spec, state.time) > 0, frame.reducedMotion ? 0 : frame.time);
  });
  const sound = soundAtCradle(state, level, state.time);
  // The horn and the sound at the cradle.
  context.fillStyle = "#5ab4ff";
  context.beginPath();
  context.moveTo(toPathX(CRADLE_X) - 70, PATH_Y + 40);
  context.lineTo(toPathX(CRADLE_X) - 30, PATH_Y + 24);
  context.lineTo(toPathX(CRADLE_X) - 30, PATH_Y + 60);
  context.fill();
  drawCradle(context, toPathX(CRADLE_X) + 40, PATH_Y - 10, state.sleep);
  if (sound > QUIET && !frame.reducedMotion) {
    context.strokeStyle = "#ffd23f";
    context.lineWidth = 3;
    for (let i = 0; i < 3; i += 1) {
      context.beginPath();
      context.arc(toPathX(CRADLE_X) + 40, PATH_Y - 10, 34 + i * 10 + ((frame.time * 30) % 10), -0.6, 0.6);
      context.stroke();
    }
  }
  drawParticles(context, state.fx);

  // The tuning panel: one cycle of each wave at the cradle.
  context.fillStyle = "rgb(11 16 48 / 80%)";
  context.beginPath();
  context.roundRect(PANEL.x0 - 40, PANEL.mid - 104, PANEL.x1 - PANEL.x0 + 80, 194, 16);
  context.fill();
  context.strokeStyle = "rgb(255 255 255 / 25%)";
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(PANEL.x0, PANEL.mid);
  context.lineTo(PANEL.x1, PANEL.mid);
  context.stroke();
  // The roar reaching the cradle now; before the first roar arrives, what the horn's microphone hears coming.
  const arriving = totalRoar(level, state.time);
  const coming = hushLevelOf(level).monsters.some((spec) => roarAtCradle(spec, state.time).amplitude > 0) ? arriving : upcomingRoar(level, state.time);
  if (state.time === 0 && entry.monsters.length > 1) {
    // Before the show, each monster separately: adding them up is part of the guess.
    entry.monsters.forEach((spec) => panelCurve(context, { amplitude: loudnessAt(spec, 0), phase: calculatePropagationPhase(CRADLE_X - monsterX(spec, 0), WAVELENGTH) }, spec.colour, 2));
  } else {
    panelCurve(context, coming, "#ff6b5a", 3);
    panelCurve(context, addPhasors([coming, state.horn]), "#e9f3ff", 2);
  }
  panelCurve(context, state.horn, "#5ab4ff", 4);
  const handle = crestPoint(state.horn);
  context.fillStyle = "#5ab4ff";
  context.strokeStyle = "#ffffff";
  context.lineWidth = 3;
  context.beginPath();
  context.arc(handle.x, handle.y, 14, 0, 2 * Math.PI);
  context.fill();
  context.stroke();
  drawLabel(context, "Red: roar   Blue: your hush (drag)   White: what the baby hears", 410, PANEL.mid + 76, "night");
  drawArt(context, characterPicture("ember", state.sleep > 0.6 ? "idle" : "surprised"), 790, 420, 100);
  drawLabel(context, `Bedtime: ${Math.min(entry.duration, Math.floor(state.time))} of ${entry.duration} s`, 790, 350, "night");
}

export const monsterHush: ArcadeGameDefinition<HushState> = {
  id: "monster-hush",
  title: "Monster Hush",
  worldId: "waves",
  host: "ember",
  theme: "night",
  music: "night",
  howToPlay: "Drag the blue ball in the wave panel: left and right change the timing, up and down the size. Keys: ← → timing, ↑ ↓ size. Make the white line flat!",
  levels: HUSH_LEVELS.map((entry) => ({ id: entry.id, title: entry.title, goal: entry.goal })),
  actions: [
    { id: "earlier", label: "Earlier", keys: ["ArrowLeft"], hold: true },
    { id: "later", label: "Later", keys: ["ArrowRight"], hold: true },
    { id: "bigger", label: "Bigger", keys: ["ArrowUp"], hold: true },
    { id: "smaller", label: "Smaller", keys: ["ArrowDown"], hold: true },
  ],
  guess: {
    prompt: "Where should the top of your hush wave go to cancel the roar? Tap that spot in the wave panel.",
    start: { x: (PANEL.x0 + PANEL.x1) / 2, y: PANEL.mid - PANEL.scale },
    goodWithin: 24,
    answer: (_state, level) => crestPoint({ amplitude: upcomingRoar(level, 0).amplitude, phase: upcomingRoar(level, 0).phase + Math.PI }),
  },
  timing: { fixedTimeStepSeconds: 1 / 60 },
  create: createHush,
  step: stepHush,
  verdict,
  stars: (state, _level, goodGuess) => Math.min(3, (state.sleep >= 0.75 ? 2 : 1) + (goodGuess ? 1 : 0)) as 1 | 2 | 3,
  hud: (state) => ({
    meter: { label: "Sleep", value: state.sleep, text: `${Math.round(state.sleep * 100)} %` },
  }),
  draw: drawHush,
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const roar = totalRoar(level, state.time);
    return `The roar at the cradle is ${roar.amplitude.toFixed(2)} big. Your hush wave is ${state.horn.amplitude.toFixed(2)} big with its top at ${Math.round(((((-state.horn.phase / (2 * Math.PI)) % 1) + 1) % 1) * 100)} percent of the cycle. The baby hears ${soundAtCradle(state, level, state.time).toFixed(2)}; sleep ${Math.round(state.sleep * 100)} percent.`;
  },
  science: {
    idea: "When two waves meet, they add up. If one wave's top meets the other's dip, they cancel and you hear nothing: that's destructive interference. Noise-cancelling headphones work like this. Monsters at different distances send waves that arrive at different points in their cycle, so their roars can add up or partly cancel before they reach the cradle.",
    formula: "Waves add: y = y₁ + y₂.  Same size and half a wavelength (half a cycle) apart → y = 0.  Distance x shifts a wave by x / λ cycles, with λ = v / f.",
    explain: (state, level) => {
      const roar = totalRoar(level, state.time);
      return [
        { label: "Roar pitch and wavelength", value: `${ROAR_HZ} Hz, λ = ${WAVELENGTH.toFixed(2)} m` },
        { label: "Roar at the cradle now", value: `size ${roar.amplitude.toFixed(2)}` },
        { label: "Your hush wave", value: `size ${state.horn.amplitude.toFixed(2)}` },
        { label: "What the baby hears", value: `${soundAtCradle(state, level, state.time).toFixed(2)} (quiet below ${QUIET})` },
        { label: "Loudest moment", value: state.loudest.toFixed(2) },
      ];
    },
    assumptions: `The roars are pure ${ROAR_HZ} Hz tones travelling along one line at ${SOUND_SPEED_20C} m/s, shown ${SLOW_MOTION} times slower so you can see the waves move; they don't fade with distance. The hush horn sits by the cradle and sends its wave the same way as the roars; it switches on whenever a roar arrives, and changes to it take effect at once. The baby wakes a little for every bit of sound above ${QUIET}. A moving monster's pitch shift (the Doppler effect) is left out.`,
  },
};
