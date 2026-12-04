import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import type { GameDefinition3D } from "../../../game-engine/play3d/types";
import { calculateDynamoCurrent } from "../../../physics/electromagnetism";
import { DYNAMO, dynamoDisco, loadOf, stationOf, voltageOf, type DiscoState } from "./rules";

const stage = fromStageRules(dynamoDisco, {
  plane: "wall",
  hint: (state: DiscoState) => (state.strokes > 0 || state.plant ? null : { text: "Tap the bike to pedal", from: { x: 235, y: 340 }, to: { x: 235, y: 340 } }),
  pills: (state, level) => {
    const station = stationOf(level);
    return station ? [`Town wants ${station.targetWatts} W`] : [`${voltageOf(state).toFixed(1)} V · ${calculateDynamoCurrent(DYNAMO, state.spin, loadOf(state.on)).toFixed(2)} A`];
  },
});

const STATION_ACTIONS = ["slower", "faster", "coil", "run"];
export const dynamoDisco3D: GameDefinition3D<DiscoState> = {
  ...stage,
  available: (state, action) => (state.plant ? STATION_ACTIONS.includes(action) && !(action === "coil" && state.plant.choices < 2) : !STATION_ACTIONS.includes(action)),
};
