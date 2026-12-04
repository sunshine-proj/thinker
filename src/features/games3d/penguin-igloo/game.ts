import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import type { GameDefinition3D } from "../../../game-engine/play3d/types";
import { WRAPS } from "./cooker";
import { NIGHTS, handles, iglooFacts, isMeal, mealOf, penguinIgloo, type IglooState } from "./rules";

const stage = fromStageRules(penguinIgloo, {
  plane: "wall",
  hint: (state: IglooState) => {
    const [size] = handles(state);
    return state.running || state.design.radius !== 1.5 || !size ? null : { text: "Drag the dome smaller", from: size, to: { x: size.x + 80, y: size.y } };
  },
  pills: (state, level) => {
    if (isMeal(level)) return [`Dish ${state.cooker.diameter.toFixed(2)} m at ${state.cooker.tilt}°`, ...(mealOf(level).lagging ? [`Wrap ${WRAPS.indexOf(state.cooker.loss) + 1} of ${WRAPS.length}`] : [])];
    const facts = iglooFacts(level, state.design);
    return [`Radius ${state.design.radius.toFixed(2)} m, walls ${state.design.wallCm} cm`, `Floor ${facts.floor.toFixed(1)} m² (need ${NIGHTS[level]!.penguins * 0.5})`];
  },
});

export const penguinIgloo3D: GameDefinition3D<IglooState> = { ...stage, available: (state) => !state.running };
