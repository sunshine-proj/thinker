import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import { BASE, baseClock, beaconAt, blackHoleCourier, clockLag, courierLevelOf, observationOf, toStage, type CourierState } from "./rules";

const base = fromStageRules(blackHoleCourier, {
  plane: "wall",
  hint: (state: CourierState) => {
    if (state.time > 6 || state.fuelUsed > 0) return null;
    const spot = beaconAt(courierLevelOf(0).beacons[0]!, 0);
    return { text: "Hold where you want to push", from: toStage(BASE.x + 26, BASE.y), to: toStage(spot.x, spot.y) };
  },
  pills: (state: CourierState, level) => {
    const observation = observationOf(level);
    if (observation) return [observation.kind === "horizon" ? "Drag up or down, then test" : "Drag left or right, then test"];
    const entry = courierLevelOf(level);
    return [`Base clock ${baseClock(state.time).toFixed(0)} of ${entry.deadline} s`, `You're ${clockLag(state).toFixed(1)} s younger${entry.younger ? ` (need ${entry.younger})` : ""}`];
  },
});

export const blackHoleCourier3D: typeof base = {
  ...base,
  // Only the observatory levels have something to press; flying is holding a finger or the arrows.
  available: (state, actionId) => actionId !== "test" || state.observatory !== null,
};
