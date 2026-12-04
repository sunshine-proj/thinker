import { createRandom, emitParticles, stepParticles, type Particle } from "../../../game-engine/arcade/art/motion";
import { POINTER_DOWN, POINTER_UP, type ArcadeRules, type ArcadeInput } from "../../../game-engine/arcade/arcadeTypes";
import type { SoundEffect } from "../../../services/audio/arcadeAudio";
import {
  EQUAL_ENERGY_WHITE,
  addLights,
  applyFilters,
  calculateColourDifference,
  calculateConeSignals,
  edgeFilter,
  lampSpectrum,
  notchFilter,
  solveLampMix,
  type ConeSignals,
  type Spectrum,
  type Transmission,
} from "../../../physics/optics";

/**
 * Stage Light Show (ROADMAP task 188). Mix red, green and blue spotlights so the dancer's white dress glows in
 * the costume designer's colour, then use colour filters (gels) on a white spotlight for the encore. Whether the
 * colours match is decided by the eye's three kinds of cone: the dress matches when it gives the same three cone
 * signals as the costume sketch (src/physics/optics/colourVision.ts). Red and green light make yellow although
 * there is no yellow light on the stage, because together they excite the cones just as yellow light does.
 */

/** Notches on each brightness dial: 0 (off) to 4 (full). */
export const DIAL_STEPS = 4;
/** A dress matches the sketch when the cone signals differ by less than this fraction. */
export const MATCH_TOLERANCE = 0.04;
export const SHOW_TRIES = 3;

/** LED stage lamps: peak wavelength and band width, nm. */
const LAMP_SHAPES = [
  { name: "red", peakNm: 625, widthNm: 10 },
  { name: "green", peakNm: 528, widthNm: 15 },
  { name: "blue", peakNm: 455, widthNm: 10 },
] as const;
const RAW_LAMPS = LAMP_SHAPES.map((lamp) => lampSpectrum(lamp.peakNm, lamp.widthNm)) as [Spectrum, Spectrum, Spectrum];
/**
 * Each lamp's full power is set so that all three at full look like equal-energy white (cone signals 1, 1, 1),
 * as a lighting designer would balance them.
 */
const LAMP_POWERS = solveLampMix(RAW_LAMPS, [1, 1, 1]);
export const LAMPS = RAW_LAMPS.map((spectrum, index) => Object.freeze(spectrum.map((power) => power * (LAMP_POWERS[index] as number)))) as [Spectrum, Spectrum, Spectrum];
export const LAMP_NAMES = ["red", "green", "blue"] as const;

export type GelId = "yellow" | "cyan" | "magenta";
export const GEL_IDS: readonly GelId[] = Object.freeze(["yellow", "cyan", "magenta"]);
/** Theatre gels: yellow stops blue light, cyan stops red light, magenta stops green light. */
export const GELS: Readonly<Record<GelId, Transmission>> = Object.freeze({
  yellow: edgeFilter(500, "longer"),
  cyan: edgeFilter(585, "shorter"),
  magenta: notchFilter(495, 590),
});

export type Dials = readonly [number, number, number];
export type GelSet = Readonly<Record<GelId, boolean>>;

interface ShowBase {
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  readonly costume: string;
}
export type ShowLevel =
  | (ShowBase & { readonly kind: "mix"; readonly target: Dials; readonly start: Dials })
  | (ShowBase & { readonly kind: "gels"; readonly target: readonly GelId[]; readonly start: readonly GelId[] });

export const SHOWS: readonly ShowLevel[] = Object.freeze([
  { id: "sunflower", kind: "mix", title: "Sunflower", costume: "sunflower yellow", goal: "Make the dress sunflower yellow. Which two lights make yellow?", target: [4, 4, 0], start: [4, 0, 4] },
  { id: "ocean", kind: "mix", title: "Ocean dance", costume: "ocean cyan", goal: "Make the dress ocean blue-green (cyan).", target: [0, 4, 4], start: [4, 4, 0] },
  { id: "snow", kind: "mix", title: "Snow queen", costume: "snow white", goal: "Make the dress snowy white. White needs all the colours!", target: [4, 4, 4], start: [0, 4, 4] },
  { id: "tiger", kind: "mix", title: "Tiger tango", costume: "tiger orange", goal: "Make tiger orange: lots of red and a little green.", target: [4, 2, 0], start: [4, 0, 0] },
  { id: "lime", kind: "mix", title: "Lime hop", costume: "lime green", goal: "Make zingy lime green: lots of green and a little red.", target: [2, 4, 0], start: [0, 0, 4] },
  { id: "pink", kind: "mix", title: "Flamingo", costume: "flamingo pink", goal: "Make flamingo pink. Use all three lights at different brightnesses.", target: [4, 1, 3], start: [4, 4, 4] },
  { id: "sky", kind: "mix", title: "Sky ballet", costume: "sky blue", goal: "Make soft sky blue. Use all three lights at different brightnesses.", target: [1, 3, 4], start: [0, 4, 0] },
  { id: "encore-green", kind: "gels", title: "Encore: green", costume: "leaf green", goal: "Encore! One white light and three gels. Each gel stops one colour. Make the dress green.", target: ["yellow", "cyan"], start: [] },
  { id: "encore-red", kind: "gels", title: "Encore: red", costume: "rose red", goal: "Make the dress red with the gels. Which colours must you stop?", target: ["yellow", "magenta"], start: ["yellow"] },
  { id: "encore-blue", kind: "gels", title: "Encore: blue", costume: "midnight blue", goal: "Make the dress deep blue with the gels.", target: ["cyan", "magenta"], start: ["cyan"] },
]);

export const showOf = (level: number): ShowLevel => SHOWS[Math.min(SHOWS.length - 1, Math.max(0, level))] as ShowLevel;

const gelSet = (gels: readonly GelId[]): GelSet => ({ yellow: gels.includes("yellow"), cyan: gels.includes("cyan"), magenta: gels.includes("magenta") });

/** Light on the dress from the three lamps at their dial settings. */
export function mixSpectrum(dials: Dials): Spectrum {
  return addLights(LAMPS.map((spectrum, index) => ({ spectrum, brightness: (dials[index] as number) / DIAL_STEPS })));
}

/** Light on the dress from the white spotlight through the gels that are in the beam. */
export function gelSpectrum(gels: GelSet): Spectrum {
  return applyFilters(EQUAL_ENERGY_WHITE, GEL_IDS.filter((id) => gels[id]).map((id) => GELS[id]));
}

export function targetSignals(level: number): ConeSignals {
  const show = showOf(level);
  return calculateConeSignals(show.kind === "mix" ? mixSpectrum(show.target) : gelSpectrum(gelSet(show.target)));
}

export interface LightShowState {
  readonly dials: Dials;
  readonly gels: GelSet;
  /** Which dial or gel the keyboard changes. */
  readonly selected: number;
  /** Dial being dragged, or null. */
  readonly dragging: number | null;
  readonly misses: number;
  readonly matched: boolean;
  readonly lastMiss: string | null;
  readonly time: number;
  readonly fx: readonly Particle[];
  readonly emissions: number;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

export function seenSignals(state: Pick<LightShowState, "dials" | "gels">, level: number): ConeSignals {
  return calculateConeSignals(showOf(level).kind === "mix" ? mixSpectrum(state.dials) : gelSpectrum(state.gels));
}

export const colourDifference = (state: Pick<LightShowState, "dials" | "gels">, level: number): number => calculateColourDifference(seenSignals(state, level), targetSignals(level));

/**
 * The red, green and blue amounts (0–1) a screen needs to show the same cone signals: the screen is itself a
 * set of three lamps, so it shows each stage colour as a metamer. Out-of-range values are clipped.
 */
export function screenMix(signals: ConeSignals): [number, number, number] {
  return solveLampMix(LAMPS, signals).map((value) => Math.min(1, Math.max(0, value))) as [number, number, number];
}

/** The colour strip used for the guess: the colours of each lamp on or off. */
export const SWATCHES: readonly { readonly name: string; readonly dials: Dials }[] = Object.freeze([
  { name: "Red", dials: [4, 0, 0] },
  { name: "Yellow", dials: [4, 4, 0] },
  { name: "Green", dials: [0, 4, 0] },
  { name: "Cyan", dials: [0, 4, 4] },
  { name: "Blue", dials: [0, 0, 4] },
  { name: "Magenta", dials: [4, 0, 4] },
  { name: "White", dials: [4, 4, 4] },
  { name: "Black", dials: [0, 0, 0] },
]);
const SWATCH_X = 40;
const swatchY = (index: number) => 96 + index * 52;
export const swatchSpot = (index: number) => ({ x: SWATCH_X, y: swatchY(index) });

/** The swatch whose cone signals are closest to these. */
export function nearestSwatch(signals: ConeSignals): number {
  let best = 0;
  let bestDistance = Number.POSITIVE_INFINITY;
  SWATCHES.forEach((swatch, index) => {
    const other = calculateConeSignals(mixSpectrum(swatch.dials));
    const distance = Math.hypot(signals[0] - other[0], signals[1] - other[1], signals[2] - other[2]);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = index;
    }
  });
  return best;
}

/** The colour of the light at the start of the level, as a swatch: the guess answer. */
export const startSwatch = (level: number): number => {
  const show = showOf(level);
  return nearestSwatch(calculateConeSignals(show.kind === "mix" ? mixSpectrum(show.start) : gelSpectrum(gelSet(show.start))));
};

export function createShow(level: number): LightShowState {
  const show = showOf(level);
  return {
    dials: show.kind === "mix" ? show.start : [0, 0, 0],
    gels: gelSet(show.kind === "gels" ? show.start : []),
    selected: 0,
    dragging: null,
    misses: 0,
    matched: false,
    lastMiss: null,
    time: 0,
    fx: [],
    emissions: 0,
    events: [],
  };
}

function addEvent(events: LightShowState["events"], effect: SoundEffect): LightShowState["events"] {
  const id = (events[events.length - 1]?.id ?? 0) + 1;
  return [...events, { id, effect }].slice(-8);
}

/** Stage geometry. */
export const CONTROL_XS = [320, 480, 640] as const;
export const CONTROL_Y = 420;
export const DIAL_HALF = 64;
export const LAMP_Y = 58;
export const DRESS = Object.freeze({ x: 480, y: 300 });

/** The dial notch x position. */
export const notchX = (dial: number, step: number) => (CONTROL_XS[dial] as number) - DIAL_HALF + (step * 2 * DIAL_HALF) / DIAL_STEPS;

function controlAt(x: number, y: number): number | null {
  if (Math.abs(y - CONTROL_Y) > 34) return null;
  const index = CONTROL_XS.findIndex((cx) => Math.abs(x - cx) <= DIAL_HALF + 16);
  return index < 0 ? null : index;
}

const stepFromX = (dial: number, x: number) => Math.min(DIAL_STEPS, Math.max(0, Math.round(((x - ((CONTROL_XS[dial] as number) - DIAL_HALF)) / (2 * DIAL_HALF)) * DIAL_STEPS)));

/** Which lamp to change, in words, from the difference between the dress and the sketch. */
export function missHint(state: Pick<LightShowState, "dials" | "gels">, level: number): string {
  const seen = seenSignals(state, level);
  const target = targetSignals(level);
  const change = solveLampMix(LAMPS, [target[0] - seen[0], target[1] - seen[1], target[2] - seen[2]]);
  let index = 0;
  change.forEach((value, i) => {
    if (Math.abs(value) > Math.abs(change[index] as number)) index = i;
  });
  const name = LAMP_NAMES[index] as string;
  const amount = change[index] as number;
  if (showOf(level).kind === "gels") {
    return amount < 0 ? `The dress has too much ${name} light. Which gel stops ${name}?` : `The dress needs more ${name} light. Is a gel stopping it?`;
  }
  return amount < 0 ? `Not quite: too much ${name} light.` : `Not quite: it needs more ${name} light.`;
}

export function stepShow(state: LightShowState, input: ArcadeInput, dt: number, level: number): LightShowState {
  const show = showOf(level);
  let { dials, gels, selected, dragging, misses, matched, lastMiss, events, fx, emissions } = state;
  const controls = 3;
  const before = { dials, gels };
  if (input.pressed.has("left")) selected = (selected + controls - 1) % controls;
  if (input.pressed.has("right")) selected = (selected + 1) % controls;
  const nudge = (input.pressed.has("up") ? 1 : 0) - (input.pressed.has("down") ? 1 : 0);
  if (nudge !== 0) {
    if (show.kind === "mix") {
      dials = dials.map((value, index) => (index === selected ? Math.min(DIAL_STEPS, Math.max(0, value + nudge)) : value)) as unknown as Dials;
    } else {
      const id = GEL_IDS[selected] as GelId;
      gels = { ...gels, [id]: nudge > 0 };
    }
  }
  const pointer = input.pointer;
  if (input.pressed.has(POINTER_DOWN) && pointer) {
    const control = controlAt(pointer.x, pointer.y);
    if (control !== null) {
      selected = control;
      if (show.kind === "mix") {
        dragging = control;
      } else {
        const id = GEL_IDS[control] as GelId;
        gels = { ...gels, [id]: !gels[id] };
      }
    }
  }
  if (dragging !== null && pointer?.down && show.kind === "mix") {
    const step = stepFromX(dragging, pointer.x);
    dials = dials.map((value, index) => (index === dragging ? step : value)) as unknown as Dials;
  }
  if (input.pressed.has(POINTER_UP) || !pointer?.down) dragging = null;
  if (dials.some((value, index) => value !== before.dials[index]) || GEL_IDS.some((id) => gels[id] !== before.gels[id])) {
    events = addEvent(events, "tap");
    lastMiss = null;
  }

  if (input.pressed.has("show") && !matched) {
    if (colourDifference({ dials, gels }, level) < MATCH_TOLERANCE) {
      matched = true;
      events = addEvent(events, "catch");
      emissions += 1;
      fx = emitParticles(fx, { x: DRESS.x, y: DRESS.y - 60, count: 28, speed: 260, direction: -Math.PI / 2, spread: 2.6, life: 1.6, size: 9, colours: ["#ffd23f", "#ff8fb1", "#5ab4ff", "#3ed6a5"], shape: "star" }, createRandom(emissions * 7919 + level));
    } else {
      misses += 1;
      lastMiss = missHint({ dials, gels }, level);
      events = addEvent(events, "lose");
    }
  }
  return { dials, gels, selected, dragging, misses, matched, lastMiss, time: state.time + dt, fx: stepParticles(fx, dt, 160, 0.5), emissions, events };
}

function verdict(state: LightShowState, level: number) {
  const show = showOf(level);
  if (state.matched) {
    return { status: "won" as const, message: `Bravo! The dress is ${show.costume}${state.misses === 0 ? " on the first try" : ""}.` };
  }
  if (state.misses >= SHOW_TRIES) {
    return { status: "lost" as const, message: `The dress never matched the sketch. ${state.lastMiss ?? ""} Look at the cone bars: all three must match.` };
  }
  if (state.lastMiss) return { status: "playing" as const, message: state.lastMiss };
  return {
    status: "playing" as const,
    message: show.kind === "mix" ? "Drag the dials to set each spotlight, then press Show!" : "Tap a gel to slide it into the white beam, then press Show!",
  };
}

const signalText = (signals: ConeSignals) => signals.map((value) => value.toFixed(2)).join(" / ");

export const stageLightShow: ArcadeRules<LightShowState> = {
  id: "stage-light-show",
  title: "Stage Light Show",
  worldId: "optics",
  host: "bubbles",
  theme: "night",
  music: "sunny",
  howToPlay: "Drag a spotlight's dial, or tap a gel, to change the light on the dancer. Keys: ← → choose, ↑ ↓ change. Press Show! (Space) when the dress matches the sketch.",
  levels: SHOWS.map((show) => ({ id: show.id, title: show.title, goal: show.goal })),
  actions: [
    { id: "left", label: "Previous light", keys: ["ArrowLeft"] },
    { id: "right", label: "Next light", keys: ["ArrowRight"] },
    { id: "up", label: "Brighter or gel in", keys: ["ArrowUp", "+"] },
    { id: "down", label: "Dimmer or gel out", keys: ["ArrowDown", "-"] },
    { id: "show", label: "Show!", keys: [" ", "Enter"], touchButton: true },
  ],
  guess: {
    prompt: "The curtain is closed. What colour will the spotlights make on the dancer right now? Tap it on the colour strip.",
    start: swatchSpot(0),
    goodWithin: 24,
    answer: (_state, level) => swatchSpot(startSwatch(level)),
  },
  timing: { fixedTimeStepSeconds: 1 / 60 },
  create: createShow,
  step: stepShow,
  verdict,
  stars: (state, _level, goodGuess) => Math.min(3, (state.misses === 0 ? 2 : 1) + (goodGuess ? 1 : 0)) as 1 | 2 | 3,
  hud: (state) => ({
    lives: SHOW_TRIES - state.misses,
    maxLives: SHOW_TRIES,
  }),
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const show = showOf(level);
    const setting =
      show.kind === "mix"
        ? `Red light ${state.dials[0]} of ${DIAL_STEPS}, green ${state.dials[1]}, blue ${state.dials[2]}.`
        : `White spotlight with ${GEL_IDS.filter((id) => state.gels[id]).join(" and ") || "no"} gel${GEL_IDS.filter((id) => state.gels[id]).length === 1 ? "" : "s"}.`;
    const looks = SWATCHES[nearestSwatch(seenSignals(state, level))]?.name.toLowerCase();
    return `${setting} The dress looks closest to ${looks}. The sketch is ${show.costume}. ${Math.round(100 * Math.max(0, 1 - colourDifference(state, level)))} percent match. ${SHOW_TRIES - state.misses} tries left.`;
  },
  science: {
    idea: "Your eye has three kinds of colour cell, called cones: L cones like long (reddish) light, M cones medium (greenish) and S cones short (bluish). You see a colour from how strongly each kind fires. Red and green light together fire the L and M cones just like yellow light does, so you see yellow, even though there is no yellow light at all. A gel works the other way round: it takes colours out of white light.",
    formula: "Lights add: signal = brightness₁ × response₁ + brightness₂ × response₂ + …  Gels multiply: light out = light in × T₁(λ) × T₂(λ).  Two colours match when L, M and S all match.",
    explain: (state, level) => {
      const show = showOf(level);
      const seen = seenSignals(state, level);
      const target = targetSignals(level);
      return [
        { label: show.kind === "mix" ? "Your spotlights (red, green, blue)" : "Your gels", value: show.kind === "mix" ? state.dials.map((value) => `${value}/${DIAL_STEPS}`).join(", ") : GEL_IDS.filter((id) => state.gels[id]).join(" + ") || "none" },
        { label: "Cone signals L / M / S: dress", value: signalText(seen) },
        { label: "Cone signals L / M / S: sketch", value: signalText(target) },
        { label: "Difference", value: `${(100 * colourDifference(state, level)).toFixed(1)} % (a match is under ${MATCH_TOLERANCE * 100} %)` },
        { label: "Stage lamps", value: LAMP_SHAPES.map((lamp) => `${lamp.name} ${lamp.peakNm} nm`).join(", ") },
      ];
    },
    assumptions: `The cone curves are smooth bumps peaking at the real wavelengths (566, 541 and 442 nm), not the measured curves. The LED lamps are balanced so that all three at full look white, and white for the gels has the same power at every wavelength. Gels are smooth filters: yellow stops light below about 500 nm, cyan above about 585 nm, magenta between them. A dress matches when the three cone signals differ by less than ${MATCH_TOLERANCE * 100} %. Your screen shows every colour with its own red, green and blue dots, so it shows these stage colours the same way the stage lamps make them.`,
  },
};
