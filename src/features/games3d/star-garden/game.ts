import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import { formatYears, gardenLevelOf, plotSpot, seedSpot, starGarden, telescopeOf, type GardenState } from "./rules";

const base = fromStageRules(starGarden, {
  plane: "wall",
  hint: (state: GardenState) =>
    state.time > 14 || state.carrying !== null || state.plots.some((mass) => mass !== null) ? null : { text: "Drag a seed to a plot", from: seedSpot(0, 1), to: plotSpot(0, 0) },
  pills: (state: GardenState, level) => {
    const telescope = telescopeOf(level);
    if (telescope) return [telescope.kind === "luminosity" ? "Drag up or down" : "Drag left or right"];
    if (state.phase === "growing") return [`Clock: ${formatYears(10 ** state.logYears)}`, "Hold to speed up"];
    return [`Photo at ${formatYears(gardenLevelOf(level).photoYears)}`];
  },
});

export const starGarden3D: typeof base = {
  ...base,
  actionLabel: (state, actionId) => (state.scope && actionId === "grow" ? "Point telescope" : null),
};
