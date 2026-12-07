import { createPlaneView, type Kit } from "../../../game-engine/play3d/three/plane";
import type { FrameView, ViewOptions } from "../../../game-engine/play3d/types";
import { calculateSubmergedFraction, floats } from "../../../physics/fluids";
import type { FloatCase } from "./floating";
import { hullCondition } from "./hulls";
import { CRATES, CRATE_SPOTS, DECK, caseOf, nextItem, voyageOf, type PirateState } from "./rules";

const SCALE = DECK.pixelsPerMetre;
const sizeOf = (tonnes: number) => Math.cbrt(tonnes) * 0.36 * SCALE;
const water = (kit: Kit) => {
  // An opaque sea behind the see-through water keeps the distant hills from showing below the waterline.
  kit.place(kit.box(kit.flat("#4f93c4"), 1600, 600, 10), 480, DECK.waterY + 300, -90);
  kit.place(kit.box(kit.own("#2e7fb8", 0.55), 1500, 260, 150), 480, DECK.waterY + 130, 0);
};

function buildShip(kit: Kit, level: number) {
  const voyage = voyageOf(level);
  const hull = voyage.hull;
  const { beam, depth } = hull;
  const ship = kit.group();
  // The group turns about the middle of the hull; children are placed relative to it, up positive.
  const part = (colour: string, w: number, h: number, d: number, x: number, up: number, z = 0) => {
    const made = kit.box(colour, w, h, d, ship);
    made.position.set(kit.u(x), kit.u(up), kit.u(z));
    return made;
  };
  part("#8b4f2c", beam * SCALE, depth * SCALE, 80, 0, 0);
  part("#c98a3c", beam * SCALE + 24, 10, 90, 0, (depth * SCALE) / 2);
  if (voyage.cargo) {
    part("#5b3a2a", 9, 170, 9, 0, (depth * SCALE) / 2 + 85, -46);
    part("#f8f9fa", 110, 80, 5, 62, (depth * SCALE) / 2 + 120, -48);
  }
  const cargo = Array.from({ length: 28 }, () => {
    const material = kit.own("#ffffff");
    return { mesh: kit.box(material, 100, 100, 100, ship), material };
  });
  const ghost = kit.box(kit.own("#ffffff", 0.45), 100, 100, 100, ship);
  water(kit);
  const piles = voyage.cargo
    ? []
    : CRATES.map((crate, index) => {
        const spot = CRATE_SPOTS[index]!;
        kit.place(kit.box(crate.colour, 40 + index * 10, 40 + index * 10, 30), spot.x, spot.y - 6, 90);
        kit.label(`${crate.tonnes} t`, 17).at(spot.x, spot.y + 36, 110);
        const ring = kit.ring(kit.flat("#ffd23f"), 40, 4);
        kit.place(ring, spot.x, spot.y - 6, 106);
        return ring;
      });
  const lean = kit.label("", 22);
  lean.at(DECK.x, 92, 40);
  const say = kit.caption(DECK.x, 124, 58, 17);
  const sparks = kit.bits();

  return ({ current: state, time, reducedMotion }: FrameView<PirateState>) => {
    const condition = hullCondition(hull, state.placed);
    const roll = voyage.storm && !reducedMotion ? Math.sin(time * 2) * 0.025 : 0;
    kit.place(ship, DECK.x, DECK.waterY + (condition.draft - depth / 2) * SCALE, 0);
    kit.turn(ship, (state.shownHeel * Math.PI) / 180 + roll);
    const stacked: number[] = [];
    cargo.forEach((entry, index) => {
      const load = state.placed[index];
      entry.mesh.visible = !!load;
      if (!load) return;
      const size = sizeOf(load.tonnes);
      // Pieces put on the same spot stack up.
      const under = state.placed.slice(0, index).reduce((sum, other, i) => sum + (Math.abs(other.offset - load.offset) < 0.6 ? stacked[i]! : 0), 0);
      stacked[index] = size;
      entry.material.color.set(load.colour);
      entry.mesh.scale.setScalar(size / 100);
      entry.mesh.position.set(kit.u(load.offset * SCALE), kit.u((depth * SCALE) / 2 + under + size / 2), kit.u((index % 3) * 8 - 8));
    });
    const item = nextItem(voyage, state);
    ghost.visible = !!item;
    if (item) {
      ghost.scale.setScalar(sizeOf(item.tonnes) / 100);
      ghost.position.set(kit.u(state.aim * SCALE), kit.u((depth * SCALE) / 2 + 110), kit.u(10));
    }
    piles.forEach((ring, index) => (ring.visible = index === state.crate));
    lean.set(`lean ${Math.abs(condition.heel).toFixed(1)}° ${condition.heel > 0.05 ? "right" : condition.heel < -0.05 ? "left" : ""} · allowed ${voyage.maxHeel}°`);
    say(voyage.goal);
    sparks(state.fx, 60);
  };
}

function buildFloat(kit: Kit, entry: FloatCase) {
  const size = 130;
  const thing = kit.group();
  const wood = kit.own("#c98a3c");
  if (entry.kind === "block") kit.box(wood, size, size, size, thing);
  else if (entry.kind === "ball") kit.ball(kit.own("#9aa9c9", 0.8), size / 2, thing);
  else kit.ball("#fff6d8", size / 2, thing).scale.set(0.8, 1, 0.8);
  const core = entry.kind === "ball" ? kit.ball("#dbe7ff", size / 2, thing) : null;
  const salt = kit.dots("#ffffff", 3, 80);
  water(kit);
  const line = kit.rod(kit.flat("#ffd23f"), 4);
  line.span({ x: DECK.x - size, y: DECK.waterY - size / 2 + entry.target * size }, { x: DECK.x - size / 2 - 8, y: DECK.waterY - size / 2 + entry.target * size }, 90);
  kit.label(`wanted: ${entry.target * 100}% under water`, 18).at(DECK.x - 250, DECK.waterY - size / 2 + entry.target * size, 90);
  const text = kit.label("", 22);
  text.at(DECK.x + 230, 250, 90);
  const say = kit.caption(DECK.x, 72, 58, 18);

  return ({ current: state }: FrameView<PirateState>) => {
    const lab = state.lab!;
    const value = lab.tune.values.value;
    const dropped = lab.judged?.value === value ? value : null;
    let y = 170;
    if (dropped !== null) {
      const object = entry.object(dropped);
      const fluid = entry.water(dropped);
      y = floats(object, fluid) ? DECK.waterY - size / 2 + calculateSubmergedFraction(object, fluid) * size : 470;
    }
    kit.place(thing, DECK.x, y, 40);
    if (core) core.scale.setScalar(1 - (value / 500) * 3);
    if (entry.kind === "block") wood.color.setHSL(0.08, 0.55, 0.75 - value / 2200);
    salt.set(entry.kind === "egg" ? Array.from({ length: Math.round((value - 1000) / 4) }, (_, i) => ({ x: 200 + ((i * 131) % 560), y: DECK.waterY + 20 + ((i * 67) % 140) })) : [], undefined, 80);
    text.set(entry.text(value));
    say(lab.judged?.message ?? entry.goal);
  };
}

export const createPirateView = (options: ViewOptions) =>
  createPlaneView<PirateState>(options, {
    plane: "wall",
    theme: (level) => (!caseOf(level) && voyageOf(level).storm ? "evening" : "day"),
    build: (kit, level) => { const found = caseOf(level); return found ? buildFloat(kit, found) : buildShip(kit, level); },
    events: (state) => state.events,
  });
