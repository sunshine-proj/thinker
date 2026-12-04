import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import { BOUTS, RIMS, SIZES, spinningTopArena, type ArenaState } from "./rules";

export const spinningTopArena3D = fromStageRules(spinningTopArena, {
  plane: "floor",
  hint: (state: ArenaState) => (state.phase !== "design" ? null : { text: "Hold on the arena to pull the cord", from: { x: 480, y: 190 }, to: { x: 480, y: 190 } }),
  pills: (state, level) => [`Arena: ${BOUTS[level]!.surface.name}`, `${RIMS[state.rim]!.name} rim, ${SIZES[state.size]!.name.toLowerCase()} top`, ...(state.phase === "duel" ? ["Time runs ×6 faster"] : [])],
});
