import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import { TOWNS, lightUpTheCity, type CityState } from "./rules";

export const lightUpTheCity3D = fromStageRules(lightUpTheCity, {
  plane: "wall",
  hint: (state: CityState) => (state.attempts > 0 || state.perStreet !== TOWNS[0]!.houses ? null : { text: "Drag along the houses", from: { x: 575, y: 130 }, to: { x: 365, y: 130 } }),
  pills: (state, level) => [`${TOWNS[level]!.volts} V · ${state.perStreet} to a street`],
});
