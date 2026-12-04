import { createRandom, emitParticles, stepParticles, type Particle } from "../../../game-engine/arcade/art/motion";
import { POINTER_DOWN, POINTER_UP, type ArcadeInput, type ArcadeRules } from "../../../game-engine/arcade/arcadeTypes";
import type { SoundEffect } from "../../../services/audio/arcadeAudio";
import { calculatePenumbraWidth, calculateShadowSize } from "../../../physics/optics";

/**
 * Shadow Puppet Theatre (ROADMAP task 293): drag the puppet between the lamp and the screen, and size the lamp, to
 * make a shadow that fits the show. Straight lines and similar triangles (src/physics/optics/shadows.ts).
 */
/** Distance from the lamp to the screen, in metres. */
export const LAMP_TO_SCREEN = 3;

interface Show {
  readonly title: string;
  readonly goal: string;
  readonly puppet: string;
  readonly puppetCm: number;
  readonly shadowCm: readonly [number, number];
  /** Largest allowed blur at the shadow's edge, in cm. */
  readonly maxBlurCm: number | null;
  /** Fixed lamp size in cm, or null when the player chooses it. */
  readonly lampCm: number | null;
}

export const SHOWS: readonly Show[] = [
  { title: "Giant dragon", goal: "Make the 10 cm dragon's shadow 55–65 cm tall on the screen.", puppet: "🐉", puppetCm: 10, shadowCm: [55, 65], maxBlurCm: null, lampCm: 2 },
  { title: "Sharp mouse", goal: "A 15–18 cm mouse shadow with edges blurred by no more than 1.5 cm. Choose the lamp too.", puppet: "🐭", puppetCm: 8, shadowCm: [15, 18], maxBlurCm: 1.5, lampCm: null },
  { title: "The big show", goal: "A 30–33 cm rabbit with a 4 cm lamp, and the blur at most 9 cm.", puppet: "🐰", puppetCm: 10, shadowCm: [30, 33], maxBlurCm: 9, lampCm: 4 },
  { title: "Tiny ghost", goal: "A little 5 cm ghost needs a big 40–45 cm shadow.", puppet: "👻", puppetCm: 5, shadowCm: [40, 45], maxBlurCm: null, lampCm: 1 },
  { title: "Small elephant", goal: "The 20 cm elephant's shadow must be only 25–28 cm, with a blur of at most 2.5 cm. The lamp is 6 cm wide.", puppet: "🐘", puppetCm: 20, shadowCm: [25, 28], maxBlurCm: 2.5, lampCm: 6 },
  { title: "Crisp cat", goal: "A 20–24 cm cat shadow, blurred by at most 1 cm. Choose the lamp too.", puppet: "🐱", puppetCm: 12, shadowCm: [20, 24], maxBlurCm: 1, lampCm: null },
  { title: "Wide bird", goal: "Spread the 15 cm bird's wings to 80–90 cm, with a blur of at most 6 cm. The lamp is 1 cm wide.", puppet: "🐦", puppetCm: 15, shadowCm: [80, 90], maxBlurCm: 6, lampCm: 1 },
  { title: "Spooky but sharp", goal: "A 45–50 cm monster, blurred by at most 3 cm. Pick a small enough lamp.", puppet: "👾", puppetCm: 10, shadowCm: [45, 50], maxBlurCm: 3, lampCm: null },
  { title: "Big lamp", goal: "A huge 10 cm lamp and an 8 cm fish: an 11–12 cm shadow with at most 5 cm of blur.", puppet: "🐟", puppetCm: 8, shadowCm: [11, 12], maxBlurCm: 5, lampCm: 10 },
  { title: "Grand finale", goal: "A 60–63 cm star with no more than 3 cm of blur. Lamp size is up to you.", puppet: "⭐", puppetCm: 9, shadowCm: [60, 63], maxBlurCm: 3, lampCm: null },
];

export function shadowFor(level: number, lampToPuppet: number, lampCm: number) {
  const show = SHOWS[level] as Show;
  const lamp = show.lampCm ?? lampCm;
  return {
    sizeCm: calculateShadowSize(show.puppetCm / 100, lampToPuppet, LAMP_TO_SCREEN) * 100,
    blurCm: calculatePenumbraWidth(lamp / 100, lampToPuppet, LAMP_TO_SCREEN) * 100,
    lampCm: lamp,
  };
}

export interface PuppetState {
  readonly distance: number;
  readonly lamp: number;
  readonly lit: boolean;
  /** How many times the lights have come on. */
  readonly shows: number;
  readonly passed: boolean;
  readonly drag: "puppet" | "lamp" | null;
  readonly holdFor: number;
  readonly time: number;
  readonly fx: readonly Particle[];
  readonly emissions: number;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

/** How many times the lights may come on before the audience goes home. */
export const CURTAINS = 6;
export const showOf = (level: number): Show => SHOWS[Math.min(SHOWS.length - 1, Math.max(0, level))]!;
export const LIMITS = Object.freeze({ distance: { minimum: 0.2, maximum: 2.9, step: 0.01 }, lamp: { minimum: 0.5, maximum: 10, step: 0.1 } });

// ---------- the stage ----------
export const THEATRE = Object.freeze({ lampX: 100, screenX: 860, y: 290, perCm: 4 });
export const SLIDER = Object.freeze({ x: 45, top: 160, bottom: 440 });
export const PX_PER_M = (THEATRE.screenX - THEATRE.lampX) / LAMP_TO_SCREEN;
export const puppetX = (distance: number) => THEATRE.lampX + distance * PX_PER_M;
export const sliderY = (lamp: number) => SLIDER.bottom - ((lamp - LIMITS.lamp.minimum) / (LIMITS.lamp.maximum - LIMITS.lamp.minimum)) * (SLIDER.bottom - SLIDER.top);

const snap = (value: number, limit: { minimum: number; maximum: number; step: number }) => +Math.min(limit.maximum, Math.max(limit.minimum, Math.round(value / limit.step) * limit.step)).toFixed(2);
const HOLD_DELAY = 0.35;
const REPEAT_SECONDS = 0.05;

/** The shadow in this setting meets the show's size and blur. */
export function showPasses(level: number, distance: number, lamp: number): boolean {
  const show = showOf(level);
  const shadow = shadowFor(level, distance, lamp);
  return shadow.sizeCm >= show.shadowCm[0] && shadow.sizeCm <= show.shadowCm[1] && (show.maxBlurCm === null || shadow.blurCm <= show.maxBlurCm);
}

export function createPuppets(level: number): PuppetState {
  return { distance: 1.5, lamp: showOf(level).lampCm ?? 5, lit: false, shows: 0, passed: false, drag: null, holdFor: 0, time: 0, fx: [], emissions: 0, events: [] };
}

function addEvent(events: PuppetState["events"], effect: SoundEffect): PuppetState["events"] {
  const id = (events[events.length - 1]?.id ?? 0) + 1;
  return [...events, { id, effect }].slice(-8);
}

export function stepPuppets(state: PuppetState, input: ArcadeInput, dt: number, level: number): PuppetState {
  const choosesLamp = showOf(level).lampCm === null;
  let { distance, lamp, lit, shows, passed, drag, holdFor, events, fx, emissions } = state;
  const down = (id: string) => input.held.has(id) || input.pressed.has(id);
  const sideways = (down("farther") ? 1 : 0) - (down("closer") ? 1 : 0);
  const upwards = (down("bigger") ? 1 : 0) - (down("smaller") ? 1 : 0);
  if (sideways === 0 && upwards === 0) holdFor = 0;
  else {
    const repeats = (held: number) => (held <= HOLD_DELAY ? 0 : Math.floor((held - HOLD_DELAY) / REPEAT_SECONDS));
    const steps = holdFor === 0 ? 1 : repeats(holdFor + dt) - repeats(holdFor);
    if (sideways !== 0) distance = snap(distance + sideways * steps * LIMITS.distance.step, LIMITS.distance);
    if (upwards !== 0 && choosesLamp) lamp = snap(lamp + upwards * steps * LIMITS.lamp.step, LIMITS.lamp);
    holdFor += dt;
  }
  const pointer = input.pointer;
  if (input.pressed.has(POINTER_DOWN) && pointer) {
    if (choosesLamp && Math.abs(pointer.x - SLIDER.x) < 35 && pointer.y > SLIDER.top - 30 && pointer.y < SLIDER.bottom + 30) drag = "lamp";
    else if (pointer.x > THEATRE.lampX + 10 && pointer.x < THEATRE.screenX && pointer.y > 100 && pointer.y < 460) drag = "puppet";
  }
  if (pointer?.down && drag === "puppet") distance = snap((pointer.x - THEATRE.lampX) / PX_PER_M, LIMITS.distance);
  if (pointer?.down && drag === "lamp") lamp = snap(LIMITS.lamp.minimum + ((SLIDER.bottom - pointer.y) / (SLIDER.bottom - SLIDER.top)) * (LIMITS.lamp.maximum - LIMITS.lamp.minimum), LIMITS.lamp);
  if (input.pressed.has(POINTER_UP) || !pointer?.down) drag = null;
  // Moving anything turns the lights off again.
  if (lit && (distance !== state.distance || lamp !== state.lamp)) {
    lit = false;
    passed = false;
  }
  if (input.pressed.has("lights") && !lit && shows < CURTAINS) {
    lit = true;
    shows += 1;
    passed = showPasses(level, distance, lamp);
    events = addEvent(events, passed ? "catch" : shows >= CURTAINS ? "lose" : "tap");
    if (passed) {
      emissions += 1;
      fx = emitParticles(fx, { x: THEATRE.screenX - 40, y: THEATRE.y, count: 28, speed: 260, direction: 0, spread: Math.PI * 2, life: 1.3, size: 9, colours: ["#ffd23f", "#ff8fb1", "#ffffff"], shape: "star" }, createRandom(emissions * 7919 + level));
    }
  }
  return { distance, lamp, lit, shows, passed, drag, holdFor, time: state.time + dt, fx: stepParticles(fx, dt, 120, 0.8), emissions, events };
}

function verdict(state: PuppetState, level: number) {
  const show = showOf(level);
  if (!state.lit) return { status: "playing" as const, message: state.shows === 0 ? "Place the puppet, picture the shadow, then turn the lights on." : "Lights off. Adjust, then turn them on again." };
  const shadow = shadowFor(level, state.distance, state.lamp);
  if (!state.passed && state.shows >= CURTAINS) return { status: "lost" as const, message: `The audience went home. The last shadow was ${shadow.sizeCm.toFixed(1)} cm with ${shadow.blurCm.toFixed(1)} cm of blur.` };
  if (state.passed) return { status: "won" as const, message: `Bravo! A ${shadow.sizeCm.toFixed(1)} cm shadow with ${shadow.blurCm.toFixed(1)} cm of blur.` };
  if (shadow.sizeCm < show.shadowCm[0]) return { status: "playing" as const, message: `The shadow is only ${shadow.sizeCm.toFixed(1)} cm. Bring the puppet closer to the lamp.` };
  if (shadow.sizeCm > show.shadowCm[1]) return { status: "playing" as const, message: `The shadow is ${shadow.sizeCm.toFixed(1)} cm, too big. Move the puppet away from the lamp.` };
  return { status: "playing" as const, message: `Right size, but the edges are blurred by ${shadow.blurCm.toFixed(1)} cm. ${show.lampCm === null ? "Try a smaller lamp." : "A bigger shadow is also blurrier."}` };
}

export const shadowPuppets: ArcadeRules<PuppetState> = {
  id: "shadow-puppets",
  title: "Shadow Puppet Theatre",
  worldId: "optics",
  host: "ember",
  theme: "night",
  music: "sunny",
  howToPlay: "Drag the puppet towards the lamp or the screen (← →). When you may choose the lamp, drag its size slider (↑ ↓). Then Lights on (Space). The lights can come on six times a show.",
  levels: SHOWS.map((show, index) => ({ id: `show-${index + 1}`, title: show.title, goal: show.goal })),
  actions: [
    { id: "closer", label: "Puppet to the lamp", keys: ["ArrowLeft"], hold: true },
    { id: "farther", label: "Puppet to the screen", keys: ["ArrowRight"], hold: true },
    { id: "smaller", label: "Smaller lamp", keys: ["ArrowDown"], hold: true },
    { id: "bigger", label: "Bigger lamp", keys: ["ArrowUp"], hold: true },
    { id: "lights", label: "Lights on", keys: [" ", "Enter"], touchButton: true },
  ],
  timing: { fixedTimeStepSeconds: 1 / 60 },
  create: createPuppets,
  step: stepPuppets,
  verdict,
  stars: (state) => (state.shows <= 1 ? 3 : state.shows <= 3 ? 2 : 1),
  hud: (state) => ({ lives: CURTAINS - state.shows, maxLives: CURTAINS }),
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const show = showOf(level);
    return `The ${show.puppetCm} centimetre puppet is ${state.distance.toFixed(2)} metres from the lamp, which is ${state.lamp.toFixed(1)} centimetres wide and ${LAMP_TO_SCREEN} metres from the screen. ${state.lit ? `The shadow is ${shadowFor(level, state.distance, state.lamp).sizeCm.toFixed(1)} centimetres tall.` : "The lights are off."}`;
  },
  science: {
    idea: "Light travels in straight lines, so the puppet blocks a cone of light and leaves a shadow. The closer the puppet is to the lamp, the bigger the shadow. A big lamp sends light past the edges from slightly different directions, so the edge is fuzzy (the penumbra).",
    formula: "Shadow size = puppet size × (lamp to screen) ÷ (lamp to puppet).  Blur = lamp size × (puppet to screen) ÷ (lamp to puppet).",
    explain: (state, level) => {
      const show = showOf(level);
      const shadow = shadowFor(level, state.distance, state.lamp);
      return [
        { label: "Puppet", value: `${show.puppetCm} cm tall, ${state.distance.toFixed(2)} m from the lamp` },
        { label: "Target shadow", value: `${show.shadowCm[0]}–${show.shadowCm[1]} cm${show.maxBlurCm === null ? "" : `, blur at most ${show.maxBlurCm} cm`}` },
        { label: "Your shadow", value: `${shadow.sizeCm.toFixed(1)} cm with ${shadow.blurCm.toFixed(1)} cm of blur` },
        { label: "Lamp", value: `${shadow.lampCm.toFixed(1)} cm wide` },
      ];
    },
    assumptions: "A flat puppet facing a flat screen 3 m from the lamp, a round lamp of the stated width shining evenly, light travelling in straight lines (no diffraction), and the blur measured as the width of the penumbra. The picture stretches heights more than lengths.",
  },
};
