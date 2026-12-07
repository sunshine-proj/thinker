import type { ArcadeInput, ArcadeRules } from "../../../game-engine/play3d/arcadeTypes";
import type { SoundEffect } from "../../../services/audio/arcadeAudio";
import { STANDARD_GRAVITY, celsiusToKelvin } from "../../../physics/core";
import { calculateAirDensity, calculateFloatTemperature } from "../../../physics/fluids";

/**
 * Hot Air Balloon Race (ROADMAP task 289): hold the burner or the vent and let buoyancy carry the balloon over hills,
 * under storm clouds and down onto targets. The courses and the balloon are those of the 2D game this replaces.
 */
export const ENVELOPE_VOLUME = 2800;
export const LOAD_KG = 500;
export const OUTSIDE_KELVIN = celsiusToKelvin(15);
const BURNER_WATTS = 2e6;
const AIR_SPECIFIC_HEAT = 1005;
/** Envelope cooling time constant, and the much faster one with the top vent open. */
const COOLING_SECONDS = 300;
const VENT_SECONDS = 40;
const DRAG_COEFFICIENT = 0.5;
const RADIUS = Math.cbrt((3 * ENVELOPE_VOLUME) / (4 * Math.PI));
const FRONTAL_AREA = Math.PI * RADIUS ** 2;
export const MAX_ENVELOPE_KELVIN = celsiusToKelvin(120);
const HARD_LANDING = 3;
/** Balloons must stay below this height here: aeroplanes fly above it. */
export const CEILING = 300;
const TIME_LIMIT = 900;

/** Wind blows faster higher up: 2 m/s at the ground, 1 m/s more every 40 m. */
export const windAt = (altitude: number) => 2 + Math.max(0, altitude) / 40;

export interface Box { readonly x0: number; readonly x1: number; readonly bottom: number; readonly top: number; readonly kind: "hill" | "cloud" }
export interface Course { readonly title: string; readonly goal: string; readonly length: number; readonly obstacles: readonly Box[]; readonly landing?: readonly [number, number] }
export const COURSES: readonly Course[] = [
  { title: "Over the hill", goal: "Climb over the hill and float past the finish flag.", length: 1000, obstacles: [{ x0: 400, x1: 600, bottom: 0, top: 120, kind: "hill" }] },
  {
    title: "Hills and clouds",
    goal: "Over the first hill, under the low storm cloud, then up over the second hill.",
    length: 1600,
    obstacles: [
      { x0: 300, x1: 450, bottom: 0, top: 140, kind: "hill" },
      { x0: 800, x1: 1000, bottom: 110, top: 600, kind: "cloud" },
      { x0: 1200, x1: 1350, bottom: 0, top: 140, kind: "hill" },
    ],
  },
  { title: "Land on the target", goal: "Cross the hill, then land gently on the big target.", length: 1400, obstacles: [{ x0: 300, x1: 500, bottom: 0, top: 130, kind: "hill" }], landing: [900, 1100] },
  { title: "Under the cloud", goal: "Stay low under the long storm cloud, then float past the flag.", length: 1100, obstacles: [{ x0: 400, x1: 750, bottom: 100, top: 600, kind: "cloud" }] },
  { title: "Two hills", goal: "A small hill, then a taller one.", length: 1400, obstacles: [{ x0: 300, x1: 450, bottom: 0, top: 100, kind: "hill" }, { x0: 800, x1: 950, bottom: 0, top: 170, kind: "hill" }] },
  { title: "Tall peak", goal: "A tall peak, nearly up to where the aeroplanes fly. Climb high, but not too high!", length: 1300, obstacles: [{ x0: 500, x1: 700, bottom: 0, top: 230, kind: "hill" }] },
  { title: "Quick landing", goal: "Take off and land gently on the target, close by.", length: 900, obstacles: [], landing: [450, 650] },
  { title: "Cloud gap", goal: "Over a hill, then through the gap under a cloud, then land on the target.", length: 1600, obstacles: [{ x0: 250, x1: 400, bottom: 0, top: 110, kind: "hill" }, { x0: 700, x1: 900, bottom: 140, top: 600, kind: "cloud" }], landing: [1200, 1400] },
  { title: "Mountain range", goal: "Three hills in a row. The wind is faster up high.", length: 2000, obstacles: [{ x0: 300, x1: 450, bottom: 0, top: 120, kind: "hill" }, { x0: 800, x1: 950, bottom: 0, top: 180, kind: "hill" }, { x0: 1300, x1: 1450, bottom: 0, top: 130, kind: "hill" }] },
  { title: "Grand race", goal: "Hills, clouds and a landing on the festival target.", length: 2200, obstacles: [{ x0: 300, x1: 450, bottom: 0, top: 140, kind: "hill" }, { x0: 750, x1: 950, bottom: 120, top: 600, kind: "cloud" }, { x0: 1250, x1: 1400, bottom: 0, top: 160, kind: "hill" }], landing: [1800, 2000] },
];

export interface BalloonRaceState {
  readonly x: number;
  readonly altitude: number;
  readonly climb: number;
  readonly insideKelvin: number;
  readonly time: number;
  readonly airborne: boolean;
  readonly outcome: "flying" | "crashed" | "too-high" | "overheated" | "hard-landing" | "finished" | "landed" | "wrong-landing";
  readonly burning: boolean;
  readonly venting: boolean;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

export const floatKelvin = calculateFloatTemperature(ENVELOPE_VOLUME, LOAD_KG, OUTSIDE_KELVIN);

/** One step of the balloon: heat balance of the envelope air, then buoyancy, weight and drag. */
export function stepBalloon(state: BalloonRaceState, burning: boolean, venting: boolean, dt: number): BalloonRaceState {
  const outsideDensity = calculateAirDensity(OUTSIDE_KELVIN);
  const insideDensity = calculateAirDensity(state.insideKelvin);
  const airMass = insideDensity * ENVELOPE_VOLUME;
  const heating = burning ? BURNER_WATTS / (airMass * AIR_SPECIFIC_HEAT) : 0;
  const cooling = (state.insideKelvin - OUTSIDE_KELVIN) * (1 / COOLING_SECONDS + (venting ? 1 / VENT_SECONDS : 0));
  const insideKelvin = state.insideKelvin + (heating - cooling) * dt;
  const lift = (outsideDensity - insideDensity) * ENVELOPE_VOLUME * STANDARD_GRAVITY;
  const drag = 0.5 * outsideDensity * DRAG_COEFFICIENT * FRONTAL_AREA * state.climb * Math.abs(state.climb);
  const inertia = LOAD_KG + airMass + 0.5 * outsideDensity * ENVELOPE_VOLUME;
  let climb = state.climb + ((lift - LOAD_KG * STANDARD_GRAVITY - drag) / inertia) * dt;
  let altitude = state.altitude + climb * dt;
  if (altitude <= 0) {
    altitude = 0;
    climb = Math.max(0, climb);
  }
  const x = state.x + (altitude > 0 ? windAt(altitude) : 0) * dt;
  return { ...state, x, altitude, climb, insideKelvin, time: state.time + dt, airborne: state.airborne || altitude > 2 };
}

export function createBalloonRace(): BalloonRaceState {
  return { x: 0, altitude: 0, climb: 0, insideKelvin: floatKelvin - 5, time: 0, airborne: false, outcome: "flying", burning: false, venting: false, events: [] };
}

/** The stretch of the course on screen: 600 m wide, the balloon held a third of the way across. */
export const VIEW = Object.freeze({ metres: 600, ground: 470, perMetreX: 1.6, perMetreY: 1.35 });
export const viewLeft = (x: number) => Math.max(0, x - VIEW.metres * 0.35);
export const toStage = (left: number, x: number, altitude: number) => ({ x: (x - left) * VIEW.perMetreX, y: VIEW.ground - altitude * VIEW.perMetreY });

export function stepRace(state: BalloonRaceState, input: ArcadeInput, dt: number, level: number): BalloonRaceState {
  if (state.outcome !== "flying" || state.time > TIME_LIMIT) return state;
  const course = COURSES[level] as Course;
  // Holding a finger below the balloon fires the burner; holding above it opens the vent.
  const pointer = input.pointer?.down ? input.pointer : null;
  const balloonY = toStage(0, 0, state.altitude).y - 50;
  const burning = input.held.has("burn") || (pointer !== null && pointer.y >= balloonY);
  const venting = input.held.has("vent") || (pointer !== null && pointer.y < balloonY);
  const next = stepBalloon(state, burning, venting, dt);
  let outcome: BalloonRaceState["outcome"] = "flying";
  if (next.insideKelvin > MAX_ENVELOPE_KELVIN) outcome = "overheated";
  else if (next.altitude > CEILING) outcome = "too-high";
  else if (course.obstacles.some((box) => next.x >= box.x0 && next.x <= box.x1 && next.altitude >= box.bottom && next.altitude <= box.top)) outcome = "crashed";
  else if (next.airborne && next.altitude === 0 && state.altitude > 0) {
    if (-state.climb > HARD_LANDING) outcome = "hard-landing";
    else if (course.landing) outcome = next.x >= course.landing[0] && next.x <= course.landing[1] ? "landed" : "wrong-landing";
  } else if (!course.landing && next.x >= course.length) outcome = "finished";
  else if (course.landing && next.x > course.length) outcome = "wrong-landing";
  let events = state.events;
  const sound = (effect: SoundEffect) => (events = [...events, { id: (events.at(-1)?.id ?? 0) + 1, effect }].slice(-8));
  if (burning && !state.burning) sound("whoosh");
  if (outcome !== "flying") sound(outcome === "finished" || outcome === "landed" ? "star" : "lose");
  return { ...next, outcome, burning, venting, events };
}

export function raceVerdict(state: BalloonRaceState, level: number) {
  const course = COURSES[level] as Course;
  switch (state.outcome) {
    case "finished":
      return { status: "won" as const, message: `Past the finish flag in ${(state.time / 60).toFixed(1)} minutes!` };
    case "landed":
      return { status: "won" as const, message: "Touchdown on the target! A perfect balloon landing." };
    case "crashed":
      return { status: "lost" as const, message: "Oops! The balloon bumped into an obstacle. Change height earlier: the balloon reacts slowly." };
    case "too-high":
      return { status: "lost" as const, message: `Too high! Balloons must stay below ${CEILING} m here, where aeroplanes fly.` };
    case "overheated":
      return { status: "lost" as const, message: "The envelope got hotter than 120 °C. Burn in short bursts!" };
    case "hard-landing":
      return { status: "lost" as const, message: "Bump! That landing was too fast. Let the balloon sink slowly." };
    case "wrong-landing":
      return { status: "lost" as const, message: "That is not the landing target." };
    default:
      if (state.time > TIME_LIMIT) return { status: "lost" as const, message: "The race is over: too slow." };
      return { status: "playing" as const, message: !state.airborne ? "Hold Burn to take off." : course.landing ? "Head for the landing target." : "Ride the wind to the finish." };
  }
}

const celsius = (kelvin: number) => (kelvin - 273.15).toFixed(0);

export const hotAirBalloonRace: ArcadeRules<BalloonRaceState> = {
  id: "hot-air-balloon-race",
  title: "Hot Air Balloon Race",
  worldId: "thermodynamics",
  host: "ember",
  theme: "day",
  music: "sunny",
  howToPlay: "Hold Burn (Space or ↑), or press below the balloon, to heat its air. Hold Vent (V or ↓), or press above it, to let hot air out. It reacts slowly, so plan ahead and stay below 300 m.",
  levels: COURSES.map((course, index) => ({ id: `course-${index + 1}`, title: course.title, goal: course.goal })),
  actions: [
    { id: "burn", label: "Burn 🔥", keys: [" ", "ArrowUp", "w"], hold: true, touchButton: true },
    { id: "vent", label: "Vent", keys: ["v", "ArrowDown", "s"], hold: true, touchButton: true },
  ],
  timing: { fixedTimeStepSeconds: 1 / 30, timeScale: 4 },
  create: createBalloonRace,
  step: stepRace,
  verdict: raceVerdict,
  stars: (state, level) => {
    const minutes = state.time / 60;
    const par = (COURSES[level] as Course).length / 250;
    return minutes <= par ? 3 : minutes <= par * 1.4 ? 2 : 1;
  },
  hud: (state, level) => ({
    meter: { label: "Air inside", value: Math.min(1, Math.max(0, (state.insideKelvin - OUTSIDE_KELVIN) / (MAX_ENVELOPE_KELVIN - OUTSIDE_KELVIN))), text: `${celsius(state.insideKelvin)} °C (floats at ${celsius(floatKelvin)} °C)` },
    goal: { done: Math.min(Math.round(state.x), (COURSES[level] as Course).length), total: (COURSES[level] as Course).length, label: "Metres" },
  }),
  sounds: (state) => state.events,
  describe: (state) => `The balloon is ${state.altitude.toFixed(0)} metres up, ${state.x.toFixed(0)} metres along, climbing at ${state.climb.toFixed(1)} metres per second, with the air inside at ${celsius(state.insideKelvin)} degrees Celsius.`,
  science: {
    idea: "Hot air is lighter than cold air: its particles move faster and spread out, so the same space holds less of it. The balloon floats when the cold air it pushes aside weighs more than the hot air inside plus the basket. Heating a whole balloon of air takes time, so it answers slowly.",
    formula: "Air density: ρ = P M / R T.  Lift = (ρ_outside − ρ_inside) V g.",
    explain: (state) => [
      { label: "Air inside", value: `${celsius(state.insideKelvin)} °C (floats at ${celsius(floatKelvin)} °C)` },
      { label: "Height", value: `${state.altitude.toFixed(0)} m` },
      { label: "Climbing", value: `${state.climb.toFixed(1)} m/s` },
      { label: "Wind here", value: `${windAt(state.altitude).toFixed(1)} m/s` },
    ],
    assumptions: "A 2800 m³ envelope carrying 500 kg, outside air at 15 °C and sea-level pressure at every height, the envelope air at one temperature heated by a 2 MW burner and cooling with a 5-minute time constant (40 s extra with the vent open), quadratic drag on a sphere with half its volume of air moving with it, and the balloon drifting at the wind speed. Time runs 4× faster than real life, and heights are drawn about as large as distances.",
  },
};
