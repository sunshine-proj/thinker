import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import { knobSpot, poolOf, surfTheWave, type SurfState } from "./rules";

export const surfTheWave3D = fromStageRules(surfTheWave, {
  plane: "wall",
  hint: (state: SurfState) =>
    state.rides > 0 || state.dragging || state.amplitude !== 0.2 ? null : { text: "Drag the knob", from: knobSpot(state.amplitude, state.frequency), to: knobSpot(0.9, state.frequency) },
  pills: (_state: SurfState, level) => {
    const pool = poolOf(level);
    return pool.paddles === 1 ? [] : [`Extra path: surfer ${pool.surferPath} m${pool.swimmerPath === null ? "" : `, swimmers ${pool.swimmerPath} m`}`];
  },
});
