import { createRandom, emitParticles, stepParticles, type Particle } from "../../../game-engine/arcade/art/motion";
import type { ArcadeInput, ArcadeRules } from "../../../game-engine/arcade/arcadeTypes";
import { WAVELENGTH_ACTIONS, WAVELENGTH_KNOB, colourName } from "../../../game-engine/play3d/photonKnob";
import { createTuning, stepTuning, type Knobs, type Tuning } from "../../../game-engine/play3d/stageTune";
import { calculateBohrEnergy, calculatePhotonEnergyEv, calculateTransitionWavelengthNm, findAbsorption } from "../../../physics/quantum";
import type { SoundEffect } from "../../../services/audio/arcadeAudio";
import { BUILDS, BUILD_TRIES, atomName, createBuild, explainBuild, stepBuild, verdictOnNucleus, type BuildCase, type BuildState } from "./build";

/**
 * Atom Builder (ROADMAP task 304). First, fire single photons at a hydrogen atom: only exactly the right colour is
 * swallowed and lifts the electron (Bohr model, src/physics/quantum/bohr.ts). Then build atoms from protons, neutrons
 * and electrons (`build.ts`).
 */

/** Shown lifetime of an excited state; real lifetimes are nanoseconds. */
export const SHOWN_LIFETIME = 1.5;
export const MAX_PHOTONS = 15;

interface LaserLevel { readonly title: string; readonly goal: string; readonly done: (state: LaserState) => boolean }
export const LASER_LEVELS: readonly LaserLevel[] = [
  { title: "Excite to n = 2", goal: "Fire a photon that lifts the electron from n = 1 to n = 2.", done: (state) => state.highest >= 2 },
  { title: "Reach n = 4", goal: "Get the electron up to level 4, in one jump or several.", done: (state) => state.highest >= 4 },
  { title: "Make the red line", goal: "Make the atom emit the red 656 nm line of hydrogen (the jump from 3 to 2).", done: (state) => state.emitted.some((lambda) => Math.abs(lambda - 656.1) < 1) },
  { title: "Reach n = 3", goal: "Lift the electron from the bottom straight up to level 3.", done: (state) => state.highest >= 3 },
  { title: "Ultraviolet glow", goal: "Make the atom give out ultraviolet light at 121.6 nm (the jump from 2 to 1).", done: (state) => state.emitted.some((lambda) => Math.abs(lambda - 121.6) < 1) },
  { title: "Reach n = 5", goal: "Up to level 5 with a single photon.", done: (state) => state.highest >= 5 },
  { title: "Infrared glow", goal: "Make the atom give out infrared light at 1875 nm (the jump from 4 to 3).", done: (state) => state.emitted.some((lambda) => Math.abs(lambda - 1875.1) < 2) },
  { title: "Reach n = 6", goal: "Up to level 6: the photon needs almost enough energy to free the electron.", done: (state) => state.highest >= 6 },
  { title: "Far infrared", goal: "Make the atom give out light at 4051 nm (the jump from 5 to 4).", done: (state) => state.emitted.some((lambda) => Math.abs(lambda - 4051.2) < 3) },
  { title: "Top of the ladder", goal: "Reach level 7, just short of setting the electron free.", done: (state) => state.highest >= 7 },
];

export interface LaserState {
  readonly tune: Tuning<"wavelength">;
  readonly level: number | "ionised";
  readonly highest: number;
  readonly sinceExcited: number;
  readonly photons: number;
  readonly lastPhoton: { readonly wavelength: number; readonly absorbed: boolean; readonly at: number } | null;
  readonly emitted: readonly number[];
}

export interface AtomState {
  readonly laser: LaserState;
  /** The building level's state, else null. */
  readonly build: BuildState | null;
  readonly time: number;
  readonly fx: readonly Particle[];
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

export const KNOBS: Knobs<"wavelength"> = Object.freeze({ wavelength: WAVELENGTH_KNOB });
/** The building case at this level, or null on the laser levels. */
export const buildOf = (level: number): BuildCase | null => BUILDS[level - LASER_LEVELS.length] ?? null;
const laserLevel = (level: number): LaserLevel => LASER_LEVELS[Math.min(LASER_LEVELS.length - 1, Math.max(0, level))] as LaserLevel;

export function createAtom(level: number): AtomState {
  const laser: LaserState = { tune: createTuning({ wavelength: 400 }), level: 1, highest: 1, sinceExcited: 0, photons: 0, lastPhoton: null, emitted: [] };
  return { laser, build: buildOf(level) ? createBuild() : null, time: 0, fx: [], events: [] };
}

function addEvent(events: AtomState["events"], effect: SoundEffect): AtomState["events"] {
  const id = (events[events.length - 1]?.id ?? 0) + 1;
  return [...events, { id, effect }].slice(-8);
}

const burst = (fx: readonly Particle[], seed: number) => emitParticles(fx, { x: 330, y: 260, count: 28, speed: 180, life: 1.2, size: 7, colours: ["#ffd23f", "#7ab8ff", "#ffffff"], shape: "star" }, createRandom(seed));

const laserDone = (state: AtomState, level: number) => laserLevel(level).done(state.laser);
const laserOver = (state: AtomState, level: number) => laserDone(state, level) || state.laser.level === "ionised" || (state.laser.photons >= MAX_PHOTONS && state.laser.level === 1);

export function stepAtom(state: AtomState, input: ArcadeInput, dt: number, level: number): AtomState {
  const time = state.time + dt;
  let { events } = state;
  let fx = stepParticles(state.fx, dt, 0, 1.2);
  const built = buildOf(level);
  if (built) {
    const step = stepBuild(built, state.build!, input);
    if (step.changed) events = addEvent(events, "tap");
    if (step.checked) {
      const ok = step.build.judged!.ok;
      events = addEvent(events, ok ? "win" : "pop");
      if (ok) fx = burst(fx, step.build.tries * 31 + level);
    }
    return { ...state, build: step.build, time, events, fx };
  }
  if (laserOver(state, level)) return { ...state, time, fx };
  let laser: LaserState = { ...state.laser, tune: stepTuning(KNOBS, state.laser.tune, input, dt) };
  if (input.pressed.has("fire") && laser.photons < MAX_PHOTONS && laser.level !== "ionised") {
    const wavelength = laser.tune.values.wavelength;
    const result = findAbsorption(1, laser.level, calculatePhotonEnergyEv(wavelength));
    laser = {
      ...laser,
      photons: laser.photons + 1,
      lastPhoton: { wavelength, absorbed: result !== null, at: time },
      level: result ?? laser.level,
      highest: typeof result === "number" ? Math.max(laser.highest, result) : laser.highest,
      sinceExcited: result !== null ? 0 : laser.sinceExcited,
    };
    events = addEvent(events, result === null ? "whoosh" : "star");
  }
  // An excited electron falls back one step at a time, giving out a photon.
  if (typeof laser.level === "number" && laser.level > 1) {
    const since = laser.sinceExcited + dt;
    if (since >= SHOWN_LIFETIME) {
      const emitted = calculateTransitionWavelengthNm(1, laser.level, laser.level - 1);
      laser = { ...laser, level: laser.level - 1, sinceExcited: 0, emitted: [...laser.emitted, emitted] };
      events = addEvent(events, "catch");
    } else laser = { ...laser, sinceExcited: since };
  }
  const next = { ...state, laser, time, events, fx };
  if (laserDone(next, level)) return { ...next, events: addEvent(events, "win"), fx: burst(fx, laser.photons * 31 + level) };
  return next;
}

export function atomMessage(state: AtomState, level: number): string {
  const built = buildOf(level);
  if (built) return state.build!.judged?.message ?? built.goal;
  const laser = state.laser;
  if (laserDone(state, level)) return `Done with ${laser.photons} photon${laser.photons === 1 ? "" : "s"}.`;
  if (laser.level === "ionised") return "That photon had enough energy to tear the electron right off the atom.";
  if (laser.photons >= MAX_PHOTONS && laser.level === 1) return "Out of photons. Work out the energy gap first: λ = hc / ΔE.";
  if (!laser.lastPhoton) return laserLevel(level).goal;
  return `The ${laser.lastPhoton.wavelength.toFixed(1)} nm photon ${laser.lastPhoton.absorbed ? "was swallowed" : "passed straight through"}.`;
}

export const atomBuilder: ArcadeRules<AtomState> = {
  id: "atom-builder",
  title: "Atom Builder",
  worldId: "modern-physics",
  host: "nova",
  theme: "space",
  music: "space",
  howToPlay: "Drag across to change the laser's colour (up or down for fine steps), then Fire! Keys: ← → fine, ↑ ↓ big steps, Space to fire. On the building levels tap + and − (or choose with ← → and press ↑ ↓), then Space to check.",
  levels: [
    ...LASER_LEVELS.map((entry, index) => ({ id: `atom-${index + 1}`, title: entry.title, goal: entry.goal })),
    ...BUILDS.map((entry) => ({ id: entry.id, title: entry.title, goal: entry.goal })),
  ],
  actions: [...WAVELENGTH_ACTIONS, { id: "fire", label: "Fire!", keys: [" ", "Enter"], touchButton: true }],
  timing: { fixedTimeStepSeconds: 1 / 60 },
  create: createAtom,
  step: stepAtom,
  verdict(state, level) {
    const message = atomMessage(state, level);
    if (state.build) {
      if (state.build.judged?.ok) return { status: "won", message };
      return { status: state.build.tries >= BUILD_TRIES ? "lost" : "playing", message };
    }
    if (laserDone(state, level)) return { status: "won", message };
    return { status: laserOver(state, level) ? "lost" : "playing", message };
  },
  stars: (state) => {
    const used = state.build ? state.build.tries : state.laser.photons;
    return used <= 1 ? 3 : used <= (state.build ? 2 : 3) ? 2 : 1;
  },
  hud: (state) => (state.build ? { lives: BUILD_TRIES - state.build.tries, maxLives: BUILD_TRIES } : { meter: { label: "Photons", value: 1 - state.laser.photons / MAX_PHOTONS, text: `${MAX_PHOTONS - state.laser.photons}` } }),
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const built = buildOf(level);
    if (built) return `${built.goal} Your atom: ${atomName(state.build!.atom)}; the nucleus ${verdictOnNucleus(state.build!.atom)}. ${BUILD_TRIES - state.build!.tries} checks left. ${atomMessage(state, level)}`;
    const laser = state.laser;
    return `${laserLevel(level).goal} The electron is ${laser.level === "ionised" ? "gone" : `on level ${laser.level}`}. Laser at ${laser.tune.values.wavelength.toFixed(1)} nanometres. ${MAX_PHOTONS - laser.photons} photons left. ${atomMessage(state, level)}`;
  },
  science: {
    idea: "An atom's electron can only have certain energies. It swallows a photon only if the photon's energy is exactly the gap between two levels, and gives light out again as it falls back. The protons in the nucleus name the element, neutrons help hold it together, and the electrons balance the charge.",
    formula: "Eₙ = −13.6 eV / n².  Photon energy hc / λ.  Charge = protons − electrons.  Mass number = protons + neutrons.",
    explain: (state, level) => {
      const built = buildOf(level);
      if (built) return explainBuild(built, state.build!);
      const laser = state.laser;
      const wavelength = laser.tune.values.wavelength;
      return [
        { label: "Your laser", value: `${wavelength.toFixed(1)} nm (${colourName(wavelength)}), ${calculatePhotonEnergyEv(wavelength).toFixed(2)} eV` },
        { label: "Electron level", value: laser.level === "ionised" ? "removed" : `n = ${laser.level} (${calculateBohrEnergy(1, laser.level).toFixed(2)} eV)` },
        { label: "Light given out", value: laser.emitted.length ? laser.emitted.slice(-3).map((nm) => `${nm.toFixed(0)} nm`).join(", ") : "none yet" },
        { label: "Photons fired", value: `${laser.photons} of ${MAX_PHOTONS}` },
      ];
    },
    assumptions: "Hydrogen in the Bohr model; a photon within 0.5 % of a line is absorbed (real lines are far narrower); excited states are shown lasting 1.5 s (really nanoseconds) and fall one level at a time. Atoms are drawn with electrons on neat rings in the school shell model; real electrons are spread-out clouds. Light nuclei only, up to magnesium, judged stable from measured data.",
  },
};
