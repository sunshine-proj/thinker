import { createPlaneView, type Kit } from "../../../game-engine/play3d/three/plane";
import type { ViewOptions } from "../../../game-engine/play3d/types";
import { CATCH_RADIUS, PX_PER_M, SURFACE_PX, eyeOf, pondOf, seenFrom, toStage, type Fish, type KingfisherState } from "./rules";

const FISH_COLOURS = ["#ffb02e", "#ff8fb1", "#9be15d"] as const;

function fishModel(kit: Kit, colour: string) {
  const fish = kit.group();
  const body = kit.ball(colour, 16, fish);
  body.scale.set(1.6, 0.9, 0.7);
  const tail = kit.cone(colour, 12, 18, fish);
  tail.rotation.z = -Math.PI / 2;
  tail.position.x = kit.u(-32);
  kit.ball("#1d2440", 3, fish).position.set(kit.u(15), kit.u(4), kit.u(11));
  return fish;
}

function buildScene(kit: Kit, level: number) {
  const pond = pondOf(level);
  const perch = toStage(pond.perch.x, pond.perch.height);
  // The pond cut open: water behind the fish, a bank on the left and the bed below.
  kit.place(kit.box(kit.flat("#2f86d0"), 1500, 700, 10), 560, SURFACE_PX + 350, -70);
  kit.place(kit.box("#e8d9a0", 1500, 60, 140), 560, 565, -20);
  kit.place(kit.box("#5cc461", 150, 420, 120), 30, SURFACE_PX + 210, -20);
  const surface = Array.from({ length: 22 }, (_, i) => kit.place(kit.box(kit.flat("#ffffff", 0.8), 34, 4, 60), 135 + i * 40, SURFACE_PX));
  for (const x of [220, 470, 760, 900]) kit.rod("#1f8a6a", 8).span({ x, y: 540 }, { x: x + 14, y: 430 }, -30);
  // The tree and the branch the bird sits on.
  kit.rod("#8b5a2b", 26).span({ x: 40, y: SURFACE_PX }, { x: 40, y: 20 }, -30);
  kit.rod("#8b5a2b", 10).span({ x: 44, y: perch.y + 50 }, { x: perch.x + 30, y: perch.y + 24 }, -30, 0);
  for (const [x, y, r] of [[30, 40, 46], [75, 60, 32]] as const) kit.place(kit.ball("#3f9c4f", r), x, y, -70);

  const bird = kit.group();
  kit.ball("#1c7ed6", 20, bird).scale.set(1.2, 1, 0.9);
  kit.ball("#ff8a3d", 14, bird).position.set(kit.u(4), kit.u(-7), kit.u(9));
  kit.ball("#1c7ed6", 13, bird).position.set(kit.u(17), kit.u(16), 0);
  const beak = kit.cone("#1d2440", 5, 28, bird);
  beak.rotation.z = -Math.PI / 2;
  beak.position.set(kit.u(40), kit.u(15), 0);
  kit.ball("#ffffff", 3, bird).position.set(kit.u(21), kit.u(20), kit.u(12));

  const fish = pond.fish.map((_, i) => fishModel(kit, FISH_COLOURS[i % FISH_COLOURS.length]!));
  const carried = fishModel(kit, "#ffd23f");
  const caught = pond.fish.map((_, i) => {
    const made = fishModel(kit, FISH_COLOURS[i % FISH_COLOURS.length]!);
    made.scale.setScalar(0.7);
    kit.place(made, 40 + i * 44, 262, 60);
    return made;
  });
  const aimLine = kit.rod(kit.flat("#ffffff", 0.7), 3);
  const aim = kit.ring(kit.flat("#ff6b5a"), CATCH_RADIUS * PX_PER_M, 2.5);
  const real = fishModel(kit, "#ffd23f");
  const lightUp = kit.rod(kit.flat("#ffd23f"), 4);
  const lightAir = kit.rod(kit.flat("#ffd23f"), 4);
  const seems = kit.rod(kit.flat("#ffffff", 0.6), 3);
  const note = kit.label("Really here", 24);
  const bits = kit.bits();

  return ({ current: state, time, reducedMotion }: { current: KingfisherState; time: number; reducedMotion: boolean }) => {
    const wave = reducedMotion ? 0 : time;
    surface.forEach((piece, i) => kit.place(piece, 135 + i * 40, SURFACE_PX + Math.sin(wave * 2 + i) * 2));
    const shimmer = reducedMotion ? 0 : Math.sin(time * 6) * 1.2;
    const draw = (model: (typeof fish)[number], at: { x: number; y: number }, swimmer: Pick<Fish, "vx">) => {
      const spot = toStage(at.x, at.y);
      kit.place(model, spot.x, spot.y + shimmer, 10);
      model.rotation.y = swimmer.vx >= 0 ? 0 : Math.PI;
    };
    // Fish are drawn where the kingfisher sees them from its branch.
    state.fish.forEach((swimmer, i) => {
      fish[i]!.visible = !swimmer.caught;
      if (!swimmer.caught) draw(fish[i]!, seenFrom(pond, swimmer), swimmer);
    });
    caught.forEach((model, i) => (model.visible = i < state.caught));

    const from = toStage(state.bird.x, state.bird.y);
    const to = toStage(state.aim.x, state.aim.y);
    const aiming = state.phase === "perched" && state.divesUsed < pond.dives;
    aim.visible = aimLine.mesh.visible = aiming;
    if (aiming) {
      kit.place(aim, to.x, to.y, 30);
      aimLine.span(from, to, 30);
    }
    const target = state.phase === "diving" && state.dive ? toStage(state.dive.to.x, state.dive.to.y) : perch;
    kit.place(bird, from.x, from.y, 20);
    if (state.phase === "perched") {
      bird.rotation.set(0, 0, 0);
    } else {
      const left = target.x < from.x;
      const angle = Math.atan2(from.y - target.y, Math.abs(target.x - from.x));
      bird.rotation.set(0, left ? Math.PI : 0, angle);
    }
    carried.visible = state.carrying !== null;
    if (state.carrying !== null) kit.place(carried, from.x + (target.x < from.x ? -44 : 44), from.y + 8, 30);

    // After a miss: where the fish really was, and the bent light from it to the bird's eye.
    const shown = state.reveal > 0 && state.revealFish ? state.revealFish : null;
    real.visible = note.sprite.visible = shown !== null;
    lightUp.mesh.visible = lightAir.mesh.visible = seems.mesh.visible = shown !== null;
    if (shown) {
      const seen = seenFrom(pond, { x: shown.x, depth: -shown.y });
      const eye = toStage(eyeOf(pond).x, eyeOf(pond).y);
      const bend = toStage(seen.surfaceX, 0);
      const there = toStage(shown.x, shown.y);
      kit.place(real, there.x, there.y, 20);
      lightUp.span(there, bend, 40);
      lightAir.span(bend, eye, 40);
      seems.span(bend, toStage(seen.x, seen.y), 40);
      note.at(there.x, there.y + 38, 60);
    }
    bits(state.splashes.concat(state.bubbles), 40);
  };
}

export const createKingfisherView = (options: ViewOptions) => createPlaneView<KingfisherState>(options, { plane: "wall", theme: "day", build: (kit, level) => buildScene(kit, level), events: (state) => state.events });
