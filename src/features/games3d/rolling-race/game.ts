import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import { laneSpot, lanesOf, raceOf, rollingRace, type RaceState } from "./rules";

export const rollingRace3D = fromStageRules(rollingRace, {
  plane: "wall",
  hint: (state: RaceState) => {
    if (state.level !== 0 || state.phase !== "setting" || state.value > 0) return null;
    const lanes = lanesOf(0, 0);
    return { text: "Drag your hoop down the ramp", from: laneSpot(0, lanes, 1, 0), to: laneSpot(0, lanes, 1, 0.6) };
  },
  pills: (_state, level) => {
    const { spec } = raceOf(level);
    return spec.kind === "skater" ? [`Music box ${spec.targetSpin} rev/s`] : spec.kind === "pace" ? [`${spec.length} m in ${spec.seconds} s`] : [`Ramps ${spec.length} m`];
  },
});
