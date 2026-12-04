import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import { batNightHunt, huntOf, rulerX, soundSpeedAt, type BatState } from "./rules";

const base = fromStageRules(batNightHunt, {
  plane: "wall",
  hint: (state: BatState) =>
    state.misses > 0 || state.caught > 0 || state.dragging
      ? null
      : { text: state.clickedAt === null ? "Click, then drag the marker" : "Drag the marker, then Pounce", from: { x: rulerX(0, state.marker), y: 208 }, to: { x: rulerX(0, 12), y: 208 } },
  pills: (_state: BatState, level) => {
    const hunt = huntOf(level);
    return [hunt.kind === "thermometer" ? "How warm is the air?" : `Air ${hunt.celsius} °C: sound ${soundSpeedAt(level).toFixed(0)} m/s`];
  },
});

export const batNightHunt3D: typeof base = {
  ...base,
  // Nothing is pounced on in the echo puzzles: the answer is checked.
  actionLabel: (state, actionId) => (state.kind !== "cave" && actionId === "pounce" ? "Check" : null),
};
