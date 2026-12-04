import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import type { GameDefinition3D } from "../../../game-engine/play3d/types";
import { INSULATORS, TILES, drinkOf, iceCreamRescue, isDrink, type IceCreamState } from "./rules";

const stage = fromStageRules(iceCreamRescue, {
  plane: "wall",
  hint: (state: IceCreamState) => (state.running || state.material > 0 ? null : { text: "Tap an insulation", from: TILES[0]!, to: TILES[3]! }),
  pills: (state, level) => (isDrink(level) ? [drinkOf(level).control.kind === "ice" ? `${state.setting} g of ice` : `water ${state.setting} °C`] : [`${INSULATORS[state.material]!.name}, ${state.setting} cm`]),
});

export const iceCreamRescue3D: GameDefinition3D<IceCreamState> = {
  ...stage,
  available: (state, action) => !state.running && (!action.startsWith("material") || !isDrink(state.level)),
};
