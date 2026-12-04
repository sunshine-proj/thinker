import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import type { GameDefinition3D } from "../../../game-engine/play3d/types";
import { traceBow } from "./raindrop";
import { PRISM, dropOf, lightOnSpot, rainbowPainter, spotOf, type PainterState } from "./rules";

const stage = fromStageRules(rainbowPainter, {
  plane: "wall",
  hint: (state: PainterState) => (state.events.length > 0 || state.anchor || state.incidence !== 60 ? null : { text: "Drag up or down to turn the prism", from: { x: PRISM.x, y: PRISM.y + 80 }, to: { x: PRISM.x, y: PRISM.y - 80 } }),
  pills: (state: PainterState, level) => {
    if (!state.drop) {
      const spot = spotOf(state, level);
      return [`${spot.label}: needs ${spot.colour}`, `On it: ${lightOnSpot(state, level) ?? "no light"}`, `Prism ${state.incidence.toFixed(2)}°`];
    }
    const task = dropOf(level);
    if (task.kind === "minimum") return [`Ray at ${state.drop.incidence.toFixed(1)}°`, `Bends ${traceBow(task, state.drop).deviation.toFixed(1)}°`];
    return [`${state.drop.wavelength} nm`, `${state.drop.reflections} bounce${state.drop.reflections === 1 ? "" : "s"}`, `Wanted ${task.target}°`];
  },
});

export const rainbowPainter3D: GameDefinition3D<PainterState> = {
  ...stage,
  actionLabel: (state, action) => (action === "paint" && state.drop ? "Test it!" : null),
};
