import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import { SLIDER, operaGlassSmash, sliderX, swingLevelOf, swingSeat, type GlassState } from "./rules";

const GLASS_ACTIONS: readonly string[] = ["lower", "higher", "sing"];

const base = fromStageRules(operaGlassSmash, {
  plane: "wall",
  hint: (state: GlassState) => {
    if (state.swing) return state.swing.pushes > 0 ? null : { text: "Tap the rider to push", from: swingSeat(state.swing.angle), to: swingSeat(state.swing.angle) };
    return state.time > 0.2 && (state.singing || state.draggingSlider) ? null : { text: "Drag the note, then hold Sing", from: { x: sliderX(state.pitch), y: SLIDER.y }, to: { x: sliderX(state.pitch) - 140, y: SLIDER.y } };
  },
  pills: (state: GlassState, level) => (state.swing ? [swingLevelOf(level).brake ? "Brake as it passes the bottom" : "Push as it passes the bottom"] : []),
});

/** The glasses need a note and a voice; the swing needs a push, and on stopping levels a brake. */
export const operaGlassSmash3D: typeof base = {
  ...base,
  actionLabel: (state, actionId) => (state.swing && actionId === "sing" ? "Push" : null),
  available: (state, actionId) => {
    if (!state.swing) return GLASS_ACTIONS.includes(actionId);
    // The brake is offered while the swing is bigger than the push-up levels ever start.
    return actionId === "sing" || (actionId === "brake" && state.swing.braking);
  },
};
