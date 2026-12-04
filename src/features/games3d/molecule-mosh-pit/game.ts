import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import type { GameDefinition3D } from "../../../game-engine/play3d/types";
import { KNOB, ROUNDS, moleculeMoshPit, type MoshState } from "./rules";

const stage = fromStageRules(moleculeMoshPit, {
  plane: "wall",
  hint: (state: MoshState) => (state.time > 4 || !state.piston ? null : { text: "Drag the heater dial to the right", from: { x: KNOB.x + 20, y: KNOB.y }, to: { x: KNOB.x + KNOB.width * 0.7, y: KNOB.y } }),
  pills: (state, level) => (ROUNDS[level]!.mode === "lift" ? [`Squishes ${state.squashes}`] : [`Door ${state.doorOpen ? "open" : "shut"} · opened ${state.doorOpenings}×`, "Touch and hold the door"]),
});

export const moleculeMoshPit3D: GameDefinition3D<MoshState> = {
  ...stage,
  available: (state, action) => (action === "door") === (state.piston === null),
};
