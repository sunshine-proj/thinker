import { createPlaneView, type Kit } from "../../../game-engine/play3d/three/plane";
import type { FrameView, ViewOptions } from "../../../game-engine/play3d/types";
import type { ShieldMaterialId } from "../../../physics/nuclear";
import { PLANTS_X, SHIELDS, SHIELD_ORDER, SLOTS_PER_LANE, SLOT_X, SOURCES, SOURCE_X, TRAY, alphaFizzle, greenhouseOf, laneY, stockLeft, type GoalieState } from "./rules";

const RAY_COLOURS = Object.freeze({ alpha: "#ff6b5a", beta: "#2f7fff", gamma: "#7ad11f" });
const SHIELD_COLOURS: Readonly<Record<ShieldMaterialId, string>> = Object.freeze({ paper: "#fff6d8", aluminium: "#aab6cc", lead: "#4a5168" });
const THICKNESS: Readonly<Record<ShieldMaterialId, number>> = Object.freeze({ paper: 6, aluminium: 13, lead: 28 });
const MOST_RAYS = 40;

function build(kit: Kit, level: number) {
  const house = greenhouseOf(level);
  // A plain sky behind the lanes, so that the scenery does not show through them.
  kit.place(kit.box(kit.flat("#cfeaff"), 1600, 1000, 10), 480, 270, -90);
  kit.ground(490, "#7fd0a0", 40, 0);
  kit.place(kit.box(kit.flat("#e9f6ff", 0.75), 84, 410, 20), PLANTS_X + 40, 275, -20);
  const lanes = house.lanes.map((lane, index) => {
    const y = laneY(house, index);
    kit.place(kit.box(kit.flat("#1d2440", 0.14), PLANTS_X - SOURCE_X, 52, 4), (SOURCE_X + PLANTS_X) / 2, y, -14);
    kit.place(kit.box("#3a3f5c", 62, 44, 30), SOURCE_X - 8, y, 0);
    for (let i = 0; i < 3; i += 1) {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / 3;
      kit.place(kit.disc(kit.flat("#ffd23f"), 6), SOURCE_X - 8 + Math.cos(a) * 11, y + Math.sin(a) * 11, 18);
    }
    kit.label(`${SOURCES[lane.source].ray.kind} · ${SOURCES[lane.source].name} · ${lane.distance} cm`, 13).at((SOURCE_X + PLANTS_X) / 2 - 20, y - 36, 30);
    const fizzle = alphaFizzle(lane);
    if (fizzle !== null) {
      const x = SOURCE_X + 30 + fizzle * (PLANTS_X - SOURCE_X - 30);
      kit.dots(RAY_COLOURS.alpha, 3, 7).set(Array.from({ length: 7 }, (_, i) => ({ x, y: y - 21 + i * 7 })));
    }
    const slots = SLOT_X.slice(0, SLOTS_PER_LANE).map((x) => {
      kit.place(kit.box(kit.flat("#1d2440", 0.2), 22, 46, 4), x, y, -8);
      const shields = new Map(SHIELD_ORDER.map((id) => [id, kit.box(SHIELD_COLOURS[id], THICKNESS[id], 50, 34)]));
      for (const mesh of shields.values()) kit.place(mesh, x, y, 4);
      return shields;
    });
    // A potted tomato at the end of each lane.
    kit.place(kit.box("#c96a3c", 30, 22, 24), PLANTS_X + 40, y + 15, 0);
    const leaves = [kit.ball("#3ed65a", 11), kit.ball("#3ed65a", 11)];
    leaves.forEach((leaf, i) => kit.place(leaf, PLANTS_X + 31 + i * 18, y - 3, 4));
    kit.place(kit.ball("#ff4d4d", 7), PLANTS_X + 40, y - 12, 14);
    const glow = kit.ring(kit.flat("#ffd23f"), 34, 4);
    kit.place(glow, SOURCE_X - 8, y, 18);
    return { y, kind: SOURCES[lane.source].ray.kind, slots, leaves, glow };
  });
  const rays = Array.from({ length: MOST_RAYS }, () => ({ ball: kit.ball(RAY_COLOURS.alpha, 7), wave: kit.dots(RAY_COLOURS.gamma, 2.5, 10) }));
  const tray = SHIELD_ORDER.map((id, i) => {
    const y = TRAY.y0 + i * TRAY.step;
    const card = kit.box(kit.flat("#ffffff"), 208, 64, 6);
    kit.place(card, TRAY.x, y, -6);
    kit.place(kit.box(SHIELD_COLOURS[id], 22, 42, 16), TRAY.x - 86, y, 4);
    kit.label(SHIELDS[id].label.replace(/ \(.*/, ""), 15).at(TRAY.x + 12, y - 12, 12);
    const left = kit.label("", 13);
    left.at(TRAY.x + 12, y + 14, 12);
    return { id, card, left };
  });
  const dragged = new Map(SHIELD_ORDER.map((id) => [id, kit.box(SHIELD_COLOURS[id], THICKNESS[id], 50, 20)]));
  const leavesLabel = kit.label("", 15);
  leavesLabel.at(PLANTS_X + 40, 464, 30);
  const sparks = kit.bits();
  const picked = kit.flat("#ffd23f");
  const plain = kit.flat("#ffffff");

  return ({ current: state }: FrameView<GoalieState>) => {
    const left = Math.max(0, house.leaves - state.hits);
    lanes.forEach((lane, index) => {
      lane.slots.forEach((shields, slot) => {
        for (const [id, mesh] of shields) mesh.visible = state.shields[index]![slot] === id;
      });
      for (const leaf of lane.leaves) leaf.material = kit.paint(left > 0 ? "#3ed65a" : "#a08a4a");
      lane.glow.visible = index === state.lane && state.phase !== "over";
    });
    rays.forEach((drawn, i) => {
      const ray = state.rays[i];
      const lane = ray && lanes[ray.lane];
      drawn.ball.visible = !!lane && lane.kind !== "gamma";
      drawn.wave.set(lane && lane.kind === "gamma" ? Array.from({ length: 10 }, (_, k) => ({ x: ray.x - 30 + k * 3.3, y: lane.y + Math.sin(k * 1.6) * 6 })) : [], undefined, 20);
      if (!lane || lane.kind === "gamma") return;
      drawn.ball.material = kit.paint(RAY_COLOURS[lane.kind]);
      drawn.ball.scale.setScalar(lane.kind === "alpha" ? 1 : 0.6);
      kit.place(drawn.ball, ray.x, lane.y, 20);
    });
    for (const entry of tray) {
      entry.card.material = entry.id === state.selected ? picked : plain;
      entry.left.set(`${stockLeft(state, level, entry.id)} left · key ${SHIELD_ORDER.indexOf(entry.id) + 1}`);
    }
    for (const [id, mesh] of dragged) {
      mesh.visible = state.ghost !== null && id === state.selected;
      if (mesh.visible) kit.place(mesh, state.ghost!.x, state.ghost!.y, 40);
    }
    leavesLabel.set(`Leaves ${left} of ${house.leaves}`);
    sparks(state.fx, 30);
  };
}

export const createRadiationView = (options: ViewOptions) => createPlaneView<GoalieState>(options, { plane: "wall", theme: "day", build, events: (state) => state.events });
