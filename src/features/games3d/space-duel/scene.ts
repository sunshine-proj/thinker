import { AdditiveBlending, BoxGeometry, CircleGeometry, Color, ConeGeometry, CylinderGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, RingGeometry, SphereGeometry, Vector3 } from "three";
import { QUALITY } from "../../../game-engine/play3d/quality";
import { createStage, disposeTree } from "../../../game-engine/play3d/three/stage";
import type { FrameView, GameView, ViewOptions } from "../../../game-engine/play3d/types";
import { bodiesAt } from "../../../physics/astronomy/spaceCombat";
import { arenaOf } from "./arenas";
import { ARENA_RADIUS, FULL_HEALTH, type DuelState } from "./game";

/** The arena scene. It only reads game states; gravity and motion are in spaceCombat.ts. */
const AIM_DOTS = 70;
const TRAIL_DOTS = 160;
const STARS = 220;
const SKY = "#070b1d";
const PLANET_COLOURS = ["#c4633a", "#4d93e8", "#8f6fd8", "#46a86b"];

/** The two ships differ in shape as well as colour: a dart and a twin-hull. */
function buildShip(colour: string, twin: boolean) {
  const group = new Group();
  const paint = new MeshLambertMaterial({ color: colour });
  const trim = new MeshLambertMaterial({ color: "#e9ecf5" });
  if (twin) {
    for (const side of [-0.8, 0.8]) {
      const hull = new Mesh(new CylinderGeometry(0.45, 0.45, 2.8, 10), paint);
      hull.rotation.z = Math.PI / 2;
      hull.position.z = side;
      group.add(hull);
    }
    group.add(new Mesh(new BoxGeometry(1, 0.35, 2), trim));
  } else {
    const hull = new Mesh(new ConeGeometry(0.95, 3.4, 12), paint);
    hull.rotation.z = -Math.PI / 2;
    group.add(hull, new Mesh(new BoxGeometry(0.9, 0.2, 3), trim));
  }
  const flame = new Mesh(new ConeGeometry(0.4, 1.6, 8), new MeshBasicMaterial({ color: "#ffb02e", transparent: true, opacity: 0.85, blending: AdditiveBlending, depthWrite: false }));
  flame.rotation.z = Math.PI / 2;
  flame.position.x = -2.4;
  group.add(flame);
  return { group, flame };
}

export function createDuelView({ canvas, quality, cosmetics }: ViewOptions): GameView<DuelState> {
  const stage = createStage(canvas, quality, 9);
  const scenery = new Group();
  const ships = [buildShip(cosmetics["Ship paint"]?.colour ?? "#19b5b0", false), buildShip("#e0452f", true)] as const;
  const shell = new Mesh(new SphereGeometry(0.5, 12, 8), new MeshBasicMaterial({ color: "#fff2a8" }));
  const flash = new Mesh(new SphereGeometry(1, 18, 12), new MeshBasicMaterial({ color: "#ffb02e", transparent: true, opacity: 0.6, depthWrite: false }));
  const dots = new InstancedMesh(new SphereGeometry(0.28, 6, 4), new MeshBasicMaterial({ color: "#ffffff" }), AIM_DOTS);
  const tint = new Color();
  const night = new Color(SKY);
  const trail = new InstancedMesh(new SphereGeometry(0.18, 5, 3), new MeshBasicMaterial({ color: "#ff8fb1" }), TRAIL_DOTS);
  const aim = new Mesh(new ConeGeometry(0.5, 1.3, 8), new MeshBasicMaterial({ color: "#ffd23f" }));
  dots.frustumCulled = trail.frustumCulled = false;
  stage.scene.add(scenery, ships[0].group, ships[1].group, shell, flash, dots, trail, aim);

  let arenaIndex = -1;
  let worlds: Mesh[] = [];
  let lastEvent = 0;
  let lastTime = 0;

  const build = (state: DuelState) => {
    arenaIndex = state.arena;
    const arena = arenaOf(arenaIndex);
    stage.setLook({ sky: SKY, ground: "#26294a", sun: "#fff4e0", sunStrength: 2.3, fillStrength: 0.9 }, { x: 0, y: 0 }, ARENA_RADIUS);
    disposeTree(scenery);
    stage.clearParticles();
    worlds = arena.bodies.map((body, i) => {
      const mesh = new Mesh(new SphereGeometry(body.radius, 28, 18), new MeshLambertMaterial({ color: body.orbit ? "#a9afc2" : PLANET_COLOURS[(arenaIndex + i) % PLANET_COLOURS.length]!, flatShading: Boolean(body.orbit) }));
      if (body.orbit) {
        const parent = arena.bodies[body.orbit.parent]!;
        const path = new Mesh(new RingGeometry(body.orbit.distance - 0.08, body.orbit.distance + 0.08, 96), new MeshBasicMaterial({ color: "#5b6288", side: 2 }));
        path.rotation.x = -Math.PI / 2;
        path.position.set(parent.x, -0.5, parent.y);
        scenery.add(path);
      }
      scenery.add(mesh);
      return mesh;
    });
    const edge = new Mesh(new RingGeometry(ARENA_RADIUS - 0.25, ARENA_RADIUS + 0.25, 128), new MeshBasicMaterial({ color: "#7a82b8", side: 2, fog: false }));
    edge.rotation.x = -Math.PI / 2;
    const backdrop = new Mesh(new CircleGeometry(ARENA_RADIUS * 4, 48), new MeshBasicMaterial({ color: "#0b1030", fog: false }));
    backdrop.rotation.x = -Math.PI / 2;
    backdrop.position.y = -14;
    scenery.add(edge, backdrop);
    if (QUALITY[stage.quality].decorations) {
      const stars = new InstancedMesh(new SphereGeometry(0.16, 4, 3), new MeshBasicMaterial({ color: "#dfe6ff", fog: false }), STARS);
      let seed = arenaIndex * 613 + 7;
      const random = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
      const matrix = new Matrix4();
      for (let i = 0; i < STARS; i += 1) stars.setMatrixAt(i, matrix.makeTranslation((random() - 0.5) * 220, -9 - random() * 4, (random() - 0.5) * 220));
      scenery.add(stars);
    }
  };

  return {
    render(frame: FrameView<DuelState>) {
      const { previous, current, alpha } = frame;
      if (current.arena !== arenaIndex) {
        build(current);
        lastEvent = current.events.at(-1)?.id ?? 0;
      }
      if (current.shots === 0 && lastEvent > (current.events.at(-1)?.id ?? 0)) lastEvent = 0;
      const dt = Math.min(0.05, Math.max(0, frame.time - lastTime));
      lastTime = frame.time;
      const mix = (a: number, b: number) => a + (b - a) * alpha;
      bodiesAt(arenaOf(arenaIndex).bodies, mix(previous.clock, current.clock)).forEach((body, i) => worlds[i]!.position.set(body.x, 0, body.y));
      current.ships.forEach((ship, side) => {
        const model = ships[side as 0 | 1];
        const was = previous.ships[side as 0 | 1];
        model.group.position.set(mix(was.x, ship.x), 0, mix(was.y, ship.y));
        model.group.rotation.y = (-ship.heading * Math.PI) / 180;
        model.group.rotation.x = ship.health < FULL_HEALTH ? 0.35 : 0;
        model.group.visible = ship.health > 0;
        // The engine glows for a moment after a burn.
        model.flame.visible = ship.fuel < was.fuel || (current.message.startsWith("Thrust") && current.turn === side);
      });
      const shot = current.shot;
      shell.visible = shot !== null;
      if (shot) {
        const was = previous.shot ?? shot;
        shell.position.set(mix(was.x, shot.x), 0, mix(was.y, shot.y));
      }
      const own = current.ships[current.turn];
      aim.visible = current.phase === "aim";
      const angle = (own.heading * Math.PI) / 180;
      const reach = 2.8 + own.speed * 0.25;
      aim.position.set(own.x + Math.cos(angle) * reach, 0, own.y + Math.sin(angle) * reach);
      aim.rotation.set(0, -angle, -Math.PI / 2, "YXZ");
      flash.visible = current.blast !== null && current.blast.age < 0.5;
      if (current.blast && flash.visible) {
        flash.position.set(current.blast.x, 0, current.blast.y);
        flash.scale.setScalar(0.8 + current.blast.age * 5);
      }
      const matrix = new Matrix4();
      let used = 0;
      for (let i = 1; i < frame.aimPath.length && used < AIM_DOTS; i += 1) {
        // The predicted path fades away: its dots shrink and sink into the colour of the sky.
        const far = i / frame.aimPath.length;
        const size = 1 - far * 0.65;
        dots.setColorAt(used, tint.set("#ffffff").lerp(night, far * 0.8));
        dots.setMatrixAt(used++, matrix.makeScale(size, size, size).setPosition(frame.aimPath[i]!.x, 0, frame.aimPath[i]!.y));
      }
      dots.count = used;
      dots.instanceMatrix.needsUpdate = true;
      if (dots.instanceColor) dots.instanceColor.needsUpdate = true;
      trail.visible = frame.scienceView || current.phase !== "running";
      const stride = Math.max(1, Math.ceil(current.trail.length / TRAIL_DOTS));
      let marks = 0;
      for (let i = 0; i < current.trail.length && marks < TRAIL_DOTS; i += stride) trail.setMatrixAt(marks++, matrix.makeTranslation(current.trail[i]!.x, 0, current.trail[i]!.y));
      trail.count = marks;
      trail.instanceMatrix.needsUpdate = true;
      for (const event of current.events) {
        if (event.id <= lastEvent) continue;
        lastEvent = event.id;
        if (frame.reducedMotion || !event.at) continue;
        if (event.effect === "splash") stage.burst(new Vector3(event.at.x, 0.5, event.at.y), 90, ["#ffd23f", "#ff7a1a", "#ffffff"], 9);
        else if (event.effect === "bounce") stage.burst(new Vector3(event.at.x, 0.5, event.at.y), 30, ["#a9afc2", "#ffffff"], 5);
      }
      if (frame.celebrating && !frame.reducedMotion && Math.floor(frame.time * 2) !== Math.floor((frame.time - dt) * 2)) {
        const winner = current.ships[current.winner ?? 0];
        stage.burst(new Vector3(winner.x, 3, winner.y), 40, ["#ffd23f", "#ff8fb1", "#7ab8ff"], 7);
      }
      stage.animate(dt);
      stage.draw(frame.camera);
    },
    groundPoint: (x, y) => stage.pick(x, y, []),
    screenPoint: (point) => stage.project(new Vector3(point.x, 0, point.y)),
    resize: (width, height, ratio) => stage.resize(width, height, ratio),
    setQuality(next) {
      if (next === stage.quality) return;
      stage.setQuality(next);
      arenaIndex = -1;
    },
    dispose: () => stage.dispose(),
  };
}
