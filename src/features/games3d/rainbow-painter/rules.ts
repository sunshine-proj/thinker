import { createRandom, emitParticles, stepParticles, type Particle } from "../../../game-engine/arcade/art/motion";
import { POINTER_DOWN, POINTER_UP, type ArcadeInput, type ArcadeRules } from "../../../game-engine/arcade/arcadeTypes";
import type { SoundEffect } from "../../../services/audio/arcadeAudio";
import { calculateCrownGlassIndex, calculatePrismDeviation } from "../../../physics/optics";
import { DROPS, adjustDrop, dropProblem, traceBow, type DropLevel, type DropState } from "./raindrop";

/**
 * Rainbow Painter (ROADMAP task 293): turn a glass prism by dragging and paint a picture with the colour that falls on
 * each spot (src/physics/optics/prism.ts). Three raindrop levels follow, taken in from Rainbow Creator.
 */
export const APEX_DEGREES = 60;

export const COLOURS = [
  { name: "violet", from: 400, to: 450, css: "#7048e8" },
  { name: "blue", from: 450, to: 495, css: "#1c7ed6" },
  { name: "green", from: 495, to: 570, css: "#37b24d" },
  { name: "yellow", from: 570, to: 590, css: "#fcc419" },
  { name: "orange", from: 590, to: 620, css: "#fd7e14" },
  { name: "red", from: 620, to: 700, css: "#e03131" },
] as const;
export type ColourName = (typeof COLOURS)[number]["name"];

interface Spot { readonly label: string; readonly colour: ColourName; readonly deviation: number }
interface Picture { readonly title: string; readonly goal: string; readonly spots: readonly Spot[]; readonly paints: number }
export const PICTURES: readonly Picture[] = [
  {
    title: "A flower",
    goal: "Paint the petal red, the middle yellow and the leaf green. Turn the prism so the right colour lands on each spot.",
    spots: [{ label: "petal", colour: "red", deviation: 42 }, { label: "middle", colour: "yellow", deviation: 41.5 }, { label: "leaf", colour: "green", deviation: 43 }],
    paints: 6,
  },
  {
    title: "Rainbow arch",
    goal: "Paint all six colours of the rainbow, in order, with only 9 drops of paint.",
    spots: [
      { label: "outer band", colour: "red", deviation: 40.5 }, { label: "band 2", colour: "orange", deviation: 41 }, { label: "band 3", colour: "yellow", deviation: 41.5 },
      { label: "band 4", colour: "green", deviation: 42 }, { label: "band 5", colour: "blue", deviation: 42.5 }, { label: "inner band", colour: "violet", deviation: 43 },
    ],
    paints: 9,
  },
  {
    title: "The lowest spot",
    goal: "One spot is so low that some colours can never bend that little. Paint the picture with 6 drops.",
    spots: [{ label: "sunset", colour: "red", deviation: 38.6 }, { label: "sea", colour: "blue", deviation: 40 }, { label: "grass", colour: "green", deviation: 39 }, { label: "night sky", colour: "violet", deviation: 40.5 }],
    paints: 6,
  },
  { title: "Sunrise", goal: "Paint a sunrise in red, orange and yellow.", spots: [{ label: "sky", colour: "orange", deviation: 41.5 }, { label: "sun", colour: "yellow", deviation: 42 }, { label: "clouds", colour: "red", deviation: 41 }], paints: 5 },
  { title: "Under the sea", goal: "Paint the water blue, the seaweed green and a violet fish.", spots: [{ label: "water", colour: "blue", deviation: 42 }, { label: "seaweed", colour: "green", deviation: 41.5 }, { label: "fish", colour: "violet", deviation: 43 }], paints: 5 },
  { title: "Two of a kind", goal: "Two red spots at very different heights. The same colour can land in different places!", spots: [{ label: "apple", colour: "red", deviation: 39 }, { label: "cherry", colour: "red", deviation: 43 }], paints: 4 },
  { title: "Butterfly", goal: "Five spots on a butterfly's wings, with only 7 drops.", spots: [{ label: "wing tip", colour: "violet", deviation: 43.5 }, { label: "spot", colour: "orange", deviation: 41 }, { label: "edge", colour: "yellow", deviation: 40.5 }, { label: "body", colour: "green", deviation: 42 }, { label: "band", colour: "blue", deviation: 42.5 }], paints: 7 },
  { title: "Low and high", goal: "One spot is very low and one very high. Find the angles!", spots: [{ label: "ground", colour: "red", deviation: 38.8 }, { label: "sky", colour: "blue", deviation: 44 }], paints: 3 },
  { title: "Garden", goal: "Paint a garden: green grass, yellow sun, red rose and blue sky, with 6 drops.", spots: [{ label: "grass", colour: "green", deviation: 40 }, { label: "sun", colour: "yellow", deviation: 42.5 }, { label: "rose", colour: "red", deviation: 39.5 }, { label: "sky", colour: "blue", deviation: 41 }], paints: 6 },
  { title: "Masterpiece", goal: "Six colours scattered all over the canvas, with only 8 drops of paint.", spots: [{ label: "a", colour: "violet", deviation: 42 }, { label: "b", colour: "red", deviation: 42 }, { label: "c", colour: "green", deviation: 40 }, { label: "d", colour: "orange", deviation: 43 }, { label: "e", colour: "blue", deviation: 41 }, { label: "f", colour: "yellow", deviation: 39.5 }], paints: 8 },
];

/** Deviation (degrees) of light of one wavelength through the prism, or null if it cannot get out. */
export function deviationFor(incidence: number, wavelengthNm: number): number | null {
  return calculatePrismDeviation(incidence, APEX_DEGREES, calculateCrownGlassIndex(wavelengthNm));
}

/** The wavelength that lands at `deviation` for this incidence, or null if no visible light does. */
export function wavelengthAt(incidence: number, deviation: number): number | null {
  const violet = deviationFor(incidence, 400);
  const red = deviationFor(incidence, 700);
  if (violet === null || red === null || deviation > violet || deviation < red) return null;
  // Shorter wavelengths bend more, so the deviation falls steadily from violet to red.
  let low = 400;
  let high = 700;
  for (let i = 0; i < 50; i += 1) {
    const middle = (low + high) / 2;
    if ((deviationFor(incidence, middle) as number) > deviation) low = middle;
    else high = middle;
  }
  return (low + high) / 2;
}

export function colourOf(wavelengthNm: number): ColourName {
  return (COLOURS.find((colour) => wavelengthNm < colour.to) ?? COLOURS[COLOURS.length - 1]!).name;
}

export interface PainterState {
  readonly incidence: number;
  readonly painted: number;
  readonly drops: number;
  /** The colour that landed on the spot after a wrong paint (null: no light), or undefined after a good one. */
  readonly miss: ColourName | null | undefined;
  /** Where a drag started: the pointer's height and the angle then. */
  readonly anchor: { readonly y: number; readonly incidence: number } | null;
  readonly holdFor: number;
  /** The raindrop's setting on the raindrop levels, with the tries lost and what went wrong. */
  readonly drop: DropState | null;
  readonly solved: boolean;
  readonly lastProblem: string | null;
  readonly time: number;
  readonly fx: readonly Particle[];
  readonly emissions: number;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

export const isDrop = (level: number): boolean => level >= PICTURES.length;
export const dropOf = (level: number): DropLevel => DROPS[Math.min(DROPS.length - 1, Math.max(0, level - PICTURES.length))]!;
export const pictureOf = (level: number): Picture => PICTURES[Math.min(PICTURES.length - 1, Math.max(0, level))]!;
export const spotOf = (state: Pick<PainterState, "painted">, level: number): Spot => {
  const picture = pictureOf(level);
  return picture.spots[Math.min(state.painted, picture.spots.length - 1)]!;
};
export const TRIES = 3;
export const MIN_INCIDENCE = 30;
export const MAX_INCIDENCE = 80;
export const INCIDENCE_STEP = 0.05;

// ---------- the stage ----------
export const PRISM = Object.freeze({ x: 260, y: 300, size: 110 });
export const SCREEN_X = 760;
export const VIEW = Object.freeze({ from: 37, to: 46, top: 120, bottom: 460 });
export const yOf = (deviation: number) => VIEW.top + ((VIEW.to - deviation) / (VIEW.to - VIEW.from)) * (VIEW.bottom - VIEW.top);
const DRAG_DEGREES_PER_PX = 0.05;
const HOLD_DELAY = 0.35;
const REPEAT_SECONDS = 0.05;

const snap = (incidence: number) => +Math.min(MAX_INCIDENCE, Math.max(MIN_INCIDENCE, Math.round(incidence / INCIDENCE_STEP) * INCIDENCE_STEP)).toFixed(2);

export function createPainter(level: number): PainterState {
  return {
    incidence: 60, painted: 0, drops: 0, miss: undefined, anchor: null, holdFor: 0,
    drop: isDrop(level) ? { ...dropOf(level).start, drag: null } : null,
    solved: false, lastProblem: null, time: 0, fx: [], emissions: 0, events: [],
  };
}

function addEvent(events: PainterState["events"], effect: SoundEffect): PainterState["events"] {
  const id = (events[events.length - 1]?.id ?? 0) + 1;
  return [...events, { id, effect }].slice(-8);
}

/** Key steps this frame: one at once, then repeating while the key is held. */
function keySteps(state: PainterState, input: ArcadeInput, dt: number) {
  const down = (id: string) => input.held.has(id) || input.pressed.has(id);
  const sideways = (down("more") ? 1 : 0) - (down("less") ? 1 : 0);
  const upwards = (down("up") ? 1 : 0) - (down("down") ? 1 : 0);
  if (sideways === 0 && upwards === 0) return { x: 0, y: 0, holdFor: 0 };
  const repeats = (held: number) => (held <= HOLD_DELAY ? 0 : Math.floor((held - HOLD_DELAY) / REPEAT_SECONDS));
  const steps = state.holdFor === 0 ? 1 : repeats(state.holdFor + dt) - repeats(state.holdFor);
  return { x: sideways * steps, y: upwards * steps, holdFor: state.holdFor + dt };
}

export function stepPainter(state: PainterState, input: ArcadeInput, dt: number, level: number): PainterState {
  let { incidence, painted, drops, miss, anchor, drop, solved, lastProblem, events, fx, emissions } = state;
  const keys = keySteps(state, input, dt);
  const celebrate = (x: number, y: number, colour: string) => {
    events = addEvent(events, "catch");
    emissions += 1;
    fx = emitParticles(fx, { x, y, count: 20, speed: 220, direction: 0, spread: Math.PI * 2, life: 1.1, size: 8, colours: [colour, "#ffffff", "#ffd23f"], shape: "star" }, createRandom(emissions * 7919 + level));
  };
  if (drop) {
    const task = dropOf(level);
    const next = adjustDrop(task, drop, input, keys.x, keys.y);
    if (next.incidence !== drop.incidence || next.wavelength !== drop.wavelength || next.reflections !== drop.reflections) lastProblem = null;
    drop = next;
    if (input.pressed.has("paint") && !solved) {
      const problem = dropProblem(task, drop);
      if (problem === null) {
        solved = true;
        celebrate(480, 220, "#ff8fb1");
      } else {
        drops += 1;
        lastProblem = problem;
        events = addEvent(events, "lose");
      }
    }
  } else {
    const picture = pictureOf(level);
    if (keys.x !== 0 || keys.y !== 0) incidence = snap(incidence + keys.x * INCIDENCE_STEP + keys.y);
    const pointer = input.pointer;
    if (input.pressed.has(POINTER_DOWN) && pointer) anchor = { y: pointer.y, incidence };
    if (pointer?.down && anchor) incidence = snap(anchor.incidence + (anchor.y - pointer.y) * DRAG_DEGREES_PER_PX);
    if (input.pressed.has(POINTER_UP) || !pointer?.down) anchor = null;
    if (input.pressed.has("paint") && painted < picture.spots.length && drops < picture.paints) {
      const spot = picture.spots[painted]!;
      const wavelength = wavelengthAt(incidence, spot.deviation);
      const colour = wavelength === null ? null : colourOf(wavelength);
      drops += 1;
      if (colour === spot.colour) {
        painted += 1;
        miss = undefined;
        solved = painted === picture.spots.length;
        celebrate(SCREEN_X, yOf(spot.deviation), COLOURS.find((item) => item.name === colour)!.css);
      } else {
        miss = colour;
        events = addEvent(events, "lose");
      }
    }
  }
  return { incidence, painted, drops, miss, anchor, holdFor: keys.holdFor, drop, solved, lastProblem, time: state.time + dt, fx: stepParticles(fx, dt, 120, 0.8), emissions, events };
}

function verdict(state: PainterState, level: number) {
  if (state.drop) {
    const task = dropOf(level);
    if (state.solved) return { status: "won" as const, message: `Rainbow found: the bow is at ${traceBow(task, state.drop).bow.toFixed(1)}°.` };
    if (state.drops >= TRIES) return { status: "lost" as const, message: `Out of tries. ${state.lastProblem ?? ""}` };
    return { status: "playing" as const, message: state.lastProblem ?? task.goal };
  }
  const picture = pictureOf(level);
  if (state.painted >= picture.spots.length) return { status: "won" as const, message: `Masterpiece! Painted with ${state.drops} drops.` };
  if (state.drops >= picture.paints) return { status: "lost" as const, message: "Out of paint! Watch where each colour lands before you paint." };
  const spot = spotOf(state, level);
  if (state.miss !== undefined) return { status: "playing" as const, message: state.miss ? `Oops, that was ${state.miss}. The ${spot.label} needs ${spot.colour}.` : `No light reached the ${spot.label}. Turn the prism.` };
  return { status: "playing" as const, message: `Paint the ${spot.label} ${spot.colour}.` };
}

/** What lands on the spot waiting for paint. */
export function lightOnSpot(state: Pick<PainterState, "incidence" | "painted">, level: number): ColourName | null {
  const wavelength = wavelengthAt(state.incidence, spotOf(state, level).deviation);
  return wavelength === null ? null : colourOf(wavelength);
}

export const rainbowPainter: ArcadeRules<PainterState> = {
  id: "rainbow-painter",
  title: "Rainbow Painter",
  worldId: "optics",
  host: "ember",
  theme: "night",
  music: "sunny",
  howToPlay: "Drag up and down to turn the prism (arrow keys: ← → fine, ↑ ↓ coarse), then Paint! (Space) when the right colour is on the glowing spot. At the raindrop, drag the sun's ray or the colour strip; R changes the number of bounces.",
  levels: [...PICTURES.map((picture, index) => ({ id: `picture-${index + 1}`, title: picture.title, goal: picture.goal })), ...DROPS.map((task) => ({ id: task.id, title: task.title, goal: task.goal }))],
  actions: [
    { id: "less", label: "Turn down a little", keys: ["ArrowLeft"], hold: true },
    { id: "more", label: "Turn up a little", keys: ["ArrowRight"], hold: true },
    { id: "down", label: "Turn down", keys: ["ArrowDown"], hold: true },
    { id: "up", label: "Turn up", keys: ["ArrowUp"], hold: true },
    { id: "reflect", label: "Bounces", keys: ["r", "R"] },
    { id: "paint", label: "Paint!", keys: [" ", "Enter"], touchButton: true },
  ],
  timing: { fixedTimeStepSeconds: 1 / 60 },
  create: createPainter,
  step: stepPainter,
  verdict,
  stars: (state, level) => {
    const wasted = isDrop(level) ? state.drops : state.drops - pictureOf(level).spots.length;
    return wasted <= 0 ? 3 : wasted <= 1 ? 2 : 1;
  },
  hud: (state, level) => (isDrop(level) ? { lives: TRIES - state.drops, maxLives: TRIES } : { lives: pictureOf(level).paints - state.drops, maxLives: pictureOf(level).paints }),
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    if (state.drop) {
      const task = dropOf(level);
      const setting = task.kind === "minimum" ? `The ray hits the drop at ${state.drop.incidence.toFixed(1)} degrees and bends ${traceBow(task, state.drop).deviation.toFixed(1)} degrees.` : `The light is ${state.drop.wavelength} nanometres with ${state.drop.reflections} bounce${state.drop.reflections === 1 ? "" : "s"} inside.`;
      return `${setting} ${TRIES - state.drops} tries left.`;
    }
    const picture = pictureOf(level);
    const spot = spotOf(state, level);
    const light = lightOnSpot(state, level);
    return `Light hits the prism at ${state.incidence.toFixed(2)} degrees. ${state.painted} of ${picture.spots.length} spots painted. The ${spot.label} needs ${spot.colour}; ${light === null ? "no light lands on it" : `${light} light lands on it`}.`;
  },
  science: {
    idea: "Glass and water slow light down and bend it, violet a little more than red, so white light fans out into a rainbow (dispersion). In a raindrop the light bounces inside and piles up at the angle where it bends least: that is the bow you see.",
    formula: "Snell: sin θᵢ = n sin θᵣ.  Raindrop with k bounces: D = 180°k + 2θᵢ − 2(k+1)θᵣ, brightest where cos²θᵢ = (n² − 1)/(k(k + 2)).",
    explain: (state, level) => {
      if (state.drop) {
        const trace = traceBow(dropOf(level), state.drop);
        return [
          { label: "Water's refractive index", value: `${trace.index.toFixed(4)} at ${state.drop.wavelength} nm` },
          { label: "Ray hits at", value: `${trace.incidence.toFixed(1)}° and bends ${trace.deviation.toFixed(1)}°` },
          { label: "Brightest bow", value: `${trace.bow.toFixed(2)}° from the point opposite the sun` },
        ];
      }
      return [
        { label: "Light hits the prism at", value: `${state.incidence.toFixed(2)}°` },
        { label: "Red bends", value: deviationFor(state.incidence, 650) === null ? "it cannot get out" : `${deviationFor(state.incidence, 650)!.toFixed(2)}°` },
        { label: "Violet bends", value: deviationFor(state.incidence, 420) === null ? "it cannot get out" : `${deviationFor(state.incidence, 420)!.toFixed(2)}°` },
        { label: "Spot being painted", value: `${spotOf(state, level).label}: ${spotOf(state, level).deviation}° of bend` },
      ];
    },
    assumptions: "A 60° crown-glass prism with n(λ) = 1.5046 + 4200 nm²/λ² (Cauchy's formula), light in one plane, a screen curved around the prism so spots are set by their angle, and simple colour names for wavelength bands. The raindrop is a perfect sphere treated with straight rays: no diffraction, polarisation or brightness.",
  },
};
