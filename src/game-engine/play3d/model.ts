import type { SimulationModel } from "../../simulation/engine";
import { POINTER_DOWN, POINTER_UP, type ArcadeVerdict } from "../arcade/arcadeTypes";
import type { Gesture } from "./gestures";
import { POINTER_TAP, type GameDefinition3D, type Input3D, type MatchSetup, type PlanPoint, type Pointer3D } from "./types";

/** Everything the player controls, as plain data. */
export interface Parameters3D {
  readonly level: number;
  readonly pointer: Pointer3D | null;
  readonly held: readonly string[];
  /** Number of times each one-shot input has happened. */
  readonly presses: Readonly<Record<string, number>>;
  readonly gesture: { readonly id: number; readonly value: Gesture } | null;
  readonly guess: PlanPoint | null;
  /** Set when playing a duel instead of a level. */
  readonly match: MatchSetup | null;
  /** A saved state to start from instead of a new one. */
  readonly restore?: unknown;
}

export interface EngineState3D<State> {
  /** The state before the last step, so the renderer can interpolate. */
  readonly previous: State;
  readonly current: State;
  readonly handled: Readonly<Record<string, number>>;
  readonly handledGesture: number;
  readonly verdict: ArcadeVerdict;
  readonly time: number;
}

export function initialParameters3D(level: number, guess: PlanPoint | null = null, match: MatchSetup | null = null): Parameters3D {
  return { level, pointer: null, held: [], presses: {}, gesture: null, guess, match };
}

export function input3D(parameters: Parameters3D, pressed: ReadonlySet<string> = new Set(), gesture: Gesture | null = null): Input3D {
  return { pointer: parameters.pointer, held: new Set(parameters.held), pressed, gesture, guess: parameters.guess };
}

/** Wraps a 3D game as a SimulationEngine model. The renderer only ever reads its states. */
export function createModel3D<State>(definition: GameDefinition3D<State>): SimulationModel<EngineState3D<State>, Parameters3D> {
  const oneShots = [...definition.actions.filter((action) => !action.hold).map((action) => action.id), POINTER_DOWN, POINTER_UP, POINTER_TAP];
  return {
    createInitialState: (parameters) => {
      const game = parameters.restore !== undefined ? (parameters.restore as State) : definition.create(parameters.level, parameters.match ?? undefined);
      return { previous: game, current: game, handled: { ...parameters.presses }, handledGesture: parameters.gesture?.id ?? 0, verdict: definition.verdict(game, parameters.level), time: 0 };
    },
    step: (state, parameters, dt) => {
      const pressed = new Set(oneShots.filter((id) => (parameters.presses[id] ?? 0) > (state.handled[id] ?? 0)));
      const gesture = parameters.gesture && parameters.gesture.id > state.handledGesture ? parameters.gesture.value : null;
      const game = definition.step(state.current, input3D(parameters, pressed, gesture), dt, parameters.level);
      return {
        previous: state.current,
        current: game,
        handled: { ...parameters.presses },
        handledGesture: parameters.gesture?.id ?? 0,
        verdict: definition.verdict(game, parameters.level),
        time: state.time + dt,
      };
    },
    isComplete: (state) => state.verdict.status !== "playing",
  };
}

/** The guess this level asks for, if any. */
export function guessFor<State>(definition: GameDefinition3D<State>, level: number) {
  return definition.guess && (definition.guess.applies?.(level) ?? true) ? definition.guess : undefined;
}

export function isGoodGuess3D<State>(definition: GameDefinition3D<State>, state: State, level: number, guess: PlanPoint | null): boolean {
  const spec = guessFor(definition, level);
  if (!spec || !guess) return false;
  const answer = spec.answer(state, level);
  return Math.hypot(answer.x - guess.x, answer.y - guess.y) <= spec.goodWithin;
}

export interface PlanStep3D {
  readonly pointer?: Pointer3D | null;
  readonly held?: readonly string[];
  readonly press?: readonly string[];
}

/** Plays a level headlessly, without WebGL (ROADMAP task 231), at the game's fixed time step. */
export function runGame3DLevel<State>(
  definition: GameDefinition3D<State>,
  level: number,
  plan: (time: number, state: State) => PlanStep3D,
  maximumSimulatedSeconds: number,
  guess: PlanPoint | null = null,
  match: MatchSetup | null = null,
): { readonly state: State; readonly verdict: ArcadeVerdict; readonly time: number; readonly stars: 0 | 1 | 2 | 3 } {
  const model = createModel3D(definition);
  let parameters = initialParameters3D(level, guess, match);
  let state = model.createInitialState(parameters);
  const dt = definition.timing.fixedTimeStepSeconds;
  while (state.time < maximumSimulatedSeconds && state.verdict.status === "playing") {
    const decision = plan(state.time, state.current);
    const presses = { ...parameters.presses };
    for (const id of decision.press ?? []) presses[id] = (presses[id] ?? 0) + 1;
    parameters = { ...parameters, pointer: decision.pointer === undefined ? parameters.pointer : decision.pointer, held: [...(decision.held ?? [])], presses };
    state = model.step(state, parameters, dt);
  }
  const stars = state.verdict.status === "won" ? definition.stars(state.current, level, isGoodGuess3D(definition, state.current, level, guess)) : 0;
  return { state: state.current, verdict: state.verdict, time: state.time, stars };
}
