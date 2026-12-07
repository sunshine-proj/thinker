import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import { chartName } from "./chart";
import { BINS, chartOf, isotopePuzzle, puzzleOf, whereNow, type IsotopeState } from "./rules";

export const isotopePuzzle3D = fromStageRules(isotopePuzzle, {
  plane: "wall",
  hint: (state: IsotopeState) => (state.protons !== 1 || state.neutrons !== 0 ? null : { text: "Tap a bin to add particles", from: BINS.proton, to: BINS.proton }),
  pills: (state, level) => {
    const chart = chartOf(level);
    if (chart?.kind === "tune") return [chart.case.text(state.lab!.tune.values.value)];
    if (chart) {
      const at = whereNow(chart.walk.from, state.walk!.steps);
      return [`At ${chartName(at.protons, at.mass)}`, `Wanted ${chartName(chart.walk.to.protons, chart.walk.to.mass)}`];
    }
    const puzzle = puzzleOf(level);
    return [`Build ${puzzle.orders[Math.min(state.done, puzzle.orders.length - 1)]!.label}`];
  },
});
