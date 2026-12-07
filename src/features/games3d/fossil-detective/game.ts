import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import { CLOCKS } from "./decay";
import { GRAPH, caseOf, findNow, fossilDetective, type FossilState } from "./rules";

export const fossilDetective3D = fromStageRules(fossilDetective, {
  plane: "wall",
  hint: (state: FossilState) => (state.tries > 0 || state.tune.values.u !== 1 ? null : { text: "Drag the time marker", from: { x: 440, y: 300 }, to: { x: GRAPH.right - 100, y: 300 } }),
  pills: (state, level) => {
    const found = caseOf(level);
    return found ? [found.text(state.lab!.tune.values.value)] : [findNow(level, state).name, CLOCKS[state.clock]!.name];
  },
});
