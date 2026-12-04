import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import type { GameDefinition3D } from "../../../game-engine/play3d/types";
import { caseOf, electricDetective, type DetectiveState } from "./rules";

const stage = fromStageRules(electricDetective, {
  plane: "wall",
  hint: (state: DetectiveState) => (state.probes.length > 0 ? null : { text: "Tap the arena to take a reading", from: { x: 560, y: 340 }, to: { x: 560, y: 340 } }),
  pills: (state, level) => {
    const round = caseOf(level);
    return [`${state.guess.chargeNanocoulombs > 0 ? "+" : ""}${state.guess.chargeNanocoulombs} nC${round.knownCharge ? " (known)" : ""} at (${state.guess.xCm}, ${state.guess.yCm})${round.knownPosition ? " (known)" : ""}`];
  },
});

export const electricDetective3D: GameDefinition3D<DetectiveState> = {
  ...stage,
  available: (state, action) => !(caseOf(state.level).knownCharge && (action === "less" || action === "more")) && !(caseOf(state.level).knownPosition && action === "mark"),
};
