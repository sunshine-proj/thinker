import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import type { GameDefinition3D } from "../../../game-engine/play3d/types";
import { isMaze, laserHeist, mirrorsOf, toStage, type HeistState } from "./rules";

const stage = fromStageRules(laserHeist, {
  plane: "floor",
  hint: (state: HeistState) => {
    if (state.events.length > 0 || state.dragging) return null;
    const mirror = toStage(mirrorsOf(0)[0]!);
    return { text: "Drag around the mirror to turn it", from: { x: mirror.x + 70, y: mirror.y - 25 }, to: { x: mirror.x + 50, y: mirror.y - 55 } };
  },
  pills: (state: HeistState, level) => [`Mirror ${state.selected + 1}: ${state.angles[state.selected]}°`, isMaze(level) ? "Hold the beam on the target" : `Shots ${state.shots}`],
});

export const laserHeist3D: GameDefinition3D<HeistState> = {
  ...stage,
  // A maze's beam is always on, so there is nothing to fire.
  available: (state, action) => action !== "fire" || !state.live,
};
