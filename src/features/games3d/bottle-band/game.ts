import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import { bottleBand, jarX, waterY, type BandState } from "./rules";

const base = fromStageRules(bottleBand, {
  plane: "wall",
  hint: (state: BandState) => {
    if (state.string || state.time > 8 || state.water[0] !== 2) return null;
    const x = jarX(0, 0);
    return { text: "Drag the water up", from: { x, y: waterY(2) }, to: { x, y: waterY(12) } };
  },
  pills: (state: BandState) => {
    if (!state.string) return ["Pour, listen, then check"];
    const kind = state.string.kind;
    return [kind === "tune" ? "Drag up or down to turn the peg" : kind === "fret" ? "Drag your finger along the string" : "Drag your fingertip, then listen"];
  },
});

export const bottleBand3D: typeof base = {
  ...base,
  // On the string levels, checking is plucking the string for the judge.
  actionLabel: (state, actionId) => (state.string && actionId === "check" ? "Pluck" : null),
};
