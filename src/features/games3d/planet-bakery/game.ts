import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import { massRange, planetBakery, recipeOf, type BakeryState } from "./rules";

export const planetBakery3D = fromStageRules(planetBakery, {
  plane: "wall",
  hint: (state: BakeryState) => (state.time > 12 || state.grip || state.bakes > 0 || state.mass !== 1 || state.radius !== 1 ? null : { text: "Drag up or down for mass", from: { x: 380, y: 330 }, to: { x: 380, y: 210 } }),
  pills: (_state: BakeryState, level) => {
    const recipe = recipeOf(level);
    return [massRange(recipe).minimum === massRange(recipe).maximum ? "Left or right: size" : "Up or down: mass · across: size"];
  },
});
