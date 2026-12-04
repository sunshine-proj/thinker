import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import { hotAirBalloonRace, windAt, type BalloonRaceState } from "./rules";

export const hotAirBalloonRace3D = fromStageRules(hotAirBalloonRace, {
  plane: "wall",
  hint: (state: BalloonRaceState) => (state.airborne ? null : { text: "Hold below the balloon to burn", from: { x: 330, y: 500 }, to: { x: 330, y: 500 } }),
  pills: (state) => [`${state.altitude.toFixed(0)} m up, ${state.climb >= 0 ? "▲" : "▼"} ${Math.abs(state.climb).toFixed(1)} m/s`, `Wind ${windAt(state.altitude).toFixed(1)} m/s`],
});
