import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import type { GameDefinition3D } from "../../../game-engine/play3d/types";
import { viewBench } from "./microscope";
import { TUBE_Y, benchOf, isBench, starSpotter, tubeX, viewOf, type SpotterState } from "./rules";

const stage = fromStageRules(starSpotter, {
  plane: "wall",
  hint: (state: SpotterState) => (state.events.length > 0 || state.dragging ? null : { text: "Drag the eyepiece along the tube", from: { x: tubeX(state.separation), y: TUBE_Y }, to: { x: tubeX(state.separation + 0.15), y: TUBE_Y } }),
  pills: (state: SpotterState, level) =>
    isBench(level)
      ? [`Magnified ×${viewBench(benchOf(level), state).magnification.toFixed(0)}`, `Tube ${state.tubeMm} mm`]
      : [`Magnified ×${viewOf(state, level).magnification.toFixed(1)}`, `Eyepiece at ${(state.separation * 100).toFixed(1)} cm`],
});

export const starSpotter3D: GameDefinition3D<SpotterState> = stage;
