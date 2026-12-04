import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import { SHOW_SECONDS, ballX, bobY, pendulumWaveShow, showLevelOf, type PendulumShowState } from "./rules";

const fraction = (value: number) => (value === 1 / 2 ? "½" : value === 1 / 4 ? "¼" : value === 1 / 3 ? "⅓" : "⅙");

export const pendulumWaveShow3D = fromStageRules(pendulumWaveShow, {
  plane: "wall",
  hint: (state: PendulumShowState) => (state.shows > 0 || state.running || state.swings.some((n, ball) => n !== showLevelOf(0).start[ball]) ? null : { text: "Drag a ball up or down", from: { x: ballX(0, 1), y: bobY(state.swings[1]!) }, to: { x: ballX(0, 1), y: bobY(state.swings[1]!) + 60 } }),
  pills: (state, level) => [`Picture at ${showLevelOf(level).moments.map(fraction).join(", ")}`, `${Math.round(state.showTime)} of ${SHOW_SECONDS} s`],
});
