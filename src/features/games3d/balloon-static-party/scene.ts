import { createPlaneView, type Kit } from "../../../game-engine/play3d/three/plane";
import type { ViewOptions } from "../../../game-engine/play3d/types";
import { HOOK, SPOTS, balloonSpot, type BalloonState } from "./rules";

function build(kit: Kit) {
  kit.ground(500, "#d9b98c");
  kit.rod("#1d2440", 4).span({ x: HOOK.x, y: 20 }, HOOK);
  kit.ball("#1d2440", 8).position.copy(kit.pos(HOOK.x, HOOK.y));
  // Two friends with hair to rub on, a plastic bag and a wire to the ground.
  for (const spot of SPOTS) {
    if (spot.action === "hairA" || spot.action === "hairB") {
      kit.place(kit.can("#4c6ef5", 38, 90), spot.x, spot.y + 100);
      kit.place(kit.critter("#ffd8a8", 38), spot.x, spot.y + 20, 10);
      kit.place(kit.ball("#8b5a2b", 36), spot.x, spot.y - 12, -6);
    } else if (spot.action === "bagB") {
      kit.place(kit.box("#e7f5ff", 70, 70, 20), spot.x, spot.y);
      kit.place(kit.ring("#adb5bd", 18, 4), spot.x, spot.y - 42);
    } else {
      kit.rod("#2f9e44", 6).span({ x: spot.x, y: spot.y - 40 }, { x: spot.x, y: spot.y + 20 });
      for (const [width, drop] of [[60, 20], [40, 32], [20, 44]] as const) kit.place(kit.box("#2f9e44", width, 6, 12), spot.x, spot.y + drop);
    }
    kit.label(spot.label, 17).at(spot.x, spot.y - 68, 60);
  }
  const balloons = ([-1, 1] as const).map((side) => {
    const string = kit.rod("#495057", 2);
    const body = kit.group();
    const skin = kit.ball(side < 0 ? "#e64980" : "#4c6ef5", 34, body);
    skin.scale.y = 1.2;
    kit.cone(side < 0 ? "#e64980" : "#4c6ef5", 8, 12, body).position.y = kit.u(44);
    const sign = kit.label("", 22, "#1d2440", "rgb(255 255 255 / 92%)", body);
    sign.sprite.position.set(0, 0, kit.u(44));
    return { side, string, body, sign };
  });
  const gap = kit.label("", 20);
  gap.at(HOOK.x, 470, 40);

  return ({ current: state }: { current: BalloonState }) => {
    for (const { side, string, body, sign } of balloons) {
      const knot = balloonSpot(side, state.shown);
      // Balloons that touch are drawn side by side, not inside one another.
      const x = HOOK.x + side * Math.max(Math.abs(knot.x - HOOK.x), 34);
      string.span(HOOK, { x, y: knot.y });
      kit.place(body, x, knot.y + 40, side * 6);
      const charge = side < 0 ? state.a : state.b;
      const marks = (charge < 0 ? "−" : "+").repeat(Math.min(5, Math.abs(charge)));
      sign.set(`${side < 0 ? "A" : "B"} ${marks}`);
    }
    gap.set(`gap ${(state.shown * 100).toFixed(1)} cm`);
  };
}

export const createBalloonView = (options: ViewOptions) => createPlaneView<BalloonState>(options, { plane: "wall", theme: "day", build: (kit) => build(kit), events: (state) => state.events });
