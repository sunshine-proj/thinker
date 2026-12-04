import { createPlaneView, type Kit } from "../../../game-engine/play3d/three/plane";
import type { ViewOptions } from "../../../game-engine/play3d/types";
import { BOX, DOOR, KNOB, KELVIN_PER_KT, MAX_KT, MIN_KT, RADIUS, ROUNDS, UNIT_PX, mixing, sideCounts, sideKT, toStage, type MoshState } from "./rules";

function buildScene(kit: Kit, level: number) {
  const round = ROUNDS[level]!;
  const corner = toStage(0, round.ceiling);
  const right = toStage(BOX.width, 0).x;
  const frame = kit.paint("#e9f3ff");
  kit.rod(frame, 8).span(corner, { x: corner.x, y: BOX.floor });
  kit.rod(frame, 8).span({ x: right, y: corner.y }, { x: right, y: BOX.floor });
  kit.rod(frame, 8).span(corner, { x: right, y: corner.y });
  kit.place(kit.box(kit.own("#33407a", 0.85), right - corner.x, BOX.floor - corner.y, 6), (corner.x + right) / 2, (corner.y + BOX.floor) / 2, -30);
  const heater = kit.own("#5a8cff");
  kit.place(kit.box(heater, right - corner.x, 16, 60), (corner.x + right) / 2, BOX.floor + 8);
  const size = RADIUS * UNIT_PX;
  // Colour shows the colour team, or in speed rounds how fast each critter is: blue slow, orange fast.
  const slow = kit.dots("#5ab4ff", size, round.molecules);
  const warm = kit.dots("#c792ea", size, round.molecules);
  const fast = kit.dots("#ff9f43", size, round.molecules);
  const eyes = kit.dots("#ffffff", size * 0.38, round.molecules * 2);

  const lift = round.mode === "lift";
  const piston = kit.group();
  if (lift) {
    kit.box("#8fa3c8", right - corner.x - 6, 12, 60, piston).position.y = kit.u(6);
    const cake = kit.group(piston);
    cake.name = "cake";
    kit.box(round.cake > 20 ? "#7a4a1a" : "#ffc2d4", 80, 34, 50, cake).position.y = kit.u(29);
    kit.box("#ffffff", 80, 8, 52, cake).position.y = kit.u(48);
    kit.ball("#e2463b", 8, cake).position.y = kit.u(58);
    const shelf = toStage(BOX.width, round.shelf);
    kit.place(kit.box("#c98a3c", 130, 12, 60), shelf.x + 66, shelf.y + 6);
    kit.label("shelf", 18).at(shelf.x + 66, shelf.y + 34, 40);
  }
  const wall = toStage(BOX.width / 2, 0).x;
  const door = kit.rod("#ffd23f", 12);
  if (!lift) {
    kit.rod(frame, 10).span({ x: wall, y: BOX.floor }, toStage(BOX.width / 2, DOOR.low));
    kit.rod(frame, 10).span(toStage(BOX.width / 2, DOOR.high), { x: wall, y: corner.y });
  }
  const knobTrack = kit.group();
  const knob = kit.ball("#ffffff", 18);
  if (lift) kit.rod("#ff7a1a", 14, knobTrack).span({ x: KNOB.x, y: KNOB.y }, { x: KNOB.x + KNOB.width, y: KNOB.y }, 10);
  knob.visible = lift;
  const lines = [0, 1, 2].map((i) => {
    const line = kit.label("", 18);
    line.at(lift ? 130 : 815, (lift ? 130 : 140) + i * 42, 40);
    return line;
  });
  const host = kit.place(kit.critter("#ff7a1a", 34), 110, 440, 20);

  return ({ current: state }: { current: MoshState }) => {
    const fastest = Math.max(...state.molecules.map((molecule) => Math.hypot(molecule.vx, molecule.vy)), 1);
    const bySpeed = round.mode === "lift" || round.mode === "sort-speeds";
    const groups: { x: number; y: number }[][] = [[], [], []];
    const looks: { x: number; y: number }[] = [];
    for (const molecule of state.molecules) {
      const spot = toStage(molecule.x, molecule.y);
      const share = Math.hypot(molecule.vx, molecule.vy) / fastest;
      groups[bySpeed ? (share < 0.35 ? 0 : share < 0.65 ? 1 : 2) : molecule.kind === 1 ? 0 : 2]!.push(spot);
      for (const side of [-3, 3]) looks.push({ x: spot.x + side, y: spot.y - 2 });
    }
    slow.set(groups[0]!);
    warm.set(groups[1]!);
    fast.set(groups[2]!);
    eyes.set(looks, undefined, size);
    const heat = (state.floorKT - MIN_KT) / (MAX_KT - MIN_KT);
    heater.color.setRGB(0.1 + 0.8 * heat, 0.25 - 0.15 * heat, 0.9 - 0.85 * heat);
    if (state.piston) {
      kit.place(piston, (corner.x + right) / 2, toStage(0, state.piston.y).y);
      const cake = piston.getObjectByName("cake")!;
      // A delivered cake slides across onto the shelf.
      cake.position.set(state.delivered ? kit.u((right - corner.x) / 2 + 66) : 0, state.delivered ? kit.u(toStage(0, state.piston.y).y - toStage(0, round.shelf).y) : 0, 0);
      kit.place(knob, KNOB.x + KNOB.width * heat, KNOB.y, 26);
      lines[0]!.set(`heater ${Math.round(state.floorKT * KELVIN_PER_KT)} K`);
    } else {
      door.mesh.visible = !state.doorOpen;
      if (!state.doorOpen) door.span(toStage(BOX.width / 2, DOOR.low), toStage(BOX.width / 2, DOOR.high), 10);
      const counts = sideCounts(state.molecules);
      if (round.mode === "sort-speeds") {
        const sides = sideKT(state.molecules);
        lines[0]!.set(`left ${Math.round(sides.left * KELVIN_PER_KT)} K`);
        lines[1]!.set(`right ${Math.round(sides.right * KELVIN_PER_KT)} K`);
      } else if (round.mode === "mix" || round.mode === "sort-colours") {
        lines[0]!.set(`left: ${counts.left[0]} orange, ${counts.left[1]} blue`);
        lines[1]!.set(`right: ${counts.right[0]} orange, ${counts.right[1]} blue`);
        lines[2]!.set(`mixed ${Math.round(mixing(state.molecules) * 100)} %`);
      } else {
        lines[0]!.set(`left: ${counts.left[0]}`);
        lines[1]!.set(`right: ${counts.right[0]}`);
      }
    }
    host.scale.setScalar(state.squashCooldown > 0.5 ? 1.2 : 1);
  };
}

export const createMoshView = (options: ViewOptions) => createPlaneView<MoshState>(options, { plane: "wall", theme: "night", build: (kit, level) => buildScene(kit, level), events: (state) => state.events });
