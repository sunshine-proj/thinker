import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import { THEATRE, puppetX, shadowFor, shadowPuppets, showOf, type PuppetState } from "./rules";

export const shadowPuppets3D = fromStageRules(shadowPuppets, {
  plane: "wall",
  hint: (state: PuppetState) => (state.shows > 0 || state.drag || state.distance !== 1.5 ? null : { text: "Drag the puppet", from: { x: puppetX(1.5), y: THEATRE.y }, to: { x: puppetX(0.7), y: THEATRE.y } }),
  pills: (state: PuppetState, level) => {
    const show = showOf(level);
    return [
      `Wanted ${show.shadowCm[0]}–${show.shadowCm[1]} cm${show.maxBlurCm === null ? "" : `, blur ≤ ${show.maxBlurCm}`}`,
      `Puppet ${state.distance.toFixed(2)} m from lamp`,
      `Lamp ${shadowFor(level, state.distance, state.lamp).lampCm.toFixed(1)} cm`,
    ];
  },
});
