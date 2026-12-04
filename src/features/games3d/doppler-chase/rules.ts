import { createRandom, emitParticles, stepParticles, type Particle } from "../../../game-engine/arcade/art/motion";
import { POINTER_DOWN, POINTER_UP, type ArcadeInput, type ArcadeRules, type ArcadeTone } from "../../../game-engine/arcade/arcadeTypes";
import type { SoundEffect } from "../../../services/audio/arcadeAudio";
import { calculateDopplerFrequency, calculateSpeedOfSound } from "../../../physics/waves";
import { holdSteps } from "../../../game-engine/play3d/holdSteps";

/**
 * Doppler Chase (ROADMAP task 296): a siren's pitch rises as it comes towards you and falls as it rushes away. In the
 * pitch puzzles you stretch a speed arrow and let the vehicle drive by; in the chases you work the gas and brake of a
 * police car until the van's jingle sounds at its true note, which happens only when you match its speed
 * (src/physics/waves/doppler.ts: f' = f (v + v_o) / (v − v_s)).
 */
export const SOUND_SPEED = calculateSpeedOfSound(20);
export const TRIES = 3;
/** Seconds a drive-by lasts before its verdict. */
export const DRIVE_SECONDS = 2.2;
export const SPEED_STEP = 0.1;
export const JINGLE_HZ = 600;
export const GAS = 6;
export const BRAKE = 9;
export const TOP_SPEED = 45;
export const HOLD_SECONDS = 3;
/** The chase ends well while the van is this near, m. */
export const CATCH_GAP = Object.freeze({ minimum: 5, maximum: 45, lost: 220 });

/** One pitch to match: which way the moving one goes, and what the other one is doing. */
export interface Heard {
  /** Speed of the source towards the listener, per m/s of the speed you set (+1, −1 or 0), plus its own steady speed. */
  readonly source: { readonly yours: number; readonly steady: number };
  /** The same for the listener. */
  readonly listener: { readonly yours: number; readonly steady: number };
  readonly hz: number;
}

interface Base { readonly id: string; readonly title: string; readonly goal: string }
export interface Match extends Base {
  readonly kind: "match";
  readonly sirenHz: number;
  /** What you set the speed of, for the picture. */
  readonly rider: "ambulance" | "cyclist" | "car" | "train" | "fire engine";
  /** Pitches that your one speed must produce, all within `within` Hz. */
  readonly heard: readonly Heard[];
  readonly within: number;
  readonly fastest: number;
  readonly start: number;
}
export interface Chase extends Base {
  readonly kind: "chase";
  /** The van's speed from each moment on: [seconds, m/s]. */
  readonly van: readonly (readonly [number, number])[];
  readonly startGap: number;
  readonly within: number;
  readonly limit: number;
}
export type Case = Match | Chase;

const ahead = (hz: number): Heard => ({ source: { yours: 1, steady: 0 }, listener: { yours: 0, steady: 0 }, hz });
const away = (hz: number): Heard => ({ source: { yours: -1, steady: 0 }, listener: { yours: 0, steady: 0 }, hz });

export const CASES: readonly Case[] = Object.freeze([
  { kind: "match", id: "approaching-ambulance", title: "The approaching ambulance", goal: "A 700 Hz siren comes towards you and you hear 760 Hz. How fast is it?", sirenHz: 700, rider: "ambulance", heard: [ahead(760)], within: 2, fastest: 60, start: 10 },
  { kind: "chase", id: "ice-cream-chase", title: "Follow that jingle", goal: "Catch up with the ice cream van, then hold your speed until its jingle sounds at its true 600 Hz.", van: [[0, 12]], startGap: 80, within: 3, limit: 50 },
  { kind: "match", id: "riding-to-the-alarm", title: "Riding to the alarm", goal: "A 500 Hz alarm sounds 520 Hz to a cyclist riding straight at it. How fast are they?", sirenHz: 500, rider: "cyclist", heard: [{ source: { yours: 0, steady: 0 }, listener: { yours: 1, steady: 0 }, hz: 520 }], within: 0.5, fastest: 30, start: 5 },
  { kind: "match", id: "going-away", title: "Off to the fire", goal: "A 700 Hz fire engine drives away and sounds 650 Hz. How fast is it going?", sirenHz: 700, rider: "fire engine", heard: [away(650)], within: 2, fastest: 60, start: 8 },
  { kind: "chase", id: "speeding-up", title: "The van speeds up", goal: "The van changes speed. Stay with it and match its jingle.", van: [[0, 10], [9, 18]], startGap: 70, within: 3, limit: 55 },
  { kind: "match", id: "passing-car", title: "The passing car", goal: "A horn sounds 750 Hz coming and 650 Hz going. One speed explains both: find it.", sirenHz: 696.4286, rider: "car", heard: [ahead(750), away(650)], within: 1.5, fastest: 60, start: 10 },
  { kind: "chase", id: "stop-and-go", title: "Stop and go", goal: "Traffic! The van speeds up, slows right down and races off.", van: [[0, 15], [8, 6], [18, 20]], startGap: 60, within: 3, limit: 60 },
  { kind: "match", id: "riding-away", title: "Riding away", goal: "A cyclist rides straight away from a 500 Hz alarm and hears only 470 Hz. How fast?", sirenHz: 500, rider: "cyclist", heard: [{ source: { yours: 0, steady: 0 }, listener: { yours: -1, steady: 0 }, hz: 470 }], within: 0.5, fastest: 30, start: 8 },
  { kind: "match", id: "head-on", title: "Both moving", goal: "You ride at 8 m/s towards a 700 Hz ambulance and hear 780 Hz. How fast is the ambulance?", sirenHz: 700, rider: "ambulance", heard: [{ source: { yours: 1, steady: 0 }, listener: { yours: 0, steady: 8 }, hz: 780 }], within: 2, fastest: 60, start: 10 },
  { kind: "chase", id: "fast-van", title: "The fast van", goal: "This van is quick, and your ears must be sharper: within 2 Hz.", van: [[0, 25], [14, 32]], startGap: 90, within: 2, limit: 60 },
  { kind: "match", id: "express-train", title: "The express train", goal: "A 400 Hz train horn sounds 480 Hz as the express rushes at the platform. How fast?", sirenHz: 400, rider: "train", heard: [ahead(480)], within: 1.5, fastest: 80, start: 20 },
  { kind: "chase", id: "grand-chase", title: "The grand chase", goal: "Four changes of speed. Stay close and match the jingle to the end.", van: [[0, 14], [7, 22], [15, 9], [24, 28]], startGap: 60, within: 2, limit: 70 },
]);

export const caseOf = (level: number): Case => CASES[Math.min(CASES.length - 1, Math.max(0, level))] as Case;

/** The pitch heard in a puzzle when you set `speed`. */
export function heardAt(spec: Match, heard: Heard, speed: number): number {
  return calculateDopplerFrequency(spec.sirenHz, SOUND_SPEED, heard.listener.yours * speed + heard.listener.steady, heard.source.yours * speed + heard.source.steady);
}
export const matches = (spec: Match, speed: number): boolean => spec.heard.every((heard) => Math.abs(heardAt(spec, heard, speed) - heard.hz) <= spec.within);

/** The speed that fits a puzzle best, found by stepping through every setting. */
export function answerSpeed(spec: Match): number {
  let best = 0;
  let error = Number.POSITIVE_INFINITY;
  for (let i = 0; i <= spec.fastest / SPEED_STEP; i += 1) {
    const speed = i * SPEED_STEP;
    const off = Math.max(...spec.heard.map((heard) => Math.abs(heardAt(spec, heard, speed) - heard.hz)));
    if (off < error) {
      best = speed;
      error = off;
    }
  }
  return Math.round(best * 10) / 10;
}

export const vanSpeed = (spec: Chase, time: number): number => spec.van.reduce((speed, [from, value]) => (time >= from ? value : speed), spec.van[0]![1]);
/** The jingle as the police driver hears it: both move the same way, the van in front. */
export const jingleHeard = (policeSpeed: number, van: number): number => calculateDopplerFrequency(JINGLE_HZ, SOUND_SPEED, policeSpeed, -van);

// ---------- the stage ----------
export const ARROW = Object.freeze({ x0: 130, x1: 850, y: 385, grab: 45 });
export const arrowX = (spec: Match, speed: number) => ARROW.x0 + (speed / spec.fastest) * (ARROW.x1 - ARROW.x0);

export interface DopplerState {
  readonly kind: Case["kind"];
  /** Puzzles: the speed you set. Chases: the police car's speed. */
  readonly speed: number;
  readonly dragging: boolean;
  readonly holdFor: number;
  /** When the drive-by in progress began; null while setting up. */
  readonly drivingSince: number | null;
  readonly misses: number;
  readonly solved: boolean;
  /** Chases: distance to the van, m, and how long the jingle has been in tune, s. */
  readonly gap: number;
  readonly tuned: number;
  readonly time: number;
  readonly tones: readonly ArcadeTone[];
  readonly toneCount: number;
  readonly fx: readonly Particle[];
  readonly emissions: number;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

export function createDoppler(level: number): DopplerState {
  const spec = caseOf(level);
  return { kind: spec.kind, speed: spec.kind === "match" ? spec.start : 0, dragging: false, holdFor: 0, drivingSince: null, misses: 0, solved: false, gap: spec.kind === "chase" ? spec.startGap : 0, tuned: 0, time: 0, tones: [], toneCount: 0, fx: [], emissions: 0, events: [] };
}

function addEvent(events: DopplerState["events"], effect: SoundEffect): DopplerState["events"] {
  const id = (events[events.length - 1]?.id ?? 0) + 1;
  return [...events, { id, effect }].slice(-8);
}

export const chaseLost = (state: DopplerState, spec: Chase): "crash" | "away" | "time" | null =>
  state.solved ? null : state.gap <= CATCH_GAP.minimum ? "crash" : state.gap >= CATCH_GAP.lost ? "away" : state.time >= spec.limit ? "time" : null;

function celebrate(state: DopplerState, level: number): DopplerState {
  const emissions = state.emissions + 1;
  return { ...state, solved: true, emissions, events: addEvent(state.events, "catch"), fx: emitParticles(state.fx, { x: 480, y: 220, count: 28, speed: 260, direction: 0, spread: Math.PI * 2, life: 1.3, size: 9, colours: ["#ffd23f", "#ff6b6b", "#74c0fc"], shape: "star" }, createRandom(emissions * 7919 + level)) };
}

const withTone = (state: DopplerState, frequency: number, seconds: number): DopplerState => ({ ...state, toneCount: state.toneCount + 1, tones: [...state.tones, { id: state.toneCount + 1, frequency, seconds, type: "triangle" as const }].slice(-4) });

function stepChase(state: DopplerState, spec: Chase, input: ArcadeInput, dt: number, level: number): DopplerState {
  const time = state.time + dt;
  let next: DopplerState = { ...state, time, fx: stepParticles(state.fx, dt, 120, 0.8) };
  if (state.solved || chaseLost(state, spec)) return next;
  const pointer = input.pointer;
  const down = (id: string) => input.held.has(id) || input.pressed.has(id);
  // Holding the right half of the road is the gas, the left half the brake.
  const press = pointer?.down && pointer.y > 120 && pointer.y < 450 ? (pointer.x >= 480 ? 1 : -1) : 0;
  const pedal = Math.sign((down("faster") ? 1 : 0) - (down("slower") ? 1 : 0) + press);
  const speed = Math.min(TOP_SPEED, Math.max(0, state.speed + (pedal > 0 ? GAS : pedal < 0 ? -BRAKE : 0) * dt));
  const van = vanSpeed(spec, time);
  const gap = state.gap + (van - speed) * dt;
  const heard = jingleHeard(speed, van);
  const close = gap <= CATCH_GAP.maximum && Math.abs(heard - JINGLE_HZ) <= spec.within;
  next = { ...next, speed, gap, tuned: close ? state.tuned + dt : 0 };
  if (Math.floor(time / 0.7) > Math.floor(state.time / 0.7)) next = withTone(next, heard, 0.35);
  if (next.tuned >= HOLD_SECONDS) return celebrate(next, level);
  if (chaseLost(next, spec)) next = { ...next, events: addEvent(next.events, "lose") };
  return next;
}

export function stepDoppler(state: DopplerState, input: ArcadeInput, dt: number, level: number): DopplerState {
  const spec = caseOf(level);
  if (spec.kind === "chase") return stepChase(state, spec, input, dt, level);
  let next: DopplerState = { ...state, time: state.time + dt, fx: stepParticles(state.fx, dt, 120, 0.8) };
  if (state.solved || state.misses >= TRIES) return next;
  if (state.drivingSince !== null) {
    if (next.time - state.drivingSince < DRIVE_SECONDS) return next;
    next = { ...next, drivingSince: null };
    if (matches(spec, state.speed)) return celebrate(next, level);
    const misses = state.misses + 1;
    return { ...next, misses, events: addEvent(next.events, misses >= TRIES ? "lose" : "bounce") };
  }
  let { speed, dragging, holdFor } = state;
  const snap = (value: number) => Math.round(Math.min(spec.fastest, Math.max(0, value)) * 10) / 10;
  const down = (id: string) => input.held.has(id) || input.pressed.has(id);
  const way = (down("faster") ? 1 : 0) - (down("slower") ? 1 : 0);
  if (way === 0) holdFor = 0;
  else {
    speed = snap(speed + way * holdSteps(holdFor, dt, 5) * SPEED_STEP);
    holdFor += dt;
  }
  const pointer = input.pointer;
  if (input.pressed.has(POINTER_DOWN) && pointer && Math.abs(pointer.y - ARROW.y) <= ARROW.grab) dragging = true;
  if (dragging && pointer?.down) speed = snap(((pointer.x - ARROW.x0) / (ARROW.x1 - ARROW.x0)) * spec.fastest);
  if (input.pressed.has(POINTER_UP) || !pointer?.down) dragging = false;
  next = { ...next, speed, dragging, holdFor };
  if (input.pressed.has("go")) {
    next = { ...next, drivingSince: next.time, dragging: false, events: addEvent(next.events, "whoosh") };
    // First the pitch your speed makes, then the one wanted.
    next = withTone(withTone(next, heardAt(spec, spec.heard[0]!, speed), 0.7), spec.heard[0]!.hz, 0.7);
  }
  return next;
}

function matchMessage(spec: Match, speed: number): string {
  const first = spec.heard[0]!;
  const heard = heardAt(spec, first, speed);
  const moving = first.source.yours + first.listener.yours;
  const faster = heardAt(spec, first, speed + 1) > heard;
  const higher = heard < first.hz;
  if (spec.heard.length > 1) {
    const second = heardAt(spec, spec.heard[1]!, speed);
    const spread = heard - second;
    return `At ${speed.toFixed(1)} m/s you would hear ${heard.toFixed(0)} then ${second.toFixed(0)} Hz: the drop is too ${spread > first.hz - spec.heard[1]!.hz ? "big, so slower" : "small, so faster"}.`;
  }
  return `At ${speed.toFixed(1)} m/s you would hear ${heard.toFixed(1)} Hz, too ${heard > first.hz ? "high" : "low"}: go ${moving !== 0 && faster === higher ? "faster" : "slower"}.`;
}

function verdict(state: DopplerState, level: number) {
  const spec = caseOf(level);
  if (spec.kind === "chase") {
    if (state.solved) return { status: "won" as const, message: "Gotcha! Matched speeds: the jingle sounded just as the van plays it." };
    const lost = chaseLost(state, spec);
    if (lost) return { status: "lost" as const, message: lost === "crash" ? "Bump! You ran into the back of the van. Ease off when its jingle sounds high." : lost === "away" ? "The van got away. A low jingle means it is pulling ahead." : "Time's up. High pitch: you're closing in. Low pitch: it's escaping." };
    const heard = jingleHeard(state.speed, vanSpeed(spec, state.time));
    const advice = Math.abs(heard - JINGLE_HZ) <= spec.within ? (state.gap > CATCH_GAP.maximum ? "In tune, but too far behind: go a bit faster." : "In tune! Hold it.") : heard > JINGLE_HZ ? "Higher than 600: you are closing in." : "Lower than 600: it is pulling away.";
    return { status: "playing" as const, message: advice };
  }
  if (state.solved) return { status: "won" as const, message: `Speed confirmed: ${state.speed.toFixed(1)} m/s, ${(state.speed * 3.6).toFixed(0)} km/h.` };
  if (state.misses >= TRIES) return { status: "lost" as const, message: `${matchMessage(spec, state.speed)} It was about ${answerSpeed(spec).toFixed(1)} m/s.` };
  if (state.drivingSince !== null) return { status: "playing" as const, message: "Listen as it goes by…" };
  return { status: "playing" as const, message: state.misses === 0 ? "Stretch the speed arrow, then press Go." : matchMessage(spec, state.speed) };
}

export const dopplerChase: ArcadeRules<DopplerState> = {
  id: "doppler-chase",
  title: "Doppler Chase",
  worldId: "waves",
  host: "ember",
  theme: "day",
  music: "sunny",
  howToPlay: "Pitch puzzles: drag the speed arrow (← →), then Go (Space). Chases: hold the right of the road or → for gas, the left or ← for the brake, until the jingle sounds true and you are close.",
  levels: CASES.map((spec) => ({ id: spec.id, title: spec.title, goal: spec.goal })),
  actions: [
    { id: "slower", label: "Slower", keys: ["ArrowLeft", "ArrowDown"], hold: true, touchButton: true },
    { id: "faster", label: "Faster", keys: ["ArrowRight", "ArrowUp"], hold: true, touchButton: true },
    { id: "go", label: "Go!", keys: [" ", "Enter"], touchButton: true },
  ],
  guess: {
    prompt: "How fast do you think it is? Tap that far along the speed track.",
    start: { x: (ARROW.x0 + ARROW.x1) / 2, y: ARROW.y },
    goodWithin: 40,
    answer: (_state, level) => {
      const spec = caseOf(level) as Match;
      return { x: arrowX(spec, answerSpeed(spec)), y: ARROW.y };
    },
    applies: (level) => caseOf(level).kind === "match",
  },
  timing: { fixedTimeStepSeconds: 1 / 60 },
  create: createDoppler,
  step: stepDoppler,
  verdict,
  stars: (state, level, goodGuess) => {
    const spec = caseOf(level);
    if (spec.kind === "chase") return state.time <= spec.limit / 2 ? 3 : state.time <= spec.limit * 0.75 ? 2 : 1;
    return Math.min(3, (state.misses === 0 ? 2 : 1) + (goodGuess ? 1 : 0)) as 1 | 2 | 3;
  },
  hud: (state, level) => {
    const spec = caseOf(level);
    if (spec.kind === "match") return { lives: TRIES - state.misses, maxLives: TRIES };
    return { meter: { label: "In tune", value: state.tuned / HOLD_SECONDS, text: `${state.tuned.toFixed(1)} s` } };
  },
  sounds: (state) => state.events,
  tones: (state) => state.tones,
  describe: (state, _input, level) => {
    const spec = caseOf(level);
    if (spec.kind === "chase") return `You drive at ${state.speed.toFixed(1)} metres a second, ${state.gap.toFixed(0)} metres behind the van. Its ${JINGLE_HZ} hertz jingle sounds ${jingleHeard(state.speed, vanSpeed(spec, state.time)).toFixed(0)} hertz. ${Math.max(0, spec.limit - state.time).toFixed(0)} seconds left.`;
    return `The ${spec.rider}'s speed is set to ${state.speed.toFixed(1)} metres a second. Wanted: ${spec.heard.map((heard) => `${heard.hz} hertz`).join(" then ")}. ${TRIES - state.misses} tries left.`;
  },
  science: {
    idea: "A source coming towards you sends each wave from a little closer than the last, so the waves arrive bunched up and sound higher; going away they stretch out and sound lower. If you move too, only the difference between you matters for which way the pitch goes.",
    formula: "f′ = f (v + v_o) / (v − v_s), with v the speed of sound, v_o your speed towards the source and v_s its speed towards you.",
    explain: (state, level) => {
      const spec = caseOf(level);
      if (spec.kind === "chase") {
        const van = vanSpeed(spec, state.time);
        return [
          { label: "Your speed", value: `${state.speed.toFixed(1)} m/s` },
          { label: "Jingle you hear", value: `${jingleHeard(state.speed, van).toFixed(1)} Hz (played at ${JINGLE_HZ} Hz)` },
          { label: "Gap to the van", value: `${state.gap.toFixed(0)} m (catch it within ${CATCH_GAP.maximum} m)` },
          { label: "Time left", value: `${Math.max(0, spec.limit - state.time).toFixed(0)} s` },
        ];
      }
      return [
        { label: "Siren", value: `${spec.sirenHz.toFixed(0)} Hz` },
        { label: "Your speed setting", value: `${state.speed.toFixed(1)} m/s (${(state.speed * 3.6).toFixed(0)} km/h)` },
        { label: "Wanted", value: spec.heard.map((heard) => `${heard.hz} Hz`).join(", then ") },
        { label: "Speed of sound", value: `${SOUND_SPEED.toFixed(0)} m/s` },
      ];
    },
    assumptions: "Still air at 20 °C, motion along one straight line, and speeds far below the speed of sound. The road is not drawn to scale in a chase, and the police car's gas and brake give a steady change of speed.",
  },
};
