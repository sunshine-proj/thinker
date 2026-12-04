import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import { createMaze, ghostParticleMaze, mazeOf, type GhostMazeState } from "./rules";

export const ghostParticleMaze3D = fromStageRules(ghostParticleMaze, {
  plane: "wall",
  hint: (state: GhostMazeState) => (state.time > 12 || state.tune.grip || state.runs > 0 || state.tune.values.width !== createMaze(0).tune.values.width ? null : { text: "Drag to thin the wall", from: { x: 400, y: 230 }, to: { x: 280, y: 230 } }),
  pills: (state: GhostMazeState, level) => [`Your wall: ${state.tune.values.width.toFixed(4)} nm`, `Want ${mazeOf(level).arrive[0]}–${mazeOf(level).arrive[1]}`],
});
