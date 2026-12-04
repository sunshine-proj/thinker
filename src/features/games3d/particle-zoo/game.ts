import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import { RING, caseOf, particleZoo, zooLevelOf, type ZooState } from "./rules";

const base = fromStageRules(particleZoo, {
  plane: "wall",
  hint: (state: ZooState) => (state.time > 12 || state.grip || state.smashes > 0 ? null : { text: "Drag up on the collider", from: { x: RING.x, y: RING.y + 50 }, to: { x: RING.x, y: RING.y - 70 } }),
  pills: (state: ZooState, level) => {
    const found = caseOf(level);
    if (found) return [found.drag];
    return [`${state.energy.toFixed(2)} GeV per smash`, `Power left ${Math.max(0, zooLevelOf(level).power - state.powerUsed).toFixed(1)} GeV`];
  },
});

export const particleZoo3D: typeof base = {
  ...base,
  available: (state, actionId) => (actionId === "combine" ? !state.detective && state.bowl.length > 0 : true),
  actionLabel: (state, actionId) => (state.detective && actionId === "smash" ? "Identify!" : null),
};
