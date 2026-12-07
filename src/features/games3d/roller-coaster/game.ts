import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import type { GameDefinition3D } from "../../../game-engine/play3d/types";
import { FLOOR_Y, HILL_X, PX_PER_M, canAdjust, caseOf, coasterOf, rollerCoaster, type CoasterState } from "./rules";

const top = (height: number) => ({ x: HILL_X, y: FLOOR_Y - height * PX_PER_M });

const stage = fromStageRules(rollerCoaster, {
  plane: "wall",
  hint: (state: CoasterState) => (state.level === 0 && state.phase === "building" && state.height === coasterOf(0).height ? { text: "Drag the hill higher", from: top(18), to: top(26) } : null),
  pills: (state, level) => {
    const found = caseOf(level);
    if (found) return [found.text(state.lab!.tune.values.value)];
    const coaster = coasterOf(level);
    return [`Top ≥ ${coaster.minimumTopG} g · bottom ≤ ${coaster.maximumBottomG} g`, coaster.friction ? `Friction μ = ${coaster.friction} over ${coaster.frictionPath} m` : "No friction"];
  },
});

export const rollerCoaster3D: GameDefinition3D<CoasterState> = {
  ...stage,
  available: (state, action) => (state.lab ? action === "go" : state.phase === "building" && (action === "go" || canAdjust(state.level, action === "up" || action === "down" ? "height" : "radius"))),
};
