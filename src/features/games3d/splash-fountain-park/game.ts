import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import { caseOf, parkOf, splashFountainPark, toStage, type ParkState } from "./rules";

export const splashFountainPark3D = fromStageRules(splashFountainPark, {
  plane: "wall",
  hint: (state: ParkState) => (state.tries > 0 || state.tank !== parkOf(0).startTank ? null : { text: "Drag the tank up", from: toStage(1, state.tank), to: toStage(1, state.tank + 3) }),
  pills: (state: ParkState, level) => {
    const found = caseOf(level);
    if (found) return [found.text(state.lab!.tune.values.value), "Drag up or down"];
    return [`Tank ${state.tank.toFixed(2)} m`, `Fountain ${state.selected + 1}: ${state.pipes[state.selected]}`];
  },
});
