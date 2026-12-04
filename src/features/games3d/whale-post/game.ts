import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import { SLIDER, deliveryOf, sliderX, whalePost, type WhaleState } from "./rules";

export const whalePost3D = fromStageRules(whalePost, {
  plane: "wall",
  hint: (state: WhaleState) =>
    state.songs > 0 || state.dragging ? null : { text: "Drag the note", from: { x: sliderX(state.pitch), y: SLIDER.y }, to: { x: sliderX(state.pitch) - 150, y: SLIDER.y } },
  pills: (_state: WhaleState, level) => {
    const delivery = deliveryOf(level);
    return [`To the ${delivery.friend}: ${delivery.distance >= 10_000 ? `${delivery.distance / 1000} km` : `${delivery.distance} m`}`, ...(delivery.deadline ? [`Under ${delivery.deadline} s`] : [])];
  },
});
