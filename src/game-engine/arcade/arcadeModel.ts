import type { SimulationModel } from "../../simulation/engine";
import type { ArcadeEngineState, ArcadeGameDefinition, ArcadeInput, ArcadeParameters, ArcadePoint } from "./arcadeTypes";
import { POINTER_DOWN, POINTER_UP } from "./arcadeTypes";

export function initialArcadeParameters(level: number, guess: ArcadePoint | null = null): ArcadeParameters {
  return { level, pointer: null, held: [], presses: {}, guess };
}

export function arcadeInput(parameters: ArcadeParameters, pressed: ReadonlySet<string> = new Set()): ArcadeInput {
  return { pointer: parameters.pointer, held: new Set(parameters.held), pressed, guess: parameters.guess };
}

/** One-shot ids the model passes on: the game's own and the two pointer events. */
function oneShotIds<State>(definition: ArcadeGameDefinition<State>): string[] {
  return [...definition.actions.filter((action) => !action.hold).map((action) => action.id), POINTER_DOWN, POINTER_UP];
}

/** Wraps an arcade game as a SimulationEngine model, turning press counts into one-shot inputs. */
export function createArcadeModel<State>(definition: ArcadeGameDefinition<State>): SimulationModel<ArcadeEngineState<State>, ArcadeParameters> {
  const oneShots = oneShotIds(definition);
  return {
    createInitialState: (parameters) => {
      const game = definition.create(parameters.level);
      return { game, handled: { ...parameters.presses }, verdict: definition.verdict(game, parameters.level), time: 0 };
    },
    step: (state, parameters, dt) => {
      const pressed = new Set(oneShots.filter((id) => (parameters.presses[id] ?? 0) > (state.handled[id] ?? 0)));
      const game = definition.step(state.game, arcadeInput(parameters, pressed), dt, parameters.level);
      return { game, handled: { ...parameters.presses }, verdict: definition.verdict(game, parameters.level), time: state.time + dt };
    },
    isComplete: (state) => state.verdict.status !== "playing",
  };
}

/** True when the prediction marker is within the game's tolerance of the answer. */
export function isGoodGuess<State>(definition: ArcadeGameDefinition<State>, state: State, level: number, guess: ArcadePoint | null): boolean {
  if (!definition.guess || !guess) {
    return false;
  }
  const answer = definition.guess.answer(state, level);
  return Math.hypot(answer.x - guess.x, answer.y - guess.y) <= definition.guess.goodWithin;
}

export interface ArcadePlanStep {
  readonly pointer?: ArcadeParameters["pointer"];
  readonly held?: readonly string[];
  readonly press?: readonly string[];
}

/**
 * Plays a level headlessly (for tests): applies the plan's input each step and steps at
 * the game's fixed time step until the level ends or the time runs out.
 */
export function runArcadeLevel<State>(
  definition: ArcadeGameDefinition<State>,
  level: number,
  plan: (time: number, state: State) => ArcadePlanStep,
  maximumSimulatedSeconds: number,
  guess: ArcadePoint | null = null,
): { readonly state: State; readonly verdict: ReturnType<ArcadeGameDefinition<State>["verdict"]>; readonly time: number; readonly stars: 0 | 1 | 2 | 3 } {
  const model = createArcadeModel(definition);
  let parameters = initialArcadeParameters(level, guess);
  let state = model.createInitialState(parameters);
  const dt = definition.timing.fixedTimeStepSeconds;
  while (state.time < maximumSimulatedSeconds && state.verdict.status === "playing") {
    const decision = plan(state.time, state.game);
    const presses = { ...parameters.presses };
    for (const id of decision.press ?? []) {
      presses[id] = (presses[id] ?? 0) + 1;
    }
    parameters = { ...parameters, pointer: decision.pointer === undefined ? parameters.pointer : decision.pointer, held: [...(decision.held ?? [])], presses };
    state = model.step(state, parameters, dt);
  }
  const stars = state.verdict.status === "won" ? definition.stars(state.game, level, isGoodGuess(definition, state.game, level, guess)) : 0;
  return { state: state.game, verdict: state.verdict, time: state.time, stars };
}
