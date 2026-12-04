import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import { calculatePulleyEffort } from "../../../physics/mechanics";
import { JOBS, PIP_MAX_PULL, PULLEY_EFFICIENCY, pulleyPals, type PulleyState } from "./rules";

export const pulleyPals3D = fromStageRules(pulleyPals, {
  plane: "wall",
  hint: (state: PulleyState) => (state.crate > 0 || state.lift > 0 ? null : { text: "Hold here to pull the rope", from: { x: 400, y: 300 }, to: { x: 400, y: 300 } }),
  pills: (state, level) => {
    const crate = JOBS[level]!.crates[state.crate];
    return [`Pip pulls up to ${PIP_MAX_PULL} N`, ...(crate ? [`This crate needs ${calculatePulleyEffort(crate.mass, state.segments, PULLEY_EFFICIENCY).toFixed(0)} N`] : []), `Rope pulled ${state.ropePulled.toFixed(1)} m`];
  },
});
