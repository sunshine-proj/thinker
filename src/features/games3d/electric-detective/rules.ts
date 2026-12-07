import { POINTER_DOWN, POINTER_UP, type ArcadeInput, type ArcadeRules } from "../../../game-engine/play3d/arcadeTypes";
import type { SoundEffect } from "../../../services/audio/arcadeAudio";
import { Vector2, assertFiniteNumber } from "../../../physics/core";
import { calculateElectricField, calculateForceOnCharge, type PointCharge } from "../../../physics/electromagnetism";

/**
 * Electric Detective (ROADMAP task 284): a charge is hidden in a 100 cm arena. Tap to place a +1 nC test charge and
 * see the force it feels as an arrow, move the "?" to where you think the charge is, choose what it carries, and answer.
 * The first three cases are those of the round-based game this replaces.
 */
export interface Point {
  readonly xCm: number;
  readonly yCm: number;
}

export interface HiddenCharge extends Point {
  readonly chargeNanocoulombs: number;
}

export interface DetectiveCase {
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  readonly hidden: HiddenCharge;
  /** When true the charge is given and only its position is unknown. */
  readonly knownCharge: boolean;
  /** When true the position is given and only the charge is unknown. */
  readonly knownPosition: boolean;
  readonly maxProbes: number;
  readonly positionToleranceCm: number;
  readonly chargeToleranceNanocoulombs: number;
}

export interface Hypothesis {
  readonly probes: readonly Point[];
  readonly guess: HiddenCharge;
}

export interface DetectiveOutcome {
  readonly success: boolean;
  readonly feedback: string;
  readonly positionErrorCm: number;
  readonly chargeErrorNanocoulombs: number;
}

/** The test charge placed at each probe point. */
export const TEST_CHARGE_NANOCOULOMBS = 1;
export const ARENA_SIZE_CM = 100;
/** Probes closer than this to the hidden charge are refused (the field becomes extreme). */
export const MINIMUM_PROBE_DISTANCE_CM = 5;
export const LARGEST_CHARGE = 9;

export const CASES: readonly DetectiveCase[] = Object.freeze([
  { id: "where-is-it", title: "Where is it?", goal: "A +4 nC charge is hidden in the arena. Take a reading and put the ? where the charge is.", hidden: { xCm: 35, yCm: 70, chargeNanocoulombs: 4 }, knownCharge: true, knownPosition: false, maxProbes: 3, positionToleranceCm: 3, chargeToleranceNanocoulombs: 0.5 },
  { id: "what-is-it", title: "What is it?", goal: "A charge is fixed at the ?. Is it positive or negative, and how large?", hidden: { xCm: 60, yCm: 40, chargeNanocoulombs: -6 }, knownCharge: false, knownPosition: true, maxProbes: 3, positionToleranceCm: 3, chargeToleranceNanocoulombs: 0.5 },
  { id: "mystery-charge", title: "The mystery charge", goal: "Nothing is known about this charge. Find where it is and what it carries.", hidden: { xCm: 25, yCm: 30, chargeNanocoulombs: -3 }, knownCharge: false, knownPosition: false, maxProbes: 4, positionToleranceCm: 4, chargeToleranceNanocoulombs: 0.6 },
  { id: "pushing-hard", title: "Pushing hard", goal: "A strong +8 nC charge is hidden. Find it with only two readings.", hidden: { xCm: 75, yCm: 25, chargeNanocoulombs: 8 }, knownCharge: true, knownPosition: false, maxProbes: 2, positionToleranceCm: 3, chargeToleranceNanocoulombs: 0.5 },
  { id: "weak-one", title: "A faint one", goal: "A charge is fixed at the ?. It is weak: read it carefully.", hidden: { xCm: 20, yCm: 75, chargeNanocoulombs: 2 }, knownCharge: false, knownPosition: true, maxProbes: 2, positionToleranceCm: 3, chargeToleranceNanocoulombs: 0.5 },
  { id: "pull-from-afar", title: "Pull from afar", goal: "A −5 nC charge is hidden. Follow its pull.", hidden: { xCm: 70, yCm: 65, chargeNanocoulombs: -5 }, knownCharge: true, knownPosition: false, maxProbes: 3, positionToleranceCm: 3, chargeToleranceNanocoulombs: 0.5 },
  { id: "top-corner", title: "Up in the corner", goal: "Position, sign and size are all unknown.", hidden: { xCm: 80, yCm: 50, chargeNanocoulombs: 6 }, knownCharge: false, knownPosition: false, maxProbes: 4, positionToleranceCm: 4, chargeToleranceNanocoulombs: 0.6 },
  { id: "north", title: "Northern secret", goal: "Nothing known, and only three readings.", hidden: { xCm: 45, yCm: 85, chargeNanocoulombs: -8 }, knownCharge: false, knownPosition: false, maxProbes: 3, positionToleranceCm: 4, chargeToleranceNanocoulombs: 0.6 },
  { id: "quiet-corner", title: "The quiet corner", goal: "A small charge hides near a corner. Three readings.", hidden: { xCm: 15, yCm: 20, chargeNanocoulombs: 2 }, knownCharge: false, knownPosition: false, maxProbes: 3, positionToleranceCm: 4, chargeToleranceNanocoulombs: 0.6 },
  { id: "two-readings", title: "Two readings only", goal: "Everything unknown, and just two readings. Make both count.", hidden: { xCm: 65, yCm: 35, chargeNanocoulombs: -4 }, knownCharge: false, knownPosition: false, maxProbes: 2, positionToleranceCm: 4, chargeToleranceNanocoulombs: 0.6 },
]);

const CM = 0.01;
const NANO = 1e-9;

export interface ForceReading {
  readonly probe: Point;
  /** Force on the test charge in micronewtons. */
  readonly forceMicronewtons: Vector2;
  readonly magnitudeMicronewtons: number;
  /** Direction of the force, degrees counter-clockwise from +x. */
  readonly directionDegrees: number;
}

function toCharge(point: Point, chargeNanocoulombs: number): PointCharge {
  return {
    chargeCoulombs: chargeNanocoulombs * NANO,
    position: new Vector2(point.xCm * CM, point.yCm * CM),
  };
}

/** The force a +1 nC test charge at `probe` would feel from a charge at `source`. */
export function measureForce(
  source: Point & { chargeNanocoulombs: number },
  probe: Point,
): ForceReading {
  const field = calculateElectricField(
    [toCharge(source, source.chargeNanocoulombs)],
    new Vector2(probe.xCm * CM, probe.yCm * CM),
  );
  const force = calculateForceOnCharge(TEST_CHARGE_NANOCOULOMBS * NANO, field);
  const forceMicronewtons = force.scale(1e6);
  return {
    probe,
    forceMicronewtons,
    magnitudeMicronewtons: forceMicronewtons.magnitude,
    directionDegrees: (forceMicronewtons.angleRadians * 180) / Math.PI,
  };
}

export function readingFor(round: DetectiveCase, probe: Point): ForceReading {
  return measureForce(
    {
      xCm: round.hidden.xCm,
      yCm: round.hidden.yCm,
      chargeNanocoulombs: round.hidden.chargeNanocoulombs,
    },
    probe,
  );
}

function validatePoint(point: Point, name: string): void {
  assertFiniteNumber(point.xCm, `${name} x`);
  assertFiniteNumber(point.yCm, `${name} y`);
  if (
    point.xCm < 0 || point.xCm > ARENA_SIZE_CM ||
    point.yCm < 0 || point.yCm > ARENA_SIZE_CM
  ) {
    throw new RangeError(`The ${name} must be inside the ${ARENA_SIZE_CM} cm arena.`);
  }
}

function describeCharge(nanocoulombs: number): string {
  return `${nanocoulombs > 0 ? "+" : "−"}${Math.abs(nanocoulombs).toFixed(1)} nC`;
}

/** Judges the learner's hypothesis against the hidden charge and the readings they took. */
export function evaluateDetective(round: DetectiveCase, control: Hypothesis): DetectiveOutcome {
  validatePoint(control.guess, "guess");
  assertFiniteNumber(control.guess.chargeNanocoulombs, "guess charge");
  if (control.probes.length === 0) {
    throw new RangeError("Take at least one reading before you submit an answer.");
  }

  const positionErrorCm = round.knownPosition
    ? 0
    : Math.hypot(control.guess.xCm - round.hidden.xCm, control.guess.yCm - round.hidden.yCm);
  const chargeErrorNanocoulombs = round.knownCharge
    ? 0
    : Math.abs(control.guess.chargeNanocoulombs - round.hidden.chargeNanocoulombs);
  const success =
    positionErrorCm <= round.positionToleranceCm &&
    chargeErrorNanocoulombs <= round.chargeToleranceNanocoulombs;

  let feedback: string;
  if (success) {
    feedback = `The hidden charge was ${describeCharge(round.hidden.chargeNanocoulombs)} at (${round.hidden.xCm}, ${round.hidden.yCm}) cm.`;
  } else {
    // Test the hypothesis: would it have produced the force that was measured?
    const probe = control.probes.find((p) => {
      return Math.hypot(p.xCm - control.guess.xCm, p.yCm - control.guess.yCm) > 0.5;
    });
    if (probe === undefined) {
      feedback = "Your guess sits on top of every probe point, so it cannot be tested. Move it.";
    } else {
      const measured = readingFor(round, probe);
      const predicted = measureForce(control.guess, probe);
      const index = control.probes.indexOf(probe) + 1;
      const directionGap = Math.abs(
        ((predicted.directionDegrees - measured.directionDegrees + 540) % 360) - 180,
      );
      feedback = `Your hypothesis does not match reading ${index}: it predicts ${predicted.magnitudeMicronewtons.toFixed(3)} µN at ${predicted.directionDegrees.toFixed(0)}°, but you measured ${measured.magnitudeMicronewtons.toFixed(3)} µN at ${measured.directionDegrees.toFixed(0)}° (${directionGap.toFixed(0)}° apart). Adjust your guess and try again.`;
    }
  }

  return { success, feedback, positionErrorCm, chargeErrorNanocoulombs };
}

// ---------- the stage ----------

export const ARENA = Object.freeze({ left: 285, bottom: 465, scale: 3.9 });
export const toStage = (point: Point) => ({ x: ARENA.left + point.xCm * ARENA.scale, y: ARENA.bottom - point.yCm * ARENA.scale });
const toArena = (x: number, y: number): Point | null => {
  const point = { xCm: Math.round((x - ARENA.left) / ARENA.scale), yCm: Math.round((ARENA.bottom - y) / ARENA.scale) };
  return point.xCm >= 0 && point.xCm <= ARENA_SIZE_CM && point.yCm >= 0 && point.yCm <= ARENA_SIZE_CM ? point : null;
};
/** The keyboard cursor moves this far with each press. */
export const CURSOR_STEP_CM = 5;

export interface DetectiveState extends Hypothesis {
  readonly level: number;
  readonly cursor: Point;
  readonly dragging: boolean;
  readonly answer: DetectiveOutcome | null;
  readonly note: string;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

export const caseOf = (level: number): DetectiveCase => CASES[Math.min(CASES.length - 1, Math.max(0, level))] as DetectiveCase;

export function createCase(level: number): DetectiveState {
  const round = caseOf(level);
  const guess = { xCm: round.knownPosition ? round.hidden.xCm : 50, yCm: round.knownPosition ? round.hidden.yCm : 50, chargeNanocoulombs: round.knownCharge ? round.hidden.chargeNanocoulombs : 0 };
  return { level, cursor: { xCm: 50, yCm: 50 }, probes: [], guess, dragging: false, answer: null, note: "", events: [] };
}

/** Why a reading cannot be taken at a point, or null when it can. */
export function probeRefusal(round: DetectiveCase, probes: readonly Point[], at: Point): string | null {
  if (probes.length >= round.maxProbes) return `You have used all ${round.maxProbes} readings. Now answer.`;
  if (probes.some((p) => p.xCm === at.xCm && p.yCm === at.yCm)) return "You already took a reading there. Try a different point.";
  if (Math.hypot(at.xCm - round.hidden.xCm, at.yCm - round.hidden.yCm) < MINIMUM_PROBE_DISTANCE_CM) return `Too close: within ${MINIMUM_PROBE_DISTANCE_CM} cm the force is too extreme to measure.`;
  return null;
}

export function stepCase(state: DetectiveState, input: ArcadeInput, _dt: number, level: number): DetectiveState {
  if (state.answer) return state;
  const round = caseOf(level);
  let { cursor, probes, guess, dragging, note, events } = state;
  const sound = (effect: SoundEffect) => (events = [...events, { id: (events.at(-1)?.id ?? 0) + 1, effect }].slice(-8));
  const move = (dx: number, dy: number) => (cursor = { xCm: Math.min(ARENA_SIZE_CM, Math.max(0, cursor.xCm + dx * CURSOR_STEP_CM)), yCm: Math.min(ARENA_SIZE_CM, Math.max(0, cursor.yCm + dy * CURSOR_STEP_CM)) });
  if (input.pressed.has("left")) move(-1, 0);
  if (input.pressed.has("right")) move(1, 0);
  if (input.pressed.has("up")) move(0, 1);
  if (input.pressed.has("down")) move(0, -1);
  const probe = () => {
    const refusal = probeRefusal(round, probes, cursor);
    note = refusal ?? "";
    if (!refusal) probes = [...probes, cursor];
    sound(refusal ? "pop" : "tap");
  };
  const placeGuess = (at: Point) => {
    if (!round.knownPosition) guess = { ...guess, ...at };
  };
  const pointer = input.pointer;
  const touched = pointer ? toArena(pointer.x, pointer.y) : null;
  if (input.pressed.has(POINTER_DOWN) && touched) {
    const onMarker = !round.knownPosition && Math.hypot(touched.xCm - guess.xCm, touched.yCm - guess.yCm) <= 6;
    if (onMarker) dragging = true;
    else {
      cursor = touched;
      probe();
    }
  }
  if (dragging && touched) placeGuess(touched);
  if (input.pressed.has(POINTER_UP) || !pointer?.down) dragging = false;
  if (input.pressed.has("probe")) probe();
  if (input.pressed.has("mark")) {
    placeGuess({ xCm: cursor.xCm, yCm: cursor.yCm });
    sound("tap");
  }
  const change = Number(input.pressed.has("more")) - Number(input.pressed.has("less"));
  if (change !== 0 && !round.knownCharge) {
    guess = { ...guess, chargeNanocoulombs: Math.min(LARGEST_CHARGE, Math.max(-LARGEST_CHARGE, guess.chargeNanocoulombs + change)) };
    sound("tap");
  }
  let answer: DetectiveOutcome | null = null;
  if (input.pressed.has("accuse")) {
    if (probes.length === 0) note = "Take at least one reading before you answer.";
    else if (guess.chargeNanocoulombs === 0) note = "Choose what the hidden charge carries first.";
    else {
      answer = evaluateDetective(round, { probes, guess });
      sound(answer.success ? "star" : "lose");
    }
  }
  return { level, cursor, probes, guess, dragging, answer, note, events };
}

export function caseVerdict(state: DetectiveState, level: number) {
  if (state.answer) return { status: state.answer.success ? ("won" as const) : ("lost" as const), message: state.answer.feedback };
  return { status: "playing" as const, message: state.note || (state.probes.length === 0 ? caseOf(level).goal : "Read the arrows, move the ?, then answer.") };
}

/** How many readings a good detective needs: one when something is given, two when nothing is. */
export const fewestProbes = (round: DetectiveCase) => (round.knownCharge || round.knownPosition ? 1 : 2);

const describeReading = (round: DetectiveCase, probe: Point, index: number) => {
  const reading = readingFor(round, probe);
  return `Reading ${index + 1} at (${probe.xCm}, ${probe.yCm}) cm: ${reading.magnitudeMicronewtons.toFixed(3)} µN at ${reading.directionDegrees.toFixed(0)}°`;
};

export const electricDetective: ArcadeRules<DetectiveState> = {
  id: "electric-detective",
  title: "Electric Detective",
  worldId: "electromagnetism",
  host: "pip",
  theme: "night",
  music: "night",
  howToPlay: "Tap the arena to take a reading. Drag the ? to where you think the charge is, choose its charge, and answer. Keys: arrows move the cursor, Space reads, G puts the ? there, N and M change the charge, Enter answers.",
  levels: CASES.map(({ id, title, goal }) => ({ id, title, goal })),
  actions: [
    { id: "left", label: "Left", keys: ["ArrowLeft"] },
    { id: "right", label: "Right", keys: ["ArrowRight"] },
    { id: "up", label: "Up", keys: ["ArrowUp"] },
    { id: "down", label: "Down", keys: ["ArrowDown"] },
    { id: "probe", label: "Take a reading", keys: [" "] },
    { id: "mark", label: "Put ? at cursor", keys: ["g"] },
    { id: "less", label: "Charge −", keys: ["n"], touchButton: true },
    { id: "more", label: "Charge +", keys: ["m"], touchButton: true },
    { id: "accuse", label: "Answer!", keys: ["Enter"], touchButton: true },
  ],
  timing: { fixedTimeStepSeconds: 1 / 30 },
  create: createCase,
  step: stepCase,
  verdict: caseVerdict,
  stars: (state, level) => {
    const extra = state.probes.length - fewestProbes(caseOf(level));
    return extra <= 0 ? 3 : extra === 1 ? 2 : 1;
  },
  hud: (state, level) => {
    const round = caseOf(level);
    return { meter: { label: "Readings left", value: (round.maxProbes - state.probes.length) / round.maxProbes, text: String(round.maxProbes - state.probes.length) } };
  },
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const round = caseOf(level);
    return `Cursor at (${state.cursor.xCm}, ${state.cursor.yCm}) cm. Your answer: ${state.guess.chargeNanocoulombs} nC at (${state.guess.xCm}, ${state.guess.yCm}) cm. ${state.probes.map((probe, i) => describeReading(round, probe, i)).join(". ") || "No readings yet."}`;
  },
  science: {
    idea: "A point charge pushes a positive test charge straight away if it is positive and pulls it straight toward itself if negative. So the force arrow lies along the line to the hidden charge, and its size tells the distance (or, if the distance is known, the charge). Two readings give two lines that cross at the charge.",
    formula: "Coulomb's law: F = k q Q / r², with k = 8.99 × 10⁹ N·m²/C². Angles are measured anticlockwise from the right.",
    explain: (state, level) => {
      const round = caseOf(level);
      return [
        { label: "Test charge", value: `+${TEST_CHARGE_NANOCOULOMBS} nC` },
        ...state.probes.map((probe, i) => ({ label: `Reading ${i + 1}`, value: describeReading(round, probe, i).split(": ")[1]! })),
      ];
    },
    assumptions: "Static point charges in a vacuum in a flat arena, with no other charges, conductors or magnetic effects. The field is not measured within 5 cm of the hidden charge. Arrow lengths grow with the logarithm of the force.",
  },
};
