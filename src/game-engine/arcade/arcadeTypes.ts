import type { ArcadeThemeId, CastId } from "../../data/games/arcadeCatalog";
import type { MusicMood, SoundEffect } from "../../services/audio/arcadeAudio";

/**
 * Games arcade games (ROADMAP task 170). A game is a pure definition: create, step at a
 * fixed time step, judge and draw. The shell (`ArcadeGamePage`) owns the screens (title,
 * level map, guess, play, pause, results), the input, the HUD, sound and progress.
 *
 * Coordinates: every game draws on a fixed 960 × 540 stage (16:9, y downwards). The shell
 * scales that stage to the screen and maps pointer positions back to stage pixels, so a
 * game never needs to know the device size.
 */
export const STAGE_WIDTH = 960;
export const STAGE_HEIGHT = 540;

export interface ArcadePoint {
  readonly x: number;
  readonly y: number;
}

export interface ArcadePointer extends ArcadePoint {
  readonly down: boolean;
}

/** Built-in one-shot inputs the shell sends for touches and clicks on the stage. */
export const POINTER_DOWN = "pointer-down";
export const POINTER_UP = "pointer-up";

export interface ArcadeInput {
  /** Last pointer position on the stage, or null before the first touch. */
  readonly pointer: ArcadePointer | null;
  readonly held: ReadonlySet<string>;
  /** One-shot actions since the last step, including POINTER_DOWN and POINTER_UP. */
  readonly pressed: ReadonlySet<string>;
  /** The learner's prediction marker, placed before the level started (or null). */
  readonly guess: ArcadePoint | null;
}

export interface ArcadeAction {
  readonly id: string;
  /** Short label for the on-screen touch button and the help text. */
  readonly label: string;
  /** KeyboardEvent.key values. */
  readonly keys: readonly string[];
  /** Held actions act while pressed (steering); others fire once per press. */
  readonly hold?: boolean;
  /** Show a big round touch button for this action on the stage. */
  readonly touchButton?: boolean;
}

export interface ArcadeTone {
  readonly id: number;
  readonly frequency: number;
  readonly seconds: number;
  readonly type?: "sine" | "triangle" | "square" | "sawtooth";
}

export interface ArcadeLevel {
  readonly id: string;
  readonly title: string;
  /** The goal in one short sentence a 7-year-old can read. */
  readonly goal: string;
}

export type ArcadeStatus = "playing" | "won" | "lost";

export interface ArcadeVerdict {
  readonly status: ArcadeStatus;
  /** A short message for the learner. */
  readonly message: string;
}

export interface ArcadeHud {
  readonly score?: number;
  readonly lives?: number;
  readonly maxLives?: number;
  /** Progress towards the level goal, for example 2 of 3 fish caught. */
  readonly goal?: { readonly done: number; readonly total: number; readonly label: string };
  /** A bar such as a battery or a spin meter: value 0–1 and the same thing in words. */
  readonly meter?: { readonly label: string; readonly value: number; readonly text: string };
}

export interface ArcadeFrame {
  /** Simulated seconds since the level began. */
  readonly time: number;
  readonly reducedMotion: boolean;
}

export interface ArcadeScienceItem {
  readonly label: string;
  readonly value: string;
}

export interface ArcadeGuess<State> {
  /** What to predict, for example "Tap where the fish really is". */
  readonly prompt: string;
  /** Where the marker starts for keyboard players (stage px). */
  readonly start: ArcadePoint;
  /** Distance (stage px) within which a guess counts as good, shown after the level. */
  readonly goodWithin: number;
  /** The point the guess is compared with, for this level. */
  answer(state: State, level: number): ArcadePoint;
  /** The levels that ask for the guess; absent means all of them. 3D shell only. */
  applies?(level: number): boolean;
}

export interface ArcadeGameDefinition<State> {
  readonly id: string;
  readonly title: string;
  readonly worldId: string;
  readonly host: CastId;
  readonly theme: ArcadeThemeId;
  readonly music: MusicMood;
  /** How to play, in one or two short sentences (touch, mouse and keyboard). */
  readonly howToPlay: string;
  readonly levels: readonly ArcadeLevel[];
  readonly actions: readonly ArcadeAction[];
  readonly guess?: ArcadeGuess<State>;
  readonly timing: { readonly fixedTimeStepSeconds: number; readonly timeScale?: number };
  create(level: number): State;
  step(state: State, input: ArcadeInput, dt: number, level: number): State;
  verdict(state: State, level: number): ArcadeVerdict;
  /**
   * Stars (1–3) for a won level. `goodGuess` is true when the prediction marker was close
   * to the answer; games give it a bonus star (AGENTS §15: predict before you play).
   */
  stars(state: State, level: number, goodGuess: boolean): 1 | 2 | 3;
  hud(state: State, level: number): ArcadeHud;
  draw(context: CanvasRenderingContext2D, state: State, input: ArcadeInput, frame: ArcadeFrame, level: number): void;
  /** The scene in words, for screen readers. */
  describe(state: State, input: ArcadeInput, level: number): string;
  /**
   * Recent sound events with rising ids (the step function stays pure; the shell plays each
   * new id once as frames are drawn).
   */
  sounds?(state: State): readonly { readonly id: number; readonly effect: SoundEffect }[];
  /** Musical tones to play, with rising ids like `sounds` (for games about pitch). */
  tones?(state: State): readonly ArcadeTone[];
  /** The "How it works" panel. */
  readonly science: {
    /** The idea in one or two short sentences. */
    readonly idea: string;
    readonly formula: string;
    /** Numbers from this run of the level. */
    explain(state: State, level: number): readonly ArcadeScienceItem[];
    /** Simplifications and what is shown larger or faster than real life. */
    readonly assumptions: string;
  };
}

/**
 * A game's rules without any drawing: what the 3D rebuilds of arcade games keep (`play3d/stageRules.ts`). Coordinates
 * are still those of the 960 × 540 stage, which the 3D scene maps into its world.
 */
export type ArcadeRules<State> = Omit<ArcadeGameDefinition<State>, "draw">;

/** Engine parameters: everything the learner controls, as plain data. */
export interface ArcadeParameters {
  readonly level: number;
  readonly pointer: ArcadePointer | null;
  readonly held: readonly string[];
  /** Number of times each one-shot input has been pressed. */
  readonly presses: Readonly<Record<string, number>>;
  readonly guess: ArcadePoint | null;
}

export interface ArcadeEngineState<State> {
  readonly game: State;
  readonly handled: Readonly<Record<string, number>>;
  readonly verdict: ArcadeVerdict;
  readonly time: number;
}
