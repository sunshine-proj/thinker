import { createTuning, stepTuning, type Knobs, type Tuning } from "../../../game-engine/play3d/stageTune";
import type { ArcadeInput, ArcadeRules } from "../../../game-engine/play3d/arcadeTypes";
import { addSound } from "../../../game-engine/play3d/tuneCase";
import type { SoundEffect } from "../../../services/audio/arcadeAudio";
import { calculateDragCoefficient, calculateLevelFlightSpeed, calculateLiftCoefficient } from "../../../physics/fluids";

/**
 * Paper Plane Contest (ROADMAP task 309). Drag across to stretch the wings and up or down to tip the nose, then throw.
 * A steady glide travels height × lift ÷ drag (src/physics/fluids/aerodynamics.ts).
 */
const PARASITIC_DRAG = 0.06;
const SPAN_EFFICIENCY = 0.8;
const MAX_LIFT = 0.8;
const PLANE_MASS = 0.005;
const WING_AREA = 0.02;
export const FLIGHT_SECONDS = 3;

export interface Contest { readonly title: string; readonly goal: string; readonly launchHeight: number; readonly zone: readonly [number, number] }
export const CONTESTS: readonly Contest[] = [
  { title: "Playground throw", goal: "Thrown from 1.5 m, glide at least 7 m.", launchHeight: 1.5, zone: [7, 100] },
  { title: "School record", goal: "From 1.5 m again, beat the school record of 12 m.", launchHeight: 1.5, zone: [12, 100] },
  { title: "Land on the mat", goal: "From the 6 m balcony, land on the mat 36–42 m away. Not too far!", launchHeight: 6, zone: [36, 42] },
  { title: "Short hop", goal: "From 1.5 m, land in the hoop 4–6 m away.", launchHeight: 1.5, zone: [4, 6] },
  { title: "Over the fence", goal: "Thrown from only 1 m, glide at least 8 m.", launchHeight: 1, zone: [8, 100] },
  { title: "Exact mat", goal: "From a 3 m wall, land on the mat 15–17 m away.", launchHeight: 3, zone: [15, 17] },
  { title: "Precise throw", goal: "From 2 m, land 10–11 m away. A narrow target!", launchHeight: 2, zone: [10, 11] },
  { title: "Tower throw", goal: "From the 10 m tower, glide at least 60 m.", launchHeight: 10, zone: [60, 100] },
  { title: "Long balcony", goal: "From the 6 m balcony, land 45–50 m away.", launchHeight: 6, zone: [45, 50] },
  { title: "Grand glide", goal: "From the 12 m roof, land on the far field 80–90 m away.", launchHeight: 12, zone: [80, 90] },
];

/** A steady glide: the plane descends along a line whose slope is D/L, so it travels h·(L/D). */
export function glide(level: number, aspectRatio: number, angleDegrees: number) {
  const contest = CONTESTS[level] as Contest;
  const lift = calculateLiftCoefficient((angleDegrees * Math.PI) / 180, aspectRatio, MAX_LIFT);
  if (lift.stalled || lift.value <= 0) {
    // A stalled or flat-winged plane cannot make enough lift and noses down almost steeply.
    return { stalled: lift.stalled, ratio: 0.5, distance: contest.launchHeight * 0.5, speed: null };
  }
  const ratio = lift.value / calculateDragCoefficient(lift.value, PARASITIC_DRAG, aspectRatio, SPAN_EFFICIENCY);
  return { stalled: false, ratio, distance: contest.launchHeight * ratio, speed: calculateLevelFlightSpeed(PLANE_MASS, WING_AREA, lift.value) };
}

export const THROWS = 6;
export const KNOBS: Knobs<"aspect" | "angle"> = {
  aspect: { minimum: 1, maximum: 8, step: 0.1, drag: { x: 0.02 }, keys: [["narrower", "longer", 0.1]] },
  angle: { minimum: 0, maximum: 20, step: 0.1, drag: { y: 0.05 }, keys: [["nose-down", "nose-up", 0.1]] },
};
export const contestOf = (level: number): Contest => CONTESTS[Math.min(CONTESTS.length - 1, Math.max(0, level))] as Contest;
/** The far end of the field shown, m. */
export const fieldLength = (contest: Contest) => (contest.zone[1] === 100 ? contest.zone[0] * 1.4 : contest.zone[1] * 1.15);
export const FIELD = Object.freeze({ x: 90, width: 820, ground: 450 });

export interface PlaneState {
  readonly tune: Tuning<"aspect" | "angle">;
  readonly throws: number;
  readonly flight: ReturnType<typeof glide> | null;
  /** Seconds since the last throw. */
  readonly time: number;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

export const createContest = (): PlaneState => ({ tune: createTuning({ aspect: 2, angle: 5 }), throws: 0, flight: null, time: 0, events: [] });

const landed = (state: PlaneState) => state.flight !== null && state.time >= FLIGHT_SECONDS;
export const inZone = (contest: Contest, distance: number) => distance >= contest.zone[0] && distance <= contest.zone[1];

export function stepContest(state: PlaneState, input: ArcadeInput, dt: number, level: number): PlaneState {
  const contest = contestOf(level);
  if (state.flight && state.time < FLIGHT_SECONDS) {
    const time = state.time + dt;
    return { ...state, time, events: time >= FLIGHT_SECONDS ? addSound(state.events, inZone(contest, state.flight.distance) ? "win" : "bounce") : state.events };
  }
  if (verdict(state, level).status !== "playing") return state;
  const tune = stepTuning(KNOBS, state.tune, input, dt);
  if (!input.pressed.has("throw")) return { ...state, tune };
  return { tune, throws: state.throws + 1, flight: glide(level, tune.values.aspect, tune.values.angle), time: 0, events: addSound(state.events, "whoosh") };
}

function verdict(state: PlaneState, level: number) {
  const contest = contestOf(level);
  if (!state.flight) return { status: "playing" as const, message: "Fold your plane and throw it." };
  if (!landed(state)) return { status: "playing" as const, message: "Whoosh…" };
  const distance = state.flight.distance;
  if (inZone(contest, distance)) return { status: "won" as const, message: `It glided ${distance.toFixed(1)} m!` };
  const why = state.flight.stalled
    ? "The nose was too high: the wings stalled and the plane dropped."
    : distance < contest.zone[0]
      ? `${distance.toFixed(1)} m: not far enough. Try longer wings or a better angle.`
      : `${distance.toFixed(1)} m: you overshot the mat!`;
  return state.throws >= THROWS ? { status: "lost" as const, message: `Out of paper. ${why}` } : { status: "playing" as const, message: why };
}

export const paperPlaneContest: ArcadeRules<PlaneState> = {
  id: "paper-plane-contest",
  title: "Paper Plane Contest",
  worldId: "fluids",
  host: "bubbles",
  theme: "day",
  music: "sunny",
  howToPlay: "Drag across to make the wings long and thin or short and wide, and up or down to tip the nose. Then press Throw. Keys: ← → wing shape, ↑ ↓ nose, Space throws. You have six sheets of paper.",
  levels: CONTESTS.map((contest, index) => ({ id: `contest-${index + 1}`, title: contest.title, goal: contest.goal })),
  actions: [
    { id: "narrower", label: "Wider wings", keys: ["ArrowLeft"], hold: true },
    { id: "longer", label: "Longer wings", keys: ["ArrowRight"], hold: true },
    { id: "nose-down", label: "Nose down", keys: ["ArrowDown"], hold: true },
    { id: "nose-up", label: "Nose up", keys: ["ArrowUp"], hold: true },
    { id: "throw", label: "Throw!", keys: [" ", "Enter"], touchButton: true },
  ],
  timing: { fixedTimeStepSeconds: 1 / 60 },
  create: createContest,
  step: stepContest,
  verdict,
  stars: (state) => (state.throws <= 2 ? 3 : state.throws <= 4 ? 2 : 1),
  hud: (state) => ({ lives: THROWS - state.throws, maxLives: THROWS }),
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const { aspect, angle } = state.tune.values;
    return `${contestOf(level).goal} Wings of aspect ratio ${aspect.toFixed(1)}, nose up ${angle.toFixed(1)} degrees. ${state.flight && landed(state) ? `Last throw ${state.flight.distance.toFixed(1)} metres.` : ""} ${THROWS - state.throws} throws left.`;
  },
  science: {
    idea: "Air pushes up on the wings (lift) and holds the plane back (drag). The better lift is compared with drag, the farther it glides. Too much nose-up and the air stops flowing smoothly over the wing: it stalls.",
    formula: "Distance = launch height × L/D.  C_D = C_D0 + C_L² / (π e AR).",
    explain: (state, level) => {
      const preview = glide(level, state.tune.values.aspect, state.tune.values.angle);
      return [
        { label: "Wing shape (span² ÷ area)", value: state.tune.values.aspect.toFixed(1) },
        { label: "Nose-up angle", value: `${state.tune.values.angle.toFixed(1)}°` },
        { label: "Lift ÷ drag", value: preview.stalled ? "stalled" : preview.ratio.toFixed(2) },
        { label: "Glide speed", value: preview.speed ? `${preview.speed.toFixed(1)} m/s` : "—" },
      ];
    },
    assumptions: "A steady straight glide in still air (the throw adds nothing), a 5 g plane with 200 cm² of wing, thin-wing lift with slope 2πAR/(AR + 2), drag C_D = 0.06 + C_L²/(π·0.8·AR), and a stall at C_L = 0.8 after which the plane drops about 2 m down per metre forward. The flight is shown in 3 seconds and heights are stretched.",
  },
};
