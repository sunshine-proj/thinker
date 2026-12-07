import { POINTER_DOWN, POINTER_UP, type ArcadeInput } from "../../../game-engine/play3d/arcadeTypes";
import {
  calculateEyepieceMagnification,
  calculateMicroscopeMagnification,
  calculateObjectiveMagnification,
  calculateResolutionLimit,
  calculateSpecimenDistance,
  calculateUsefulMagnificationLimit,
} from "../../../physics/optics";

/**
 * The workbench microscope: the three specifications of the Microscope Builder game that Star Spotter Telescope took
 * in (ROADMAP tasks 292 and 294). Lenses are picked from cards and the tube is drawn out by hand.
 */
export const GREEN_LIGHT_METERS = 550e-9;
export const DETAIL_METERS = 0.5e-6;
/** The smallest feature the eye can comfortably see at the near point, m. */
export const EYE_DETAIL_METERS = 0.2e-3;
export const STAND_LIMIT_MM = 200;
export const TUBE = Object.freeze({ minimum: 100, maximum: 250, step: 5 });

export interface Bench {
  readonly kind: "magnify" | "resolve" | "fit";
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  /** Focal lengths on the cards, mm. */
  readonly objectives: readonly number[];
  readonly eyepieces: readonly number[];
  /** Numerical apertures on the cards; one when the aperture is not part of the task. */
  readonly apertures: readonly number[];
  readonly tubeMm: number;
}

export const BENCHES: readonly Bench[] = Object.freeze([
  { kind: "magnify", id: "magnify-cell", title: "Magnify a cell", goal: "Build a microscope that magnifies 400× (within 5 %): pick the objective and the eyepiece, then look.", objectives: [16, 10, 4], eyepieces: [50, 25, 10], apertures: [0.65], tubeMm: 160 },
  { kind: "resolve", id: "resolve-bacterium", title: "Resolve the bacterium", goal: "Two parts of a bacterium are 0.5 µm apart. Tell them apart, make the gap at least 0.2 mm in the view, and do not magnify beyond 1000 × the aperture.", objectives: [8, 4, 2], eyepieces: [25, 10, 5], apertures: [0.25, 0.65, 1.25], tubeMm: 160 },
  { kind: "fit", id: "fit-the-stand", title: "Fit the stand", goal: "With the 20 mm eyepiece, magnify 600× (within 3 %). The stand only holds a tube up to 200 mm: pick the objective and pull the tube to length.", objectives: [6, 4, 3], eyepieces: [20], apertures: [0.65], tubeMm: 150 },
]);

export interface BenchSetting {
  readonly objective: number;
  readonly eyepiece: number;
  readonly aperture: number;
  readonly tubeMm: number;
}

export function viewBench(bench: Bench, setting: BenchSetting) {
  const objectiveMm = bench.objectives[setting.objective]!;
  const eyepieceMm = bench.eyepieces[setting.eyepiece]!;
  const aperture = bench.apertures[setting.aperture]!;
  const [tube, objective, eyepiece] = [setting.tubeMm / 1000, objectiveMm / 1000, eyepieceMm / 1000];
  const magnification = calculateMicroscopeMagnification(tube, objective, eyepiece);
  return {
    objectiveMm,
    eyepieceMm,
    aperture,
    magnification,
    objectiveMagnification: calculateObjectiveMagnification(tube, objective),
    eyepieceMagnification: calculateEyepieceMagnification(eyepiece),
    specimenMm: calculateSpecimenDistance(tube, objective) * 1000,
    resolutionMeters: calculateResolutionLimit(GREEN_LIGHT_METERS, aperture),
    usefulLimit: calculateUsefulMagnificationLimit(aperture),
    /** How wide the 0.5 µm gap looks, in mm at the near point. */
    gapMm: DETAIL_METERS * magnification * 1000,
  };
}

/** What is wrong with the microscope, or null when it meets the specification. */
export function benchProblem(bench: Bench, setting: BenchSetting): string | null {
  const view = viewBench(bench, setting);
  const total = view.magnification;
  if (bench.kind === "resolve") {
    if (view.resolutionMeters > DETAIL_METERS) {
      return `With aperture ${view.aperture} the finest gap you can tell apart is ${(view.resolutionMeters * 1e9).toFixed(0)} nm: the two parts blur into one. Only a wider aperture helps.`;
    }
    const needed = EYE_DETAIL_METERS / DETAIL_METERS;
    if (total < needed) return `The parts are separate but ${total.toFixed(0)}× makes the gap only ${view.gapMm.toFixed(2)} mm, too small to see. Magnify at least ${needed.toFixed(0)}×.`;
    return total <= view.usefulLimit ? null : `${total.toFixed(0)}× is past the useful ${view.usefulLimit.toFixed(0)}×: a bigger blur with nothing new in it.`;
  }
  const target = bench.kind === "magnify" ? 400 : 600;
  const tolerance = bench.kind === "magnify" ? 0.05 : 0.03;
  if (Math.abs(total - target) / target > tolerance) {
    return `${view.objectiveMagnification.toFixed(1)}× × ${view.eyepieceMagnification.toFixed(1)}× = ${total.toFixed(0)}×, not ${target}×. ${total > target ? "Use a longer focal length or a shorter tube." : "Use a shorter focal length or a longer tube."}`;
  }
  if (bench.kind === "fit" && setting.tubeMm > STAND_LIMIT_MM) return `The magnification is right, but a ${setting.tubeMm} mm tube does not fit the ${STAND_LIMIT_MM} mm stand.`;
  return null;
}

// ---------- the stage ----------
export const BENCH_TUBE = Object.freeze({ x: 450, objectiveY: 380, perMm: 1.1 });
export const BENCH_VIEW = Object.freeze({ x: 750, y: 260, r: 140 });
export const eyepieceY = (tubeMm: number) => BENCH_TUBE.objectiveY - tubeMm * BENCH_TUBE.perMm;
export const BENCH_CARD = Object.freeze({ width: 86, height: 50 });
const COLUMNS = { objective: 70, eyepiece: 175, aperture: 280 } as const;
export type CardKind = keyof typeof COLUMNS;

/** The lens cards of a bench, in columns; a column with a single choice is not shown. */
export function benchCards(bench: Bench): readonly { readonly kind: CardKind; readonly index: number; readonly x: number; readonly y: number; readonly text: string }[] {
  const column = (kind: CardKind, values: readonly number[], text: (value: number) => string) =>
    values.length > 1 ? values.map((value, index) => ({ kind, index, x: COLUMNS[kind], y: 190 + index * 66, text: text(value) })) : [];
  return [
    ...column("objective", bench.objectives, (mm) => `obj ${mm} mm`),
    ...column("eyepiece", bench.eyepieces, (mm) => `eye ${mm} mm`),
    ...column("aperture", bench.apertures, (na) => `NA ${na}`),
  ];
}

const HOLD_DELAY = 0.35;
const REPEAT_SECONDS = 0.08;
const clampTube = (mm: number) => Math.min(TUBE.maximum, Math.max(TUBE.minimum, Math.round(mm / TUBE.step) * TUBE.step));

/** The player's changes to the bench: cards, the tube's length and the drag in progress. */
export function adjustBench(bench: Bench, setting: BenchSetting & { readonly dragging: "tube" | "view" | null; readonly holdFor: number }, input: ArcadeInput, dt: number) {
  let { objective, eyepiece, aperture, tubeMm, dragging, holdFor } = setting;
  if (input.pressed.has("objective")) objective = (objective + 1) % bench.objectives.length;
  if (input.pressed.has("eyepiece")) eyepiece = (eyepiece + 1) % bench.eyepieces.length;
  if (input.pressed.has("aperture")) aperture = (aperture + 1) % bench.apertures.length;
  const pointer = input.pointer;
  if (input.pressed.has(POINTER_DOWN) && pointer) {
    const card = benchCards(bench).find((spot) => Math.abs(pointer.x - spot.x) <= BENCH_CARD.width / 2 && Math.abs(pointer.y - spot.y) <= BENCH_CARD.height / 2);
    if (card?.kind === "objective") objective = card.index;
    else if (card?.kind === "eyepiece") eyepiece = card.index;
    else if (card?.kind === "aperture") aperture = card.index;
    else if (bench.kind === "fit" && Math.abs(pointer.x - BENCH_TUBE.x) < 70 && Math.abs(pointer.y - eyepieceY(tubeMm)) < 45) dragging = "tube";
  }
  if (bench.kind === "fit") {
    if (dragging === "tube" && pointer?.down) tubeMm = clampTube((BENCH_TUBE.objectiveY - pointer.y) / BENCH_TUBE.perMm);
    // One step per key press, repeating while the key is held.
    const down = (id: string) => input.held.has(id) || input.pressed.has(id);
    const way = (down("out") ? 1 : 0) - (down("in") ? 1 : 0);
    if (way === 0) holdFor = 0;
    else {
      const repeats = (seconds: number) => (seconds <= HOLD_DELAY ? 0 : Math.floor((seconds - HOLD_DELAY) / REPEAT_SECONDS));
      const steps = holdFor === 0 ? 1 : repeats(holdFor + dt) - repeats(holdFor);
      tubeMm = clampTube(tubeMm + way * steps * TUBE.step);
      holdFor += dt;
    }
  }
  if (input.pressed.has(POINTER_UP) || !pointer?.down) dragging = null;
  return { objective, eyepiece, aperture, tubeMm, dragging, holdFor };
}
