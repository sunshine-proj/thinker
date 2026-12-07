import { createPlaneView, type Kit } from "../../../game-engine/play3d/three/plane";
import type { FrameView, ViewOptions } from "../../../game-engine/play3d/types";
import { BALLAST_MAX, SEA, depthY, diveOf, holdText, type SubState } from "./rules";

const COLOURS = ["#ff8fb1", "#ffd23f", "#3ed6a5", "#b9a7ff"];

function build(kit: Kit, level: number) {
  const dive = diveOf(level);
  kit.place(kit.box("#bfe9ff", 1500, 5, 60), 480, SEA.top - 12, -40);
  kit.place(kit.box("#d99a55", 1500, 60, 120), 480, depthY(level, dive.seabed) + 44, -40);
  if (dive.crushDepth < dive.seabed) {
    const y = depthY(level, dive.crushDepth);
    kit.dots("#ff6b6b", 3.5, 48).set(Array.from({ length: 48 }, (_, i) => ({ x: i * 20 + 10, y })), undefined, -10);
    kit.label(`crush depth ${dive.crushDepth} m`, 16, "#a4161a").at(130, y - 16, 20);
  }
  const creatures = dive.stations.map((station, index) => {
    const x = SEA.creatureX + index * 70;
    const y = depthY(level, station.depth);
    const creature = kit.critter(COLOURS[index % 4]!, 20);
    kit.place(creature, x, y, 0);
    kit.cone(COLOURS[index % 4]!, 10, 20, creature).position.x = kit.u(28);
    kit.label(`${station.creature} ${station.depth} m`, 17).at(x, y - 34, 20);
    return { creature, x, y };
  });
  const aim = kit.dots("#ffffff", 2.5, 30);
  const sub = kit.group();
  kit.ball("#f2c94c", 24, sub).scale.set(2.1, 1, 1.1);
  kit.box("#f2c94c", 26, 20, 18, sub).position.y = kit.u(28);
  kit.disc(kit.flat("#bfe9ff"), 9, sub).position.z = kit.u(28);
  const ballast = kit.box("#2e7fb8", 80, 8, 6, sub);
  ballast.position.set(0, -kit.u(10), kit.u(27));
  const depth = kit.label("", 18);
  const say = kit.caption(480, 444, 70, 16);

  return ({ current: state, time, reducedMotion }: FrameView<SubState>) => {
    const y = depthY(level, state.depth);
    kit.place(sub, SEA.subX, y, 10);
    ballast.scale.x = Math.max(0.01, state.ballast / BALLAST_MAX);
    depth.set(`${state.depth.toFixed(1)} m`);
    depth.at(SEA.subX - 110, y, 30);
    const target = dive.stations[state.station];
    aim.set(target ? Array.from({ length: 30 }, (_, i) => ({ x: SEA.subX + 60 + i * 8, y: depthY(level, target.depth) })) : [], undefined, -10);
    creatures.forEach((entry, index) => {
      entry.creature.visible = index >= state.station;
      kit.place(entry.creature, entry.x, entry.y + (reducedMotion ? 0 : Math.sin(time * 2 + index) * 3), 0);
    });
    say(holdText(state) ?? dive.goal);
  };
}

export const createSubmarineView = (options: ViewOptions) => createPlaneView<SubState>(options, { plane: "wall", theme: "deep", build, events: (state) => state.events });
