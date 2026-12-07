import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import type { GameDefinition3D } from "../../../game-engine/play3d/types";
import { basketballChallenge, caseOf, courtOf, stageX, stageY, type HoopState } from "./rules";

const stage = fromStageRules(basketballChallenge, {
  plane: "wall",
  hint: (state: HoopState) => (state.lab || state.shots > 0 || state.ball || state.tune.values.speed !== 7 || state.tune.values.angle !== 50 ? null : { text: "Drag to aim", from: { x: stageX(1), y: stageY(2.4) }, to: { x: stageX(3), y: stageY(2.4) } }),
  pills: (state, level) => {
    const found = caseOf(level);
    return found ? [found.text(state.lab!.tune.values.value)] : [`${state.tune.values.angle}° · ${state.tune.values.speed.toFixed(2)} m/s`, `${courtOf(level).distance} m`];
  },
});

export const basketballChallenge3D: GameDefinition3D<HoopState> = stage;
