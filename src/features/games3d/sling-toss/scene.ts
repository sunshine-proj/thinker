import { CylinderGeometry, DoubleSide, MeshLambertMaterial } from "three";
import { createPlaneView, type Kit } from "../../../game-engine/play3d/three/plane";
import type { ViewOptions } from "../../../game-engine/play3d/types";
import { calculateTangentialVelocity } from "../../../physics/mechanics";
import { GROUND_Y, HAND, PX_PER_M, RIM_HEIGHT, SLING_RADIUS, STALLS, basketX, toStage, type SlingState } from "./rules";

function beanbag(kit: Kit, colour: string) {
  const bag = kit.group();
  kit.ball(colour, 11, bag).scale.set(1.15, 0.9, 1);
  kit.ball("#ffd23f", 3.5, bag).position.y = kit.u(11);
  return bag;
}

function build(kit: Kit, level: number) {
  const stall = STALLS[level]!;
  kit.ground(GROUND_Y, "#6cc27a");
  for (let metres = 4; metres <= 20; metres += 2) {
    const mark = toStage(metres, 0);
    kit.place(kit.box("#ffffff", 3, 8, 8), mark.x, GROUND_Y + 3, 64);
    kit.label(`${metres} m`, 17).at(mark.x, GROUND_Y + 22, 70);
  }
  // Festival bunting.
  for (let i = 0; i < 16; i += 1) {
    const x = 20 + i * 60;
    const y = 70 + 30 * (1 - ((x - 480) / 480) ** 2);
    const flag = kit.cone(kit.flat(["#ff6b5a", "#ffd23f", "#3ed6a5", "#7b5cff"][i % 4]!), 17, 28);
    flag.rotation.x = Math.PI;
    kit.place(flag, x, y + 14, -60);
    kit.rod("#8b5a2b", 3).span({ x: x - 30, y }, { x: x + 30, y }, -60);
  }

  const baskets = stall.baskets.map((basket) => {
    const holder = kit.group();
    const width = Math.max(basket.width * PX_PER_M, 30);
    const height = RIM_HEIGHT * PX_PER_M;
    const wicker = new MeshLambertMaterial({ color: "#c98a3c", side: DoubleSide, transparent: true, opacity: 0.88 });
    kit.mesh(new CylinderGeometry(kit.u(width / 2), kit.u(width * 0.38), kit.u(height), 24, 1, true), wicker, holder);
    const rim = kit.mesh(new CylinderGeometry(kit.u(width / 2 + 2), kit.u(width / 2 + 2), kit.u(5), 24, 1, true), new MeshLambertMaterial({ color: "#8b5a2b", side: DoubleSide }), holder);
    rim.position.y = kit.u(height / 2);
    kit.can("#8b5a2b", width * 0.38, 3, holder).position.y = -kit.u(height / 2);
    const prize = beanbag(kit, "#ff6b5a");
    holder.add(prize);
    prize.position.set(0, kit.u(2), 0);
    const cart = basket.sway ? kit.group() : null;
    if (cart) {
      kit.box("#7a4a1a", width, 8, 60, cart);
      for (const side of [-1, 1]) kit.ball("#1d2440", 7, cart).position.set(kit.u(side * width * 0.34), -kit.u(4), kit.u(30));
    }
    return { basket, holder, prize, cart, height };
  });

  const hand = toStage(HAND.x, HAND.y);
  // Pip whirls the sling.
  const pip = kit.group();
  kit.can("#2d6a9f", 15, 30, pip).position.y = kit.u(15);
  const face = kit.critter("#ffcf99", 20, pip);
  face.position.y = kit.u(48);
  kit.cone("#e2463b", 17, 20, pip).position.y = kit.u(74);
  kit.place(pip, hand.x - 46, GROUND_Y);
  kit.rod("#ffcf99", 8).span({ x: hand.x - 36, y: hand.y + 28 }, hand);

  const cord = kit.rod("#8b5a2b", 3);
  const bag = beanbag(kit, "#ff6b5a");
  const circle = kit.dots("#1d2440", 1.8, 36);
  circle.set(Array.from({ length: 36 }, (_, i) => ({ x: hand.x + SLING_RADIUS * PX_PER_M * Math.cos((i / 36) * 2 * Math.PI), y: hand.y + SLING_RADIUS * PX_PER_M * Math.sin((i / 36) * 2 * Math.PI) })));
  const tangent = kit.arrow("#e2261b", 5);
  const trail = kit.dots("#1d2440", 2.6, 80);
  const confetti = kit.bits();

  return ({ current: state, reducedMotion }: { current: SlingState; reducedMotion: boolean }) => {
    for (const [index, { basket, holder, prize, cart, height }] of baskets.entries()) {
      const at = toStage(basketX(basket, state.time), RIM_HEIGHT / 2);
      kit.place(holder, at.x, at.y - (cart ? 9 : 0));
      if (cart) kit.place(cart, at.x, at.y + height / 2 - 5);
      prize.visible = state.filled[index] === true;
    }
    const held = state.phase === "idle" || state.phase === "whirling" || state.phase === "settling";
    const swung = toStage(HAND.x + SLING_RADIUS * Math.cos(state.angle), HAND.y + SLING_RADIUS * Math.sin(state.angle));
    cord.mesh.visible = held;
    if (held) cord.span(hand, swung, 0);
    bag.visible = state.phase !== "settling";
    if (state.bag) {
      const flying = toStage(state.bag.x, state.bag.y);
      kit.place(bag, flying.x, flying.y);
      kit.turn(bag, reducedMotion ? 0 : state.time * 6);
    } else {
      kit.place(bag, swung.x, swung.y);
    }
    circle.mesh.visible = state.phase === "whirling";
    if (state.phase === "whirling") {
      // Where the bag would go if let go now: along the tangent.
      const velocity = calculateTangentialVelocity(SLING_RADIUS, Math.max(state.spin, 1e-3), state.angle);
      const length = Math.hypot(velocity.vx, velocity.vy);
      tangent.span(swung, { x: swung.x + (velocity.vx / length) * 52, y: swung.y - (velocity.vy / length) * 52 }, 14);
    } else {
      tangent.object.visible = false;
    }
    trail.set(state.trail.filter((_, i) => i % 3 === 0).map((point) => toStage(point.x, point.y)));
    confetti(state.confetti);
  };
}

export const createSlingView = (options: ViewOptions) => createPlaneView<SlingState>(options, { plane: "wall", theme: "day", build, events: (state) => state.events });
