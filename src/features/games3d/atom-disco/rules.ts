import { createRandom, emitParticles, stepParticles, type Particle } from "../../../game-engine/arcade/art/motion";
import type { ArcadeInput, ArcadeRules } from "../../../game-engine/arcade/arcadeTypes";
import { WAVELENGTH_ACTIONS, WAVELENGTH_KNOB, colourName } from "../../../game-engine/play3d/photonKnob";
import { createTuning, stepTuning, type Knobs, type Tuning } from "../../../game-engine/play3d/stageTune";
import { HC_EV_NM, calculateBohrEnergy, calculatePhotonEnergyEv, calculateTransitionWavelengthNm } from "../../../physics/quantum";
import type { SoundEffect } from "../../../services/audio/arcadeAudio";

/**
 * Atom Disco (ROADMAP task 305): the electron of a hydrogen atom stands on steps of an energy ladder, and only a photon
 * of exactly the right colour moves it. Drag the light wave across to change its colour (up or down for fine steps).
 */
/** How close a photon's wavelength must be to a line to be absorbed, nm (a game-sized line width). */
export const LINE_WIDTH_NM = 1;
const TOP_LEVEL = 8;
export const IONISE = 0;

interface Party { readonly title: string; readonly goal: string; readonly start: number; readonly targets: readonly number[]; readonly photons: number }
export const PARTIES: readonly Party[] = [
  { title: "Red light", goal: "The electron sits on step 2. Fire the one colour that lifts it to step 3, and the dance floor glows red.", start: 2, targets: [3], photons: 6 },
  { title: "Blue and violet", goal: "From step 2, lift the electron to step 4, then (after it falls back) to step 5.", start: 2, targets: [4, 5], photons: 6 },
  { title: "Ultraviolet ladder", goal: "Starting from the bottom step: lift it to step 2, to step 3, and finally knock it right out of the atom.", start: 1, targets: [2, 3, IONISE], photons: 8 },
  { title: "Deep violet", goal: "From step 2, lift the electron all the way to step 6. The colour is right at the edge of what eyes can see.", start: 2, targets: [6], photons: 4 },
  { title: "Breakout", goal: "From step 2, give the electron enough energy to leave the atom altogether.", start: 2, targets: [IONISE], photons: 4 },
  { title: "First step up", goal: "From the bottom step to step 2. This takes ultraviolet light, which our eyes can't see.", start: 1, targets: [2], photons: 4 },
  { title: "Big leap", goal: "From the bottom step straight up to step 4.", start: 1, targets: [4], photons: 4 },
  { title: "Two ladders", goal: "From the bottom: to step 3, then (after it falls back) all the way to step 5.", start: 1, targets: [3, 5], photons: 6 },
  { title: "Balmer show", goal: "From step 2, light up all four visible colours in turn: steps 3, 4, 5 and 6.", start: 2, targets: [3, 4, 5, 6], photons: 8 },
  { title: "Disco finale", goal: "From the bottom: to step 2, to 4, to 6, and then out of the atom!", start: 1, targets: [2, 4, 6, IONISE], photons: 9 },
];

/** Wavelength (nm) that lifts the electron from `lower` to `upper` in hydrogen. */
export const lineFor = (lower: number, upper: number) => calculateTransitionWavelengthNm(1, upper, lower);
/** Longest wavelength (nm) that frees an electron from level n: photon energy ≥ |Eₙ|. */
export const ionisationEdge = (level: number) => HC_EV_NM / -calculateBohrEnergy(1, level);

/** What a photon does to an electron on `level`: the level it reaches, IONISE, or null if it passes straight through. */
export function absorb(level: number, wavelengthNm: number): number | null {
  if (calculatePhotonEnergyEv(wavelengthNm) >= -calculateBohrEnergy(1, level)) return IONISE;
  for (let upper = level + 1; upper <= TOP_LEVEL; upper += 1) {
    if (Math.abs(lineFor(level, upper) - wavelengthNm) <= LINE_WIDTH_NM) return upper;
  }
  return null;
}

export interface DiscoState {
  readonly tune: Tuning<"wavelength">;
  readonly done: number;
  readonly fired: number;
  readonly last: { readonly wavelength: number; readonly result: number | null; readonly hit: boolean } | null;
  readonly glow: number;
  readonly time: number;
  readonly fx: readonly Particle[];
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

export const KNOBS: Knobs<"wavelength"> = Object.freeze({ wavelength: WAVELENGTH_KNOB });

export function createDisco(): DiscoState {
  return { tune: createTuning({ wavelength: 550 }), done: 0, fired: 0, last: null, glow: 0, time: 0, fx: [], events: [] };
}

const finished = (state: DiscoState, level: number) => state.done >= partyOf(level).targets.length || state.fired >= partyOf(level).photons;
export const partyOf = (level: number): Party => PARTIES[Math.min(PARTIES.length - 1, Math.max(0, level))] as Party;

export function stepDisco(state: DiscoState, input: ArcadeInput, dt: number, level: number): DiscoState {
  const party = partyOf(level);
  const time = state.time + dt;
  let { done, fired, last, events, fx } = state;
  let glow = Math.max(0, state.glow - dt);
  if (finished(state, level)) return { ...state, time, glow, fx: stepParticles(fx, dt, 0, 1.2) };
  const tune = stepTuning(KNOBS, state.tune, input, dt);
  if (input.pressed.has("fire")) {
    const wavelength = tune.values.wavelength;
    const result = absorb(party.start, wavelength);
    const hit = result === party.targets[done];
    done += hit ? 1 : 0;
    fired += 1;
    last = { wavelength, result, hit };
    glow = result === null ? 0 : 1;
    const id = (events[events.length - 1]?.id ?? 0) + 1;
    events = [...events, { id, effect: (done >= party.targets.length ? "win" : hit ? "star" : "pop") as SoundEffect }].slice(-8);
    if (hit) fx = emitParticles(fx, { x: 480, y: 250, count: 26, speed: 190, life: 1.1, size: 7, colours: ["#ffd23f", "#ff8fb1", "#7ab8ff"], shape: "star" }, createRandom(fired * 7919 + level));
  }
  return { tune, done, fired, last, glow, time, fx: stepParticles(fx, dt, 0, 1.2), events };
}

const wantText = (state: DiscoState, level: number) => {
  const party = partyOf(level);
  const target = party.targets[Math.min(state.done, party.targets.length - 1)] as number;
  return target === IONISE ? "knock the electron out of the atom" : `lift the electron from step ${party.start} to step ${target}`;
};

export function discoMessage(state: DiscoState, level: number): string {
  const party = partyOf(level);
  if (state.done >= party.targets.length) return `The whole disco is lit, using ${state.fired} photons!`;
  if (state.fired >= party.photons) return "Out of photons. Work out the energy gap, then the colour.";
  if (!state.last) return party.goal;
  const want = wantText(state, level);
  const { result, wavelength } = state.last;
  if (result === null) return `The ${wavelength.toFixed(1)} nm photon passed straight through: wrong energy. Next: ${want}.`;
  if (state.last.hit) return `Yes! Next: ${want}.`;
  if (result === IONISE) return `Too much energy: that photon knocked the electron right out! Next: ${want}.`;
  return `That lifted it to step ${result}. Next: ${want}.`;
}

export const atomDisco: ArcadeRules<DiscoState> = {
  id: "atom-disco",
  title: "Atom Disco",
  worldId: "modern-physics",
  host: "nova",
  theme: "space",
  music: "night",
  howToPlay: "Drag across to change the light's colour (up or down for fine steps), then press Fire! Keys: ← → fine, ↑ ↓ big steps, Space to fire.",
  levels: PARTIES.map((party, index) => ({ id: `party-${index + 1}`, title: party.title, goal: party.goal })),
  actions: [...WAVELENGTH_ACTIONS, { id: "fire", label: "Fire!", keys: [" ", "Enter"], touchButton: true }],
  timing: { fixedTimeStepSeconds: 1 / 60 },
  create: createDisco,
  step: stepDisco,
  verdict(state, level) {
    const party = partyOf(level);
    const message = discoMessage(state, level);
    if (state.done >= party.targets.length) return { status: "won", message };
    if (state.fired >= party.photons) return { status: "lost", message };
    return { status: "playing", message };
  },
  stars: (state, level) => {
    const extra = state.fired - partyOf(level).targets.length;
    return extra <= 0 ? 3 : extra <= 2 ? 2 : 1;
  },
  hud: (state, level) => ({ goal: { done: state.done, total: partyOf(level).targets.length, label: "Lit" }, lives: partyOf(level).photons - state.fired, maxLives: partyOf(level).photons }),
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const wavelength = state.tune.values.wavelength;
    return `Electron on step ${partyOf(level).start}. Photon set to ${wavelength.toFixed(1)} nanometres, ${calculatePhotonEnergyEv(wavelength).toFixed(2)} electronvolts. ${partyOf(level).photons - state.fired} photons left. ${discoMessage(state, level)}`;
  },
  science: {
    idea: "Light comes in tiny packets called photons: blue ones carry more energy than red ones. The electron in a hydrogen atom can only have certain energies, so it swallows only a photon that matches a gap exactly. With enough energy it escapes the atom altogether.",
    formula: "Photon energy E = hc / λ.  Hydrogen steps Eₙ = −13.6 eV / n².",
    explain: (state, level) => {
      const wavelength = state.tune.values.wavelength;
      const start = partyOf(level).start;
      return [
        { label: "Your light", value: `${wavelength.toFixed(1)} nm (${colourName(wavelength)})` },
        { label: "Photon energy", value: `${calculatePhotonEnergyEv(wavelength).toFixed(2)} eV` },
        { label: `Electron on step ${start}`, value: `${calculateBohrEnergy(1, start).toFixed(2)} eV` },
        { label: "Steps", value: [1, 2, 3, 4, 5, 6].map((n) => `${n}: ${calculateBohrEnergy(1, n).toFixed(2)}`).join(" · ") + " eV" },
      ];
    },
    assumptions: `The Bohr model of hydrogen (no fine structure), one photon at a time, steps up to n = ${TOP_LEVEL}, an absorption window of ±${LINE_WIDTH_NM} nm (real lines are far narrower), and an electron that falls straight back to its starting step after each jump. Invisible light is drawn in stand-in colours.`,
  },
};
