import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import { BAY, SQUIRREL_WEIGHT, siteOf, treehouseBridges, type BridgeState } from "./rules";

export const treehouseBridges3D = fromStageRules(treehouseBridges, {
  plane: "wall",
  hint: (state: BridgeState) => (state.sticks.length > 0 || state.picked !== null || state.phase !== "building" ? null : { text: "Drag from peg to peg to tie a stick", from: { x: 180, y: 330 }, to: { x: 480, y: 330 } }),
  pills: (_state, level) => {
    const site = siteOf(level);
    return [`Gap ${site.bays * BAY} m`, `${site.squirrels} squirrel${site.squirrels > 1 ? "s" : ""}: ${(site.squirrels * SQUIRREL_WEIGHT).toFixed(1)} N`, "Blue = squeezed · red = stretched"];
  },
});
