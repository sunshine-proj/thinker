import type { ArcadeThemeId, CastId } from "../../data/games/arcadeCatalog";
import type { MusicMood, SoundEffect } from "../../services/audio/arcadeAudio";
import type { LiveGameDefinition, LiveInput, LiveSlider } from "../live/liveTypes";
import { drawWrappedLabel } from "./art/backdrop";
import { drawArt } from "./art/shapes";
import { POINTER_DOWN, POINTER_UP, STAGE_HEIGHT, STAGE_WIDTH, type ArcadeAction, type ArcadeGameDefinition, type ArcadeHud, type ArcadeInput } from "./arcadeTypes";
import { characterPicture } from "./cast";

/**
 * Brings a real-time ("live") game into the arcade shell (ROADMAP tasks 213–214) without touching its physics:
 * the game's pure step, verdict and drawing run unchanged on the 960 × 540 stage. What changes is the frame
 * around it:
 *
 * - Sliders become levers drawn on the stage. You drag a lever's knob, or hold its two keys; where the game
 *   already maps a drag on the scene to its values (`onDrag`), dragging anywhere else on the scene does that.
 * - The game's actions become arcade actions with big touch buttons.
 * - The host introduces the game and reacts to the verdict; the shell adds music, sounds, the level map,
 *   stickers and the "How it works" panel (the game's physics, model, readouts and assumptions).
 */
export interface LeverPlacement {
  readonly key: string;
  /** Left end (horizontal) or bottom end (vertical) of the track, stage px. */
  readonly x: number;
  readonly y: number;
  readonly length: number;
  readonly vertical?: boolean;
}

export interface LiveArcadeProfile<State> {
  /** Arcade id (the catalog id, or `<game>-arcade` for a flagship whose lab stays in Physics Worlds). */
  readonly id: string;
  readonly title: string;
  readonly host: CastId;
  readonly theme: ArcadeThemeId;
  readonly music: MusicMood;
  /** Where to put each lever; levers not listed go in a column at the bottom left. */
  readonly levers?: readonly LeverPlacement[];
  /** Where the host stands (stage px); default bottom right above the touch buttons. */
  readonly hostSpot?: { readonly x: number; readonly y: number };
  /** Where the game's message is written (centre of the last line); default the bottom middle. */
  readonly messageSpot?: { readonly x: number; readonly y: number };
  readonly hud?: (state: State, level: number) => ArcadeHud;
  /** Height (stage px, from the top) the game's scene is drawn in, to keep it clear of a row of touch buttons; default the whole stage. */
  readonly sceneHeight?: number;
}

export interface LiveArcadeState<State> {
  readonly live: State;
  readonly values: Readonly<Record<string, number>>;
  /** What the pointer is dragging: a lever's key, "scene" (the game's own drag) or nothing. */
  readonly dragging: string | null;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
  /** Lever keys held at the last step: a new press moves its lever exactly one step, so the keyboard reaches every value. */
  readonly leverKeysHeld: readonly string[];
}

/** Key pairs (lower, higher) offered to levers, skipping any the game already uses. */
const KEY_PAIRS: readonly (readonly [string, string])[] = [
  ["ArrowLeft", "ArrowRight"],
  ["ArrowDown", "ArrowUp"],
  ["a", "d"],
  ["s", "w"],
  ["j", "l"],
  ["k", "i"],
];
/** Keys the shell keeps for itself. */
const SHELL_KEYS = new Set(["Escape", "p", "P"]);

const LEVER_SPEED = 0.45; // fraction of the range per second while a key is held
const LEVER_THICKNESS = 30;
/** Background the live lab page paints before a game draws (LiveGamePage). */
const LAB_PAPER = "#f9faff";
const LEVER_FONT = "700 13px 'DM Sans', 'Segoe UI', sans-serif";

const snap = (slider: LiveSlider, value: number) => {
  const stepped = slider.minimum + Math.round((value - slider.minimum) / slider.step) * slider.step;
  return Math.min(slider.maximum, Math.max(slider.minimum, Number(stepped.toFixed(6))));
};

export const leverKeys = <State>(definition: LiveGameDefinition<State>, count: number): (readonly [string, string])[] => {
  const used = new Set([...definition.actions.flatMap((action) => action.keys), ...SHELL_KEYS]);
  return KEY_PAIRS.filter(([low, high]) => !used.has(low) && !used.has(high) && !used.has(low.toUpperCase()) && !used.has(high.toUpperCase())).slice(0, count);
};

/** The levers of a level, with their stage placement. */
export function leversOf<State>(definition: LiveGameDefinition<State>, profile: LiveArcadeProfile<State>, level: number): (LeverPlacement & { readonly slider: LiveSlider })[] {
  const sliders = definition.sliders(level);
  let free = 0;
  return sliders.map((slider) => {
    const placed = profile.levers?.find((lever) => lever.key === slider.key);
    if (placed) return { ...placed, slider };
    const spot = { key: slider.key, x: 40, y: 470 - free * 62, length: 240, slider };
    free += 1;
    return spot;
  });
}

const leverFraction = (slider: LiveSlider, value: number) => (value - slider.minimum) / (slider.maximum - slider.minimum || 1);
export function leverKnob(lever: LeverPlacement, slider: LiveSlider, value: number): { x: number; y: number } {
  const f = leverFraction(slider, value);
  return lever.vertical ? { x: lever.x, y: lever.y - f * lever.length } : { x: lever.x + f * lever.length, y: lever.y };
}
function valueAt(lever: LeverPlacement, slider: LiveSlider, x: number, y: number): number {
  const f = lever.vertical ? (lever.y - y) / lever.length : (x - lever.x) / lever.length;
  return snap(slider, slider.minimum + Math.min(1, Math.max(0, f)) * (slider.maximum - slider.minimum));
}
function onLever(lever: LeverPlacement, x: number, y: number): boolean {
  return lever.vertical
    ? Math.abs(x - lever.x) < LEVER_THICKNESS && y <= lever.y + 18 && y >= lever.y - lever.length - 18
    : Math.abs(y - lever.y) < LEVER_THICKNESS && x >= lever.x - 18 && x <= lever.x + lever.length + 18;
}

function addEvent(events: LiveArcadeState<unknown>["events"], effect: SoundEffect): LiveArcadeState<unknown>["events"] {
  const id = (events[events.length - 1]?.id ?? 0) + 1;
  return [...events, { id, effect }].slice(-8);
}

export function initialValues<State>(definition: LiveGameDefinition<State>, level: number): Record<string, number> {
  return Object.fromEntries(definition.sliders(level).map((slider) => [slider.key, slider.initial]));
}

/** The live input the game sees for this arcade input. */
export function liveInputOf<State>(definition: LiveGameDefinition<State>, values: Readonly<Record<string, number>>, input: ArcadeInput): LiveInput {
  const ids = new Set(definition.actions.map((action) => action.id));
  return { values, held: new Set([...input.held].filter((id) => ids.has(id))), pressed: new Set([...input.pressed].filter((id) => ids.has(id))) };
}

function describeControls<State>(definition: LiveGameDefinition<State>): string {
  const sliders = definition.sliders(0);
  const keys = leverKeys(definition, sliders.length);
  const levers = sliders.map((slider, i) => {
    const pair = keys[i];
    return `${slider.label.toLowerCase()}${pair ? ` (${pair[0]} and ${pair[1]} keys)` : ""}`;
  });
  const parts: string[] = [];
  if (levers.length) parts.push(`Drag the lever${levers.length > 1 ? "s" : ""} on the stage to set ${levers.join(", ")}.`);
  if (definition.onDrag) parts.push("You can also drag on the scene itself.");
  for (const action of definition.actions) parts.push(`${action.hold ? "Hold" : "Press"} ${action.label} (${action.keys.map((k) => (k === " " ? "Space" : k)).join(" or ")}).`);
  return parts.join(" ");
}

export function arcadeFromLive<State>(definition: LiveGameDefinition<State>, profile: LiveArcadeProfile<State>): ArcadeGameDefinition<LiveArcadeState<State>> {
  // Levers can differ between levels; the actions list has a key pair per lever of the busiest level.
  const maxLevers = Math.max(0, ...definition.levels.map((_, level) => definition.sliders(level).length));
  const pairs = leverKeys(definition, maxLevers);
  const leverActions: ArcadeAction[] = pairs.flatMap(([low, high], i) => [
    { id: `lever-${i}-down`, label: `Lever ${i + 1} down`, keys: [low], hold: true },
    { id: `lever-${i}-up`, label: `Lever ${i + 1} up`, keys: [high], hold: true },
  ]);
  const sceneHeight = profile.sceneHeight ?? STAGE_HEIGHT;
  const gameActions: ArcadeAction[] = definition.actions.map((action) => ({ id: action.id, label: action.label, keys: action.keys, hold: action.hold, touchButton: true }));

  return {
    id: profile.id,
    title: profile.title,
    worldId: definition.worldId,
    host: profile.host,
    theme: profile.theme,
    music: profile.music,
    howToPlay: describeControls(definition),
    levels: definition.levels,
    actions: [...gameActions, ...leverActions],
    timing: { fixedTimeStepSeconds: definition.timing.fixedTimeStepSeconds, timeScale: definition.timing.timeScale },
    create: (level) => ({ live: definition.create(level), values: initialValues(definition, level), dragging: null, events: [], leverKeysHeld: [] }),
    step(state, input, dt, level) {
      const levers = leversOf(definition, profile, level);
      let values: Record<string, number> = { ...state.values };
      let dragging = state.dragging;
      let events = state.events;
      // Keys: hold to move a lever smoothly.
      const leverKeysHeld = [...input.held].filter((id) => id.startsWith("lever-"));
      levers.forEach((lever, i) => {
        const up = `lever-${i}-up`;
        const down = `lever-${i}-down`;
        const direction = (input.held.has(up) ? 1 : 0) - (input.held.has(down) ? 1 : 0);
        if (!direction) return;
        const slider = lever.slider;
        const fresh = !state.leverKeysHeld.includes(direction > 0 ? up : down);
        const raw = (values[slider.key] ?? slider.initial) + direction * (fresh ? slider.step : Math.max(slider.step, LEVER_SPEED * (slider.maximum - slider.minimum) * dt));
        values[slider.key] = snap(slider, raw);
      });
      // Pointer: grab a lever, or drag the scene when the game supports it.
      const pointer = input.pointer;
      if (input.pressed.has(POINTER_DOWN) && pointer) {
        const grabbed = levers.find((lever) => onLever(lever, pointer.x, pointer.y));
        dragging = grabbed ? grabbed.key : definition.onDrag ? "scene" : null;
      }
      if (dragging && pointer?.down) {
        const lever = levers.find((l) => l.key === dragging);
        if (lever) values[lever.key] = valueAt(lever, lever.slider, pointer.x, pointer.y);
        else if (dragging === "scene" && definition.onDrag) values = { ...values, ...definition.onDrag(pointer.x / STAGE_WIDTH, 1 - Math.min(1, pointer.y / sceneHeight), values, level) };
      }
      if (input.pressed.has(POINTER_UP) || !pointer?.down) dragging = null;
      // Keep every value on its lever's steps.
      for (const lever of levers) values[lever.key] = snap(lever.slider, values[lever.key] ?? lever.slider.initial);
      if (levers.some((lever) => values[lever.key] !== state.values[lever.key])) events = addEvent(events, "tap");
      const liveInput = liveInputOf(definition, values, input);
      if (liveInput.pressed.size > 0) events = addEvent(events, "whoosh");
      const live = definition.step(state.live, liveInput, dt, level);
      return { live, values, dragging, events, leverKeysHeld };
    },
    verdict: (state, level) => definition.verdict(state.live, level),
    stars: (state, level) => definition.stars(state.live, level),
    hud: (state, level) => profile.hud?.(state.live, level) ?? {},
    draw(context, state, input, _frame, level) {
      const liveInput = liveInputOf(definition, state.values, input);
      context.save();
      // The same light page the lab canvas gives these games; most paint their own scenery over it.
      context.fillStyle = LAB_PAPER;
      context.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);
      definition.draw(context, state.live, liveInput, STAGE_WIDTH, sceneHeight, level);
      context.restore();
      for (const lever of leversOf(definition, profile, level)) drawLever(context, lever, lever.slider, state.values[lever.key] ?? lever.slider.initial, state.dragging === lever.key);
      const verdict = definition.verdict(state.live, level);
      // A row of four or more touch buttons fills the bottom of the stage, so the message goes to the top.
      const spot = profile.messageSpot ?? (definition.actions.length >= 4 ? { x: 480, y: 84 } : { x: 560, y: 522 });
      drawWrappedLabel(context, verdict.message, spot.x, spot.y, profile.theme, 64);
      const host = profile.hostSpot ?? { x: 900, y: 360 };
      const mood = verdict.status === "won" ? "happy" : verdict.status === "lost" ? "oops" : "idle";
      drawArt(context, characterPicture(profile.host, mood), host.x, host.y, 64);
    },
    describe: (state, input, level) => {
      const levers = leversOf(definition, profile, level).map((lever) => `${lever.slider.label} ${state.values[lever.key] ?? lever.slider.initial} ${lever.slider.unit}`).join(", ");
      return `${levers ? `${levers}. ` : ""}${definition.describe(state.live, liveInputOf(definition, state.values, input), level)}`;
    },
    sounds: (state) => state.events,
    tones: (state) => definition.tones?.(state.live) ?? [],
    science: {
      idea: definition.physics,
      formula: definition.modelTag,
      explain: (state, level) => definition.readouts(state.live, { values: state.values, held: new Set(), pressed: new Set() }, level).map((item) => ({ label: sentenceCase(String(item.label)), value: String(item.value) })),
      assumptions: definition.assumptions,
    },
  };
}

const sentenceCase = (text: string) => (text === text.toUpperCase() ? text.charAt(0) + text.slice(1).toLowerCase() : text);

function drawLever(context: CanvasRenderingContext2D, lever: LeverPlacement, slider: LiveSlider, value: number, active: boolean): void {
  const knob = leverKnob(lever, slider, value);
  const text = `${slider.label}: ${Number(value.toFixed(3))}${slider.unit ? ` ${slider.unit}` : ""}`;
  context.save();
  context.font = LEVER_FONT;
  // Plate behind the track, so the lever reads on any scene.
  context.fillStyle = "rgb(29 36 64 / 72%)";
  context.beginPath();
  if (lever.vertical) context.roundRect(lever.x - 24, lever.y - lever.length - 44, 48, lever.length + 64, 16);
  // Wide enough for the label as well as the track.
  else context.roundRect(lever.x - 16, lever.y - 38, Math.max(lever.length + 32, context.measureText(text).width + 24), 58, 16);
  context.fill();
  context.strokeStyle = "rgb(255 255 255 / 55%)";
  context.lineWidth = 6;
  context.lineCap = "round";
  context.beginPath();
  context.moveTo(lever.x, lever.y);
  if (lever.vertical) context.lineTo(lever.x, lever.y - lever.length);
  else context.lineTo(lever.x + lever.length, lever.y);
  context.stroke();
  context.fillStyle = active ? "#ffffff" : "#ffd23f";
  context.strokeStyle = "#1d2440";
  context.lineWidth = 2;
  context.beginPath();
  context.arc(knob.x, knob.y, 13, 0, 2 * Math.PI);
  context.fill();
  context.stroke();
  context.fillStyle = "#ffffff";
  context.textBaseline = "middle";
  if (lever.vertical) {
    context.textAlign = "center";
    context.fillText(text.length > 14 ? `${Number(value.toFixed(3))} ${slider.unit}` : text, lever.x, lever.y - lever.length - 28);
  } else {
    context.textAlign = "left";
    context.fillText(text, lever.x - 4, lever.y - 22);
  }
  context.restore();
}
