import { createPlaneView, type Kit } from "../../../game-engine/play3d/three/plane";
import type { FrameView, ViewOptions } from "../../../game-engine/play3d/types";
import { chanceText, mazeMessage, mazeOf, passChance, type GhostMazeState } from "./rules";

const MIDDLE = 235;

function buildScene(kit: Kit, level: number) {
  const maze = mazeOf(level);
  const thickest = maze.particle === "muon" ? 0.1 : 1;
  const count = maze.fixedWalls.length + 1;
  const walls = Array.from({ length: count }, (_, index) => {
    const own = index === count - 1;
    const x = 270 + index * 140;
    const body = kit.box(own ? "#7950f2" : "#6b6f82", 100, 250, 60);
    const name = kit.label(own ? "" : `fixed ${maze.fixedWalls[index]} nm`, 15);
    name.at(x, 90, 40);
    return { x, body, name, own };
  });
  kit.critter("#e9f3ff", 20).position.copy(kit.pos(80, MIDDLE - 70, 10));
  kit.label(maze.particle === "muon" ? "muon ghosts (heavy)" : "electron ghosts", 16).at(110, MIDDLE - 108, 30);
  const wave = kit.dots("#63e6be", 3, 200);
  const crowd = Array.from({ length: 24 }, () => kit.critter("#e9f3ff", 11));
  const tally = kit.label("", 19);
  const chance = kit.label("", 16);
  const say = kit.caption(480, 400, 66, 17);
  const sparks = kit.bits();

  return ({ current: state, time, reducedMotion }: FrameView<GhostMazeState>) => {
    const width = state.tune.values.width;
    const all = [...maze.fixedWalls, width];
    walls.forEach((wall, index) => {
      const drawn = 6 + (all[index]! / thickest) * 64;
      wall.body.scale.x = drawn / 100;
      kit.place(wall.body, wall.x, MIDDLE, -20);
      if (wall.own) {
        wall.name.set(`yours ${width.toFixed(4)} nm`);
        wall.name.at(wall.x, 90, 40);
      }
    });
    // The ghost's wave: its height after each wall follows the chance of getting that far (not to scale after that).
    wave.set(Array.from({ length: 200 }, (_, i) => {
      const x = 110 + i * 3.4;
      const crossed = walls.filter((wall) => x > wall.x).length;
      const left = crossed === 0 ? 1 : passChance(level, width) ** (crossed / (count * 4));
      return { x, y: MIDDLE + 34 * left * Math.sin(x / 11 - (reducedMotion ? 0 : time * 5)) };
    }), undefined, 24);
    const arrived = state.arrived ?? 0;
    const shown = arrived === 0 ? 0 : Math.min(crowd.length, Math.ceil(arrived / 8));
    crowd.forEach((ghost, i) => {
      ghost.visible = i < shown && state.time - state.firedAt > i * 0.04;
      const bob = reducedMotion ? 0 : Math.sin(time * 3 + i) * 4;
      kit.place(ghost, 730 + (i % 4) * 46, 150 + Math.floor(i / 4) * 36 + bob, 10);
    });
    tally.set(state.arrived === null ? "No ghosts fired yet" : `${state.arrived} of 1000 arrived`);
    tally.at(800, 100, 40);
    chance.set(`each ghost: ${chanceText(passChance(level, width))}`);
    chance.at(800, 372, 40);
    say(mazeMessage(state, level));
    sparks(state.fx, 60);
  };
}

export const createMazeView = (options: ViewOptions) => createPlaneView<GhostMazeState>(options, { plane: "wall", theme: "night", build: (kit, level) => buildScene(kit, level), events: (state) => state.events });
