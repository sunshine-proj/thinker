import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import type { GameDefinition3D } from "../../../game-engine/play3d/types";
import { HILLS, bikeDownhill, caseOf, hillLength, snowOf, type BikeState } from "./rules";

const stage = fromStageRules(bikeDownhill, {
  plane: "wall",
  hint: (state: BikeState) => (state.level === 0 && state.time === 0 ? { text: "Hold here to pedal", from: { x: 720, y: 300 }, to: { x: 720, y: 300 } } : null),
  pills: (state, level) => {
    const found = caseOf(level);
    if (found) return [found.text(state.lab!.tune.values.value)];
    if (snowOf(level)) return [snowOf(level)!.kind === "slip" ? "Tilt until it slips" : "Zone: 30 m along the flat"];
    const hill = HILLS[level]!;
    return [`${state.distance.toFixed(0)} of ${hillLength(hill)} m`, `${state.time.toFixed(1)} of ${hill.timeLimit} s`];
  },
});

const SNOW_ACTIONS = ["lower", "higher", "release"];
const ROAD_ACTIONS = ["lower", "higher", "brake", "pedal"];
export const bikeDownhill3D: GameDefinition3D<BikeState> = {
  ...stage,
  available: (state, action) => (state.lab ? action === "release" : snowOf(state.level) ? !state.released && SNOW_ACTIONS.includes(action) : ROAD_ACTIONS.includes(action)),
};
