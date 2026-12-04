import { createPlaneView, type Kit } from "../../../game-engine/play3d/three/plane";
import type { ViewOptions } from "../../../game-engine/play3d/types";
import { GEM_RADIUS, GUARD_RADIUS, PX_PER_CM, ROOM, isMaze, mazeOf, mirrorLength, mirrorsOf, toStage, traceMaze, vaultOf, type HeistState } from "./rules";

const BEAM_LIFT = 16;

function buildScene(kit: Kit, level: number) {
  const width = ROOM.width * PX_PER_CM;
  const depth = ROOM.height * PX_PER_CM;
  const middle = toStage({ x: ROOM.width / 2, y: ROOM.height / 2 });
  kit.place(kit.box(isMaze(level) ? "#20304f" : "#2b2350", width, depth, 20), middle.x, middle.y, -10);
  const lines = kit.flat("#ffffff", 0.07);
  for (let x = 10; x < ROOM.width; x += 10) kit.place(kit.box(lines, 2, depth, 1), toStage({ x, y: 0 }).x, middle.y, 1);
  for (let y = 10; y < ROOM.height; y += 10) kit.place(kit.box(lines, width, 2, 1), middle.x, toStage({ x: 0, y }).y, 1);
  for (const side of [-1, 1]) {
    kit.place(kit.box("#8b7bc8", width + 24, 12, 34), middle.x, middle.y + side * (depth / 2 + 6), 8);
    kit.place(kit.box("#8b7bc8", 12, depth, 34), middle.x + side * (width / 2 + 6), middle.y, 8);
  }

  const maze = isMaze(level) ? mazeOf(level) : null;
  const vault = maze ? null : vaultOf(level);
  const source = toStage(maze ? maze.source : vault!.laser);
  const heading = maze ? Math.atan2(maze.direction.y, maze.direction.x) : 0;
  const laser = kit.group();
  kit.box("#c92a2a", 30, 20, 24, laser);
  kit.box("#ffd23f", 8, 9, 10, laser).position.set(kit.u(17), kit.u(4), 0);
  kit.place(laser, source.x, source.y, 12);
  kit.turn(laser, -heading);

  const target = toStage(maze ? maze.target.center : vault!.gem);
  const gem = kit.group();
  if (maze) {
    const radius = Math.max(12, maze.target.radius * PX_PER_CM);
    kit.ring(kit.flat("#ffa94d"), radius, 3, gem).position.y = kit.u(BEAM_LIFT);
    kit.can(kit.own("#ffa94d", 0.35), radius, 6, gem);
  } else {
    const size = GEM_RADIUS * PX_PER_CM;
    kit.cone("#63e6be", size, size, gem).position.y = kit.u(size * 1.5);
    const below = kit.cone("#38d9a9", size, size, gem);
    below.rotation.x = Math.PI;
    below.position.y = kit.u(size * 0.5);
  }
  kit.place(gem, target.x, target.y, 0);
  kit.label(maze ? "target" : "gem", 24).at(target.x, target.y - 34, 40);

  for (const element of maze?.extras ?? []) {
    if (element.kind === "mirror") {
      kit.rod("#adb5bd", 9).span(toStage(element.start), toStage(element.end), BEAM_LIFT);
    } else if (element.kind === "block") {
      const a = toStage(element.min);
      const b = toStage(element.max);
      const glass = kit.place(kit.box(kit.own("#a5d8ff", 0.38), b.x - a.x, a.y - b.y, 30), (a.x + b.x) / 2, (a.y + b.y) / 2, 15);
      glass.castShadow = false;
      kit.label("glass n = 1.5", 21).at((a.x + b.x) / 2, (a.y + b.y) / 2, 44);
    }
  }

  const guards = (vault?.guards ?? []).map((guard) => {
    const at = toStage(guard);
    const material = kit.own("#5c7cfa");
    kit.place(kit.ring(kit.flat("#ff8787", 0.7), GUARD_RADIUS * PX_PER_CM, 1.5), at.x, at.y, 3);
    const body = kit.group();
    kit.can(material, 16, 24, body).position.y = kit.u(12);
    const head = kit.critter("#ffc9a3", 12, body);
    head.position.y = kit.u(34);
    kit.can("#1d2440", 13, 6, body).position.y = kit.u(46);
    kit.place(body, at.x, at.y, 0);
    return { material, body };
  });

  const length = mirrorLength(level) * PX_PER_CM;
  const mirrors = mirrorsOf(level).map((mirror, index) => {
    const at = toStage(mirror);
    const holder = kit.group();
    kit.box("#e9ecef", length, 5, 30, holder).position.y = kit.u(15);
    kit.box("#495057", length, 5, 30, holder).position.set(0, kit.u(15), kit.u(5));
    kit.place(holder, at.x, at.y, 0);
    kit.label(String(index + 1), 24).at(at.x + 24, at.y + 24, 38);
    return { at, holder };
  });
  const picked = kit.ring(kit.flat("#ffd23f"), length / 2 + 9, 2.5);
  const beam = Array.from({ length: 24 }, () => kit.rod(kit.flat("#ff4d4d"), 5));
  const bits = kit.bits();

  return ({ current: state, time, reducedMotion }: { current: HeistState; time: number; reducedMotion: boolean }) => {
    mirrors.forEach(({ holder }, index) => kit.turn(holder, -(state.angles[index]! * Math.PI) / 180));
    const chosen = mirrors[state.selected]!.at;
    kit.place(picked, chosen.x, chosen.y, 5);
    // A maze shows the beam as it is; a vault shows the last shot, or just the laser's first few centimetres.
    const trace = maze ? traceMaze(level, state.angles) : (state.last?.trace ?? null);
    const points = trace ? trace.points.map(toStage) : [source, { x: source.x + 45 * Math.cos(heading), y: source.y - 45 * Math.sin(heading) }];
    beam.forEach((piece, index) => {
      piece.mesh.visible = index < points.length - 1;
      if (piece.mesh.visible) piece.span(points[index]!, points[index + 1]!, BEAM_LIFT);
    });
    gem.rotation.y = reducedMotion || maze ? 0 : time * 1.5;
    guards.forEach(({ material, body }, index) => {
      const alarmed = state.last?.spotted === index;
      material.color.set(alarmed ? "#e03131" : "#5c7cfa");
      body.position.y = alarmed && !reducedMotion ? kit.u(Math.abs(Math.sin(time * 9)) * 16) : 0;
    });
    bits(state.fx, 40);
  };
}

export const createHeistView = (options: ViewOptions) => createPlaneView<HeistState>(options, { plane: "floor", theme: "night", build: (kit, level) => buildScene(kit, level), events: (state) => state.events });
