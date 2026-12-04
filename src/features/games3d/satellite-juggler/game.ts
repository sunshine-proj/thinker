import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import { arrowTip, jugglerLevelOf, satelliteJuggler, stationAt, toStage, type JugglerState } from "./rules";

export const satelliteJuggler3D = fromStageRules(satelliteJuggler, {
  plane: "wall",
  hint: (state: JugglerState) => {
    if (state.launches > 0 || state.aiming) return null;
    const station = stationAt(state.time);
    return { text: "Drag out the arrow, then let go", from: toStage(station.x, station.y), to: arrowTip(state.time, { angle: 0, speed: 55 }) };
  },
  pills: (state: JugglerState, level) => {
    const entry = jugglerLevelOf(level);
    if (state.earth) {
      const { setting } = state.earth;
      return [entry.mission!.altitude.fixed ? "Drag up or down" : "Drag up or down, left or right", `${setting.altitudeKm} km up`, `${setting.speedKmPerSecond.toFixed(2)} km/s`];
    }
    return [`${entry.satellites - state.launches} satellites left`];
  },
});
