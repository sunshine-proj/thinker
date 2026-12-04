import { STAGE_HEIGHT, STAGE_WIDTH, type ArcadeInput, type ArcadePoint, type ArcadeRules } from "../arcade/arcadeTypes";
import type { Cosmetic, GameDefinition3D, Input3D, PlanPoint } from "./types";

/**
 * Turns the rules of an arcade game into a 3D game (ROADMAP tasks 277, 280–319). The rules, levels, stars and saved
 * progress stay as they are; only the picture becomes a Three.js scene (`three/plane.ts`).
 *
 * The rules work on a flat 960 × 540 stage. A scene shows that stage as a plane in its world, either upright
 * ("wall": seen from the front, stage up is world up) or lying flat ("floor": seen from above at a slant). 40 stage
 * pixels are one world unit. Pointer positions are mapped back, so dragging in the scene drives the rules directly.
 */
export type StagePlane = "wall" | "floor";
export const STAGE_UNIT = 40;

export function stageToPlan(plane: StagePlane, point: ArcadePoint): PlanPoint {
  const x = (point.x - STAGE_WIDTH / 2) / STAGE_UNIT;
  return { x, y: (plane === "wall" ? STAGE_HEIGHT - point.y : point.y - STAGE_HEIGHT / 2) / STAGE_UNIT };
}

export function planToStage(plane: StagePlane, point: PlanPoint): ArcadePoint {
  const y = point.y * STAGE_UNIT;
  return { x: point.x * STAGE_UNIT + STAGE_WIDTH / 2, y: plane === "wall" ? STAGE_HEIGHT - y : y + STAGE_HEIGHT / 2 };
}

export function arcadeInputFrom(plane: StagePlane, input: Input3D): ArcadeInput {
  const ground = input.pointer?.ground;
  return {
    pointer: ground ? { ...planToStage(plane, ground), down: input.pointer!.down } : null,
    held: input.held,
    pressed: input.pressed,
    guess: input.guess ? planToStage(plane, input.guess) : null,
  };
}

export interface StageExtras<State> {
  readonly plane: StagePlane;
  /** An animated first-level hint, in stage pixels; null once the player has got it. */
  readonly hint?: (state: State) => { readonly text: string; readonly from: ArcadePoint; readonly to: ArcadePoint } | null;
  /** Short facts for the HUD that the old stage showed as labels. */
  readonly pills?: (state: State, level: number) => readonly string[];
  readonly cosmetics?: readonly Cosmetic[];
}

const IDLE: ArcadeInput = { pointer: null, held: new Set(), pressed: new Set(), guess: null };

export function fromStageRules<State>(rules: ArcadeRules<State>, extras: StageExtras<State>): GameDefinition3D<State> {
  const { plane } = extras;
  const centre: PlanPoint & { height: number } = plane === "wall" ? { x: 0, y: 0, height: 6.3 } : { x: 0, y: 0, height: 0 };
  const view = { heading: -Math.PI / 2, pitch: plane === "wall" ? 0.1 : 1.12 };
  const guess = rules.guess;
  return {
    id: rules.id,
    title: rules.title,
    worldId: rules.worldId,
    host: rules.host,
    music: rules.music,
    howToPlay: rules.howToPlay,
    levels: rules.levels,
    actions: rules.actions,
    timing: rules.timing,
    create: (level) => rules.create(level),
    step: (state, input, dt, level) => rules.step(state, arcadeInputFrom(plane, input), dt, level),
    verdict: (state, level) => rules.verdict(state, level),
    stars: (state, level, goodGuess) => rules.stars(state, level, goodGuess),
    hud: (state, level) => rules.hud(state, level),
    describe: (state, level) => rules.describe(state, IDLE, level),
    sounds: rules.sounds ? (state) => rules.sounds!(state) : undefined,
    tones: rules.tones ? (state) => rules.tones!(state) : undefined,
    // The whole stage belongs to the game: every press and drag goes to the rules.
    claimsPointer: () => true,
    fixedCamera: true,
    focus: () => ({ target: centre, ...view, moving: false, whole: true }),
    framing: () => ({ center: centre, radius: 12, ...view, fit: { halfWidth: 12.4, halfHeight: plane === "wall" ? 7.9 : 7.4 } }),
    guess: guess && {
      prompt: guess.prompt,
      start: () => stageToPlan(plane, guess.start),
      goodWithin: guess.goodWithin / STAGE_UNIT,
      answer: (state, level) => stageToPlan(plane, guess.answer(state, level)),
      applies: guess.applies && ((level) => guess.applies!(level)),
    },
    controlHint: extras.hint
      ? (state, level) => {
          const hint = level === 0 ? extras.hint!(state) : null;
          return hint && { text: hint.text, from: stageToPlan(plane, hint.from), to: stageToPlan(plane, hint.to) };
        }
      : undefined,
    pills: extras.pills ? (state, level) => extras.pills!(state, level) : undefined,
    scienceView: (state, level) => rules.science.explain(state, level),
    science: rules.science,
    cosmetics: extras.cosmetics,
  };
}
