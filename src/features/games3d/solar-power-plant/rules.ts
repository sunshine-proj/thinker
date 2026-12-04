import { createRandom, emitParticles, stepParticles, type Particle } from "../../../game-engine/arcade/art/motion";
import type { ArcadeAction, ArcadeInput, ArcadeRules } from "../../../game-engine/arcade/arcadeTypes";
import { colourName } from "../../../game-engine/play3d/photonKnob";
import { createTuning, stepTuning, type Knobs, type Tuning } from "../../../game-engine/play3d/stageTune";
import { calculateMaximumKineticEnergyEv, calculatePhotonEnergyEv } from "../../../physics/quantum";
import type { SoundEffect } from "../../../services/audio/arcadeAudio";

/**
 * Solar Power Plant (ROADMAP task 305): charge a robot with the photoelectric effect. Drag across for the lamp's
 * colour and up or down for its brightness, then shine it on the metal panel (src/physics/quantum/photoelectric.ts).
 */
export const SHINES = 6;
/** Fraction of photons that knock out an electron which reaches the battery. */
export const QUANTUM_EFFICIENCY = 0.1;

interface Panel { readonly name: string; readonly workFunctionEv: number }
interface Robot { readonly title: string; readonly goal: string; readonly panel: Panel; readonly batteryVolts: number; readonly needMilliamps: number; readonly fixedWatts: number | null; readonly visibleOnly: boolean }
export const ROBOTS: readonly Robot[] = [
  { title: "Wake up, robot!", goal: "Charge the 0.5 V robot with the sodium panel. Try a very bright red lamp first, then other colours.", panel: { name: "sodium", workFunctionEv: 2.28 }, batteryVolts: 0.5, needMilliamps: 5, fixedWatts: null, visibleOnly: false },
  { title: "Zinc panel", goal: "A zinc panel holds on to its electrons more tightly. Charge the 1 V robot.", panel: { name: "zinc", workFunctionEv: 4.3 }, batteryVolts: 1, needMilliamps: 5, fixedWatts: null, visibleOnly: false },
  { title: "Most current", goal: "Caesium panel, 0.6 V robot, a 1 W lamp with visible colours only. It needs at least 36 mA: more photons per watt means more current.", panel: { name: "caesium", workFunctionEv: 2.1 }, batteryVolts: 0.6, needMilliamps: 36, fixedWatts: 1, visibleOnly: true },
  { title: "Potassium panel", goal: "A potassium panel and a 1 V robot that needs 5 mA.", panel: { name: "potassium", workFunctionEv: 2.3 }, batteryVolts: 1, needMilliamps: 5, fixedWatts: null, visibleOnly: false },
  { title: "Big battery", goal: "The sodium panel again, but this robot has a 2 V battery. The electrons need a big kick!", panel: { name: "sodium", workFunctionEv: 2.28 }, batteryVolts: 2, needMilliamps: 5, fixedWatts: null, visibleOnly: false },
  { title: "Dim lamp", goal: "A caesium panel, a 0.3 V robot and a weak 0.5 W lamp with visible colours only. It needs 20 mA.", panel: { name: "caesium", workFunctionEv: 2.1 }, batteryVolts: 0.3, needMilliamps: 20, fixedWatts: 0.5, visibleOnly: true },
  { title: "Lithium panel", goal: "A lithium panel and a 1.2 V robot needing 10 mA.", panel: { name: "lithium", workFunctionEv: 2.9 }, batteryVolts: 1.2, needMilliamps: 10, fixedWatts: null, visibleOnly: false },
  { title: "Platinum panel", goal: "Platinum holds its electrons very tightly. Charge a 0.5 V robot with 3 mA.", panel: { name: "platinum", workFunctionEv: 5.65 }, batteryVolts: 0.5, needMilliamps: 3, fixedWatts: null, visibleOnly: false },
  { title: "Visible only", goal: "Potassium panel, 0.6 V robot, visible lamps only, and it needs 25 mA.", panel: { name: "potassium", workFunctionEv: 2.3 }, batteryVolts: 0.6, needMilliamps: 25, fixedWatts: null, visibleOnly: true },
  { title: "Grand charge", goal: "Zinc panel, a 1.5 V robot, and 20 mA. The hardest charge of all!", panel: { name: "zinc", workFunctionEv: 4.3 }, batteryVolts: 1.5, needMilliamps: 20, fixedWatts: null, visibleOnly: false },
];

export function panelOutput(level: number, wavelengthNm: number, watts: number) {
  const robot = ROBOTS[level] as Robot;
  const photon = calculatePhotonEnergyEv(wavelengthNm);
  const kinetic = calculateMaximumKineticEnergyEv(wavelengthNm, robot.panel.workFunctionEv);
  // Photons per second = P / (E_photon · e); each electron carries e, so I = η P / E_photon(eV).
  const milliamps = kinetic > 0 ? ((QUANTUM_EFFICIENCY * watts) / photon) * 1000 : 0;
  return { photon, kinetic, milliamps, charges: kinetic >= robot.batteryVolts && milliamps >= robot.needMilliamps };
}

export const robotOf = (level: number): Robot => ROBOTS[Math.min(ROBOTS.length - 1, Math.max(0, level))] as Robot;

/** Actions: ← → colour, ↑ ↓ brightness (fixed on some levels). */
export function lampKnobs(level: number): Knobs<"wavelength" | "watts"> {
  const robot = robotOf(level);
  const fixed = robot.fixedWatts;
  return {
    wavelength: { minimum: robot.visibleOnly ? 400 : 150, maximum: 700, step: 1, drag: { x: 0.9 }, keys: [["shorter", "longer", 1]] },
    watts: fixed === null ? { minimum: 0.1, maximum: 2, step: 0.1, drag: { y: 0.008 }, keys: [["dimmer", "brighter", 0.1]] } : { minimum: fixed, maximum: fixed, step: 0.1, keys: [] },
  };
}

export interface SolarState {
  readonly tune: Tuning<"wavelength" | "watts">;
  readonly shines: number;
  readonly result: ReturnType<typeof panelOutput> | null;
  readonly shoneAt: number;
  readonly time: number;
  readonly fx: readonly Particle[];
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

export function createSolar(level: number): SolarState {
  return { tune: createTuning({ wavelength: 650, watts: robotOf(level).fixedWatts ?? 1 }), shines: 0, result: null, shoneAt: 0, time: 0, fx: [], events: [] };
}

export function stepSolar(state: SolarState, input: ArcadeInput, dt: number, level: number): SolarState {
  const time = state.time + dt;
  let { shines, result, shoneAt, events, fx } = state;
  if (result?.charges || shines >= SHINES) return { ...state, time, fx: stepParticles(fx, dt, 0, 1.2) };
  const tune = stepTuning(lampKnobs(level), state.tune, input, dt);
  if (input.pressed.has("shine")) {
    shines += 1;
    shoneAt = time;
    result = panelOutput(level, tune.values.wavelength, tune.values.watts);
    const id = (events[events.length - 1]?.id ?? 0) + 1;
    events = [...events, { id, effect: (result.charges ? "win" : "pop") as SoundEffect }].slice(-8);
    if (result.charges) fx = emitParticles(fx, { x: 760, y: 280, count: 30, speed: 180, life: 1.3, size: 7, colours: ["#ffd23f", "#51cf66", "#ffffff"], shape: "star" }, createRandom(shines * 7919 + level));
  }
  return { tune, shines, result, shoneAt, time, fx: stepParticles(fx, dt, 0, 1.2), events };
}

export function solarMessage(state: SolarState, level: number): string {
  const robot = robotOf(level);
  const result = state.result;
  if (!result) return robot.goal;
  if (result.charges) return `Beep boop! The robot is charging with ${result.milliamps.toFixed(1)} mA.`;
  const text =
    result.kinetic <= 0
      ? `Nothing! Each ${result.photon.toFixed(2)} eV photon is weaker than ${robot.panel.name}'s ${robot.panel.workFunctionEv} eV grip. A brighter lamp will not help.`
      : result.kinetic < robot.batteryVolts
        ? `Electrons escape with ${result.kinetic.toFixed(2)} eV, not enough to push into the ${robot.batteryVolts} V battery.`
        : `Only ${result.milliamps.toFixed(1)} mA; the robot needs ${robot.needMilliamps} mA.`;
  return state.shines >= SHINES ? `The lamp burnt out. ${text}` : text;
}

export const lampText = (state: SolarState) => `${state.tune.values.wavelength} nm ${colourName(state.tune.values.wavelength)} · ${state.tune.values.watts.toFixed(1)} W`;

export const SOLAR_ACTIONS: readonly ArcadeAction[] = Object.freeze([
  { id: "shorter", label: "Shorter wave", keys: ["ArrowLeft", "a"], hold: true },
  { id: "longer", label: "Longer wave", keys: ["ArrowRight", "d"], hold: true },
  { id: "brighter", label: "Brighter", keys: ["ArrowUp", "w"], hold: true },
  { id: "dimmer", label: "Dimmer", keys: ["ArrowDown", "s"], hold: true },
  { id: "shine", label: "Shine!", keys: [" ", "Enter"], touchButton: true },
]);

export const solarPowerPlant: ArcadeRules<SolarState> = {
  id: "solar-power-plant",
  title: "Solar Power Plant",
  worldId: "modern-physics",
  host: "nova",
  theme: "day",
  music: "sunny",
  howToPlay: "Drag across to change the lamp's colour and up or down for its brightness, then press Shine! Keys: ← → colour, ↑ ↓ brightness, Space to shine.",
  levels: ROBOTS.map((robot, index) => ({ id: `robot-${index + 1}`, title: robot.title, goal: robot.goal })),
  actions: SOLAR_ACTIONS,
  timing: { fixedTimeStepSeconds: 1 / 60 },
  create: createSolar,
  step: stepSolar,
  verdict(state, level) {
    const message = solarMessage(state, level);
    if (state.result?.charges) return { status: "won", message };
    if (state.shines >= SHINES) return { status: "lost", message };
    return { status: "playing", message };
  },
  stars: (state) => (state.shines <= 2 ? 3 : state.shines <= 4 ? 2 : 1),
  hud: (state) => ({ lives: SHINES - state.shines, maxLives: SHINES }),
  sounds: (state) => state.events,
  describe: (state, _input, level) => `${robotOf(level).goal} Lamp: ${lampText(state)}. ${SHINES - state.shines} shines left. ${solarMessage(state, level)}`,
  science: {
    idea: "Light arrives as photons. One photon can knock out one electron, but only if its energy beats the work function, the grip the metal has on its electrons. Below that nothing happens, however bright the lamp! A brighter lamp sends more photons, so more current, but not faster electrons.",
    formula: "Electron energy K = hc/λ − φ.  Current I = efficiency × power / photon energy (in eV).",
    explain: (state, level) => {
      const robot = robotOf(level);
      const output = panelOutput(level, state.tune.values.wavelength, state.tune.values.watts);
      return [
        { label: "Photon energy", value: `${output.photon.toFixed(2)} eV` },
        { label: `${robot.panel.name} work function`, value: `${robot.panel.workFunctionEv} eV` },
        { label: "Fastest electrons", value: `${output.kinetic.toFixed(2)} eV (battery ${robot.batteryVolts} V)` },
        { label: "Current", value: `${output.milliamps.toFixed(1)} mA (needs ${robot.needMilliamps} mA)` },
      ];
    },
    assumptions: "Typical work functions, one colour at a time, 10 % of the photons giving an electron that reaches the battery, and the fastest electrons judged against the battery voltage. Invisible light is drawn in stand-in colours.",
  },
};
