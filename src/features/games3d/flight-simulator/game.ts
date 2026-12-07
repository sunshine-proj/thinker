import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import { flightSimulator, type FlyState } from "./rules";

export const flightSimulator3D = fromStageRules(flightSimulator, {
  plane: "wall",
  hint: (state: FlyState) => (state.tune.values.throttle > 0 ? null : { text: "Drag across: engine on", from: { x: 360, y: 260 }, to: { x: 560, y: 260 } }),
  pills: (state: FlyState) => [`${Math.hypot(state.plane.vx, state.plane.vy).toFixed(0)} m/s`, `${state.plane.height.toFixed(0)} m up`, `Nose ${state.tune.values.pitch}°`],
});
