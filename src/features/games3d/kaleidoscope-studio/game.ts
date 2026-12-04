import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import type { GameDefinition3D } from "../../../game-engine/play3d/types";
import { curvedImage } from "./mirrors";
import { angleOf, copiesOf, kaleidoscopeStudio, protractorSpot, roomOf, type KaleidoscopeState } from "./rules";

const stage = fromStageRules(kaleidoscopeStudio, {
  plane: "wall",
  hint: (state: KaleidoscopeState) => (state.events.length > 0 || state.mode ? null : { text: "Drag the yellow handle", from: protractorSpot(angleOf(state)), to: protractorSpot(angleOf(state) - 30) }),
  pills: (state: KaleidoscopeState, level) => {
    if (!state.room) return [`${angleOf(state)}° apart`, `${copiesOf(state)} copies`];
    const room = roomOf(level);
    if (room.kind === "plane") return [`Mirror ${state.room.height.toFixed(2)} m`, `Lower edge ${state.room.bottom.toFixed(2)} m`];
    const image = curvedImage(room.kind, state.room);
    return [`Radius ${state.room.radius.toFixed(2)} m`, `${room.kind === "concave" ? "Face" : "Car"} at ${state.room.distance.toFixed(2)} m`, image.magnification === null ? "No picture" : `Picture ×${image.magnification.toFixed(2)}`];
  },
});

export const kaleidoscopeStudio3D: GameDefinition3D<KaleidoscopeState> = {
  ...stage,
  // The mirror room is set by dragging; the Narrower and Wider buttons belong to the kaleidoscope.
  available: (state, action) => !state.room || (action !== "narrower" && action !== "wider"),
};
