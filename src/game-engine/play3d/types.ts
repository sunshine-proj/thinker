import type { CastId } from "../../data/games/arcadeCatalog";
import type { MusicMood, SoundEffect } from "../../services/audio/arcadeAudio";
import type { AssetFile } from "./assets";
import type { ArcadeAction, ArcadeHud, ArcadeTone, ArcadeLevel, ArcadeScienceItem, ArcadeVerdict } from "./arcadeTypes";
import type { CameraPose } from "./camera";
import type { Gesture } from "./gestures";
import type { QualityLevel } from "./quality";

/**
 * 3D games (PRD §5, ROADMAP Phase 11). A game is split in two:
 *
 * - a `GameDefinition3D`: pure rules and physics (create, step at a fixed time step, judge), with no Three.js, so
 *   every level can be played headlessly in tests;
 * - a `ViewFactory`: the Three.js scene that only *reads* that state and draws it.
 *
 * The shell (`Game3DPage`) owns screens, input, camera, sound, progress and quality.
 *
 * Coordinates: games describe their ground in plan coordinates (x, y) in metres. The scene maps them to Three.js
 * world axes (x → x, plan y → z, height → y).
 */
export interface PlanPoint {
  readonly x: number;
  readonly y: number;
}

export interface Pointer3D {
  /** Where the pointer meets the ground, or null if it points at the sky. */
  readonly ground: PlanPoint | null;
  readonly down: boolean;
  /** True while the game, not the camera, owns this press (it began where `claimsPointer` said yes). */
  readonly claimed: boolean;
}

export interface Input3D {
  readonly pointer: Pointer3D | null;
  readonly held: ReadonlySet<string>;
  /** One-shot actions since the last step, including POINTER_DOWN and POINTER_UP for claimed presses. */
  readonly pressed: ReadonlySet<string>;
  /** A tap, swipe or hold finished since the last step (claimed presses only). */
  readonly gesture: Gesture | null;
  readonly guess: PlanPoint | null;
}

/** Built-in one-shot input: a tap on the scene that the game did not claim (for "tap where you want to aim"). */
export const POINTER_TAP = "pointer-tap";

export type Skill = "easy" | "medium" | "hard";

/** A duel between two sides (ROADMAP tasks 241, 242). */
export interface MatchSetup {
  readonly opponent: "computer" | "player";
  readonly skill: Skill;
  /** Index into the game's `match.arenas`. */
  readonly arena: number;
}

/** A control that picks a spot, such as where the cue tip strikes: arrows around a picture with a dot in it. */
export interface SpotPad {
  readonly label: string;
  /** Position of the dot, −1 to 1 each way (y up). */
  readonly x: number;
  readonly y: number;
  /** The choice in words. */
  readonly text: string;
  /** Action ids the arrows and the middle press. */
  readonly actions: { readonly up: string; readonly down: string; readonly left: string; readonly right: string; readonly center: string };
}

export interface Sound3D {
  readonly id: number;
  readonly effect: SoundEffect;
  /** Loudness 0–1, for example from the speed of an impact. */
  readonly gain?: number;
  /** Where it happened, so the shell can place it left or right and near or far. */
  readonly at?: PlanPoint;
  /** Vibration in milliseconds, where the device supports it and the player allows it. */
  readonly vibrate?: number;
}

/** What the camera should look at now. */
export interface CameraFocus {
  readonly target: PlanPoint & { readonly height: number };
  /** Direction the player faces, radians in plan coordinates (0 = +x, π/2 = +y). */
  readonly heading: number;
  /** True while the thing to watch is moving: the camera follows instead of framing the aim. */
  readonly moving: boolean;
  /** Show the whole playing area instead of this point, for example while many things move. */
  readonly whole?: boolean;
  /** Camera distance and lead, as a multiple of the usual; small tables are below 1. */
  readonly range?: number;
  /** Camera height angle above the horizon, radians, instead of the usual. */
  readonly pitch?: number;
}

/** The whole playing area, for overview shots. */
export interface Framing {
  readonly center: PlanPoint & { readonly height: number };
  readonly radius: number;
  /** Fixed viewing direction and height angle, for scenes that must be seen from one side. */
  readonly heading?: number;
  readonly pitch?: number;
  /** A rectangle facing the camera that must stay in view whatever the screen shape (half sizes, m). */
  readonly fit?: { readonly halfWidth: number; readonly halfHeight: number };
}

export interface GuessSpec<State> {
  readonly prompt: string;
  start(level: number): PlanPoint;
  /** Distance (m) within which a guess counts as good. */
  readonly goodWithin: number;
  answer(state: State, level: number): PlanPoint;
  /** The levels that ask for the guess; absent means all of them. */
  applies?(level: number): boolean;
}

export interface GameDefinition3D<State> {
  readonly id: string;
  readonly title: string;
  readonly worldId: string;
  readonly host: CastId;
  readonly music: MusicMood;
  readonly howToPlay: string;
  readonly levels: readonly ArcadeLevel[];
  /** Keys Q, E, Z, X, C, P and Escape belong to the shell (camera and pause). */
  readonly actions: readonly ArcadeAction[];
  readonly timing: { readonly fixedTimeStepSeconds: number; readonly timeScale?: number };
  create(level: number, match?: MatchSetup): State;
  /** Set for duel games: they can also be played as a match against the computer or a second player. */
  readonly match?: { readonly summary: string; readonly arenas: readonly string[] };
  /** Changes at each new turn; the shell then saves the match so it can be resumed. */
  checkpoint?(state: State): number;
  /** Checks saved data before resuming from it. */
  restore?(data: unknown): State | null;
  /** False hides an action's button when it would do nothing. */
  available?(state: State, action: string): boolean;
  /** What a touch button says right now, when its job changes with the state; otherwise the action's own label. */
  actionLabel?(state: State, action: string): string | null;
  pad?(state: State): SpotPad | null;
  /** Short facts shown in the HUD, such as the score and whose turn it is. */
  pills?(state: State, level: number): readonly string[];
  /** What the whole-playing-area camera button says. */
  readonly overviewLabel?: string;
  /** True for a level whose goal is out of sight from the usual camera: it starts with the whole area in view. */
  startsWide?(level: number): boolean;
  step(state: State, input: Input3D, dt: number, level: number): State;
  verdict(state: State, level: number): ArcadeVerdict;
  stars(state: State, level: number, goodGuess: boolean): 1 | 2 | 3;
  hud(state: State, level: number): ArcadeHud;
  /** The scene in words, for screen readers. */
  describe(state: State, level: number): string;
  sounds?(state: State): readonly Sound3D[];
  /** Musical tones to play, with rising ids like `sounds` (for games about pitch). */
  tones?(state: State): readonly ArcadeTone[];
  /** True for scenes always shown whole: there is no "whole course" button. */
  readonly fixedCamera?: boolean;
  /** True when a press at this ground point starts aiming; other drags turn the camera. */
  claimsPointer(state: State, ground: PlanPoint): boolean;
  focus(state: State, level: number): CameraFocus;
  framing(level: number): Framing;
  readonly guess?: GuessSpec<State>;
  /** An animated hint for the first level: drag from `from` to `to`. Null once the player has got it. */
  controlHint?(state: State, level: number): { readonly text: string; readonly from: PlanPoint; readonly to: PlanPoint } | null;
  /** Predicted path for the aim line, already shortened for this level's difficulty. Empty when not aiming. */
  aimPreview?(state: State, level: number): readonly PlanPoint[];
  /** Advice offered after repeated losses on a level. */
  hint?(level: number): string;
  /** Read-only live values for the "science view" (SI units). */
  scienceView(state: State, level: number): readonly ArcadeScienceItem[];
  /** A won level worth watching again. */
  worthReplaying?(state: State, level: number): boolean;
  /** Changes when a new shot begins, so the replay starts there. */
  replayKey?(state: State): number;
  /** Strokes (or moves) used against the level's par, for a running scorecard. */
  scorecard?(state: State, level: number): { readonly used: number; readonly par: number };
  readonly science: {
    readonly idea: string;
    readonly formula: string;
    explain(state: State, level: number): readonly ArcadeScienceItem[];
    readonly assumptions: string;
  };
  /** Cosmetic rewards, unlocked by stars collected in this game. */
  readonly cosmetics?: readonly Cosmetic[];
}

export interface Cosmetic {
  readonly id: string;
  readonly title: string;
  /** What it changes; one of each group can be chosen. */
  readonly group: string;
  readonly stars: number;
  readonly colour: string;
}

export interface FrameView<State> {
  readonly previous: State;
  readonly current: State;
  /** Interpolation between them, 0–1. */
  readonly alpha: number;
  readonly level: number;
  readonly camera: CameraPose;
  /** Seconds of wall-clock animation; frozen under reduced motion. */
  readonly time: number;
  readonly reducedMotion: boolean;
  readonly guess: PlanPoint | null;
  readonly answer: PlanPoint | null;
  readonly aimPath: readonly PlanPoint[];
  readonly scienceView: boolean;
  /** True once the level has been won, for celebrations. */
  readonly celebrating: boolean;
}

export interface GameView<State> {
  render(frame: FrameView<State>): void;
  /** The ground point under a pointer; ndc runs from −1 to 1, y upwards. */
  groundPoint(ndcX: number, ndcY: number): PlanPoint | null;
  /** Where a ground point appears, in the same coordinates (for the control hint). */
  screenPoint(point: PlanPoint): { readonly x: number; readonly y: number };
  resize(width: number, height: number, devicePixelRatio: number): void;
  setQuality(quality: QualityLevel): void;
  dispose(): void;
}

export interface ViewOptions {
  readonly canvas: HTMLCanvasElement;
  readonly quality: QualityLevel;
  /** The chosen cosmetic of each group. */
  readonly cosmetics: Readonly<Record<string, Cosmetic>>;
  readonly assets: ReadonlyMap<string, ArrayBuffer>;
}

export type ViewFactory<State> = (options: ViewOptions) => GameView<State>;

/** What a game's loader returns: rules, scene and any files the scene needs. */
export interface GameModule3D<State> {
  readonly definition: GameDefinition3D<State>;
  readonly createView: ViewFactory<State>;
  readonly assets?: readonly AssetFile[];
}
