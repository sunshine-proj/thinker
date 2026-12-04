import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import type { GameDefinition3D } from "../../../game-engine/play3d/types";
import { PUFF_IMPULSE, canPush, rinkOf, spaceHockey, toStage, type HockeyState } from "./rules";

const stage = fromStageRules(spaceHockey, {
  plane: "floor",
  hint: (state: HockeyState) => (state.time > 0 && (state.vx !== 0 || state.vy !== 0 || state.pushes > 0) ? null : state.sled ? null : { text: "Tap ahead of the puck to puff it", from: toStage(5, 6), to: toStage(5, 6) }),
  pills: (state, level) => [`Speed ${Math.hypot(state.vx, state.vy).toFixed(2)} m/s`, `Puff: ${(PUFF_IMPULSE / rinkOf(level).massKg).toFixed(2)} m/s`],
});

export const spaceHockey3D: GameDefinition3D<HockeyState> = { ...stage, available: (state, action) => action !== "push" || canPush(state) };
