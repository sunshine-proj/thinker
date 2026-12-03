import {
  BoxGeometry,
  BufferAttribute,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshPhongMaterial,
  OctahedronGeometry,
  PlaneGeometry,
  Quaternion,
  RingGeometry,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from "three";
import { QUALITY } from "../../../game-engine/play3d/quality";
import { createStage, disposeTree, type Look } from "../../../game-engine/play3d/three/stage";
import type { FrameView, GameView, PlanPoint, ViewOptions } from "../../../game-engine/play3d/types";
import { HOLE_RADIUS, obstacleWalls, sampleTerrain, surfaceAt, type GolfWall, type Vector } from "../../../physics/mechanics/miniGolf";
import { FIXED_STEP, SPEED_PER_METRE, type GolfState } from "./game";
import { COURSE_BOUNDS, golfHoleOf, type GolfHole, type GolfThemeId } from "./holes";

/** The Mini Golf scene (art direction: docs/ART_STYLE.md). It only reads game states; the physics is in game.ts. */

/** Drawn larger than life (a real ball is 4.3 cm across), as the assumptions say. */
const BALL_DRAW_RADIUS = 0.048;
// Close to the true capture area, so a ball resting beside the cup does not look sunk.
const CUP_DRAW_RADIUS = HOLE_RADIUS * 1.3;
const WALL_HEIGHT = 0.16;
const WALL_THICKNESS = 0.06;
const AIM_DOTS = 60;
const TRAIL_DOTS = 120;

interface Theme extends Look {
  readonly grass: readonly [string, string];
  readonly earth: string;
  readonly wood: string;
}

const THEMES: Readonly<Record<GolfThemeId, Theme>> = {
  meadow: { sky: "#9fd8ff", ground: "#3f7d3a", sun: "#fff2cc", sunStrength: 2.2, fillStrength: 1.3, grass: ["#4cbb5c", "#43ac53"], earth: "#7a5636", wood: "#b5793f" },
  desert: { sky: "#ffd9a8", ground: "#a8743f", sun: "#ffe3b0", sunStrength: 2.4, fillStrength: 1.2, grass: ["#55b06a", "#4aa25f"], earth: "#c58a4e", wood: "#8d5a33" },
  frost: { sky: "#cfe8ff", ground: "#7d9cc0", sun: "#ffffff", sunStrength: 1.9, fillStrength: 1.5, grass: ["#5aaf9a", "#4fa18e"], earth: "#dfeaf6", wood: "#7a6a8f" },
  moon: { sky: "#0b1030", ground: "#30344f", sun: "#ffffff", sunStrength: 2.6, fillStrength: 0.9, grass: ["#a4abc0", "#969db4"], earth: "#555b73", wood: "#6f7794" },
};

const SURFACES = { ice: "#d6f2ff", sand: "#f2d485", water: "#2f7fd1" } as const;

const surfaceHeight = (hole: GolfHole, x: number, y: number) => sampleTerrain(hole.course, x, y).height;

function buildGround(hole: GolfHole, theme: Theme, detail: number): Mesh {
  const { x0, y0, x1, y1 } = COURSE_BOUNDS;
  const columns = Math.round(110 * detail);
  const rows = Math.round(50 * detail);
  const geometry = new PlaneGeometry(x1 - x0, y1 - y0, columns, rows);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate((x0 + x1) / 2, 0, (y0 + y1) / 2);
  const position = geometry.getAttribute("position") as BufferAttribute;
  const colours = new Float32Array(position.count * 3);
  const tint = new Color();
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i);
    const y = position.getZ(i);
    const sample = sampleTerrain(hole.course, x, y);
    position.setY(i, sample.height);
    const surface = surfaceAt(hole.course, x, y);
    // Mowing stripes help the eye judge distance; sand gets grain so it is not told apart by colour alone.
    if (surface === "green") tint.set(theme.grass[Math.floor(x / 0.55) % 2 === 0 ? 0 : 1]);
    else tint.set(SURFACES[surface]);
    if (surface === "sand") tint.offsetHSL(0, 0, Math.sin(x * 71) * Math.sin(y * 83) * 0.07);
    tint.offsetHSL(0, 0, Math.max(-0.12, Math.min(0.14, sample.height * 0.55)));
    tint.toArray(colours, i * 3);
  }
  geometry.setAttribute("color", new BufferAttribute(colours, 3));
  geometry.computeVertexNormals();
  const mesh = new Mesh(geometry, new MeshLambertMaterial({ vertexColors: true }));
  mesh.receiveShadow = true;
  return mesh;
}

/** A wall follows the ground in short pieces, so it climbs ramps with the course. */
function buildWall(hole: GolfHole, wall: GolfWall, material: MeshLambertMaterial): Group {
  const group = new Group();
  const length = Math.hypot(wall.b.x - wall.a.x, wall.b.y - wall.a.y);
  const pieces = Math.max(1, Math.ceil(length / 0.3));
  for (let i = 0; i < pieces; i += 1) {
    const at = (t: number): Vector => ({ x: wall.a.x + (wall.b.x - wall.a.x) * t, y: wall.a.y + (wall.b.y - wall.a.y) * t });
    const from = at(i / pieces);
    const to = at((i + 1) / pieces);
    const start = new Vector3(from.x, surfaceHeight(hole, from.x, from.y), from.y);
    const end = new Vector3(to.x, surfaceHeight(hole, to.x, to.y), to.y);
    const mesh = new Mesh(new BoxGeometry(start.distanceTo(end) + WALL_THICKNESS * 0.6, WALL_HEIGHT, WALL_THICKNESS), material);
    mesh.position.copy(start).add(end).multiplyScalar(0.5).y += WALL_HEIGHT / 2 - 0.01;
    mesh.quaternion.setFromUnitVectors(new Vector3(1, 0, 0), end.sub(start).normalize());
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

function buildDecorations(hole: GolfHole): Group {
  const group = new Group();
  let seed = hole.id.length * 7919;
  const random = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
  const { x0, y0, x1, y1 } = COURSE_BOUNDS;
  const lambert = (color: string) => new MeshLambertMaterial({ color, flatShading: true });
  for (let i = 0; i < 46; i += 1) {
    // Scattered around the course, never on it.
    const angle = (i / 46) * Math.PI * 2 + random() * 0.1;
    const x = (x0 + x1) / 2 + Math.cos(angle) * (5.6 + random() * 3);
    const y = (y0 + y1) / 2 + Math.sin(angle) * (3.4 + random() * 3);
    const size = 0.25 + random() * 0.35;
    const item = new Group();
    if (hole.theme === "meadow" || (hole.theme === "frost" && i % 3 !== 0)) {
      const trunk = new Mesh(new CylinderGeometry(size * 0.12, size * 0.16, size, 6), lambert("#6e4a2a"));
      trunk.position.y = size / 2;
      const crown = new Mesh(hole.theme === "meadow" ? new IcosahedronGeometry(size * 0.75, 0) : new ConeGeometry(size * 0.7, size * 1.8, 7), lambert(hole.theme === "meadow" ? (i % 2 ? "#2f8f46" : "#4aa84f") : "#e8f4ff"));
      crown.position.y = size * (hole.theme === "meadow" ? 1.4 : 1.7);
      item.add(trunk, crown);
    } else if (hole.theme === "desert" && i % 3 !== 0) {
      const stem = new Mesh(new CylinderGeometry(size * 0.18, size * 0.2, size * 2, 8), lambert("#3f8f5a"));
      stem.position.y = size;
      const arm = new Mesh(new CylinderGeometry(size * 0.1, size * 0.1, size * 0.9, 8), lambert("#3f8f5a"));
      arm.position.set(size * 0.35, size * 1.3, 0);
      arm.rotation.z = -0.7;
      item.add(stem, arm);
    } else {
      const rock = new Mesh(hole.theme === "frost" ? new OctahedronGeometry(size * 0.6) : new DodecahedronGeometry(size * 0.6), lambert(hole.theme === "frost" ? "#9fd4ff" : hole.theme === "moon" ? "#767e9a" : "#b9773f"));
      rock.position.y = size * 0.25;
      rock.rotation.set(random(), random() * 6, random());
      item.add(rock);
    }
    item.position.set(x, -0.35, y);
    group.add(item);
  }
  if (hole.theme === "moon") {
    const stars = new InstancedMesh(new SphereGeometry(0.06, 4, 3), new MeshBasicMaterial({ color: "#ffffff", fog: false }), 120);
    const matrix = new Matrix4();
    for (let i = 0; i < 120; i += 1) {
      const angle = random() * Math.PI * 2;
      matrix.makeTranslation(5 + Math.cos(angle) * 22, 2 + random() * 14, 3 + Math.sin(angle) * 22);
      stars.setMatrixAt(i, matrix);
    }
    const earth = new Mesh(new SphereGeometry(1.4, 24, 16), new MeshLambertMaterial({ color: "#4d93e8", emissive: "#12315c", fog: false }));
    earth.position.set(14, 6, 14);
    group.add(stars, earth);
  }
  return group;
}

export function createGolfView({ canvas, quality, cosmetics }: ViewOptions): GameView<GolfState> {
  const stage = createStage(canvas, quality);
  const course = new Group();
  const decorations = new Group();
  const obstacles = new Group();
  stage.scene.add(course, decorations, obstacles);

  const ball = new Mesh(new SphereGeometry(BALL_DRAW_RADIUS, 24, 16), new MeshPhongMaterial({ color: cosmetics["Ball colour"]?.colour ?? "#ffffff", shininess: 60 }));
  ball.castShadow = true;
  // A band round the ball shows that it rolls.
  const band = new Mesh(new TorusGeometry(BALL_DRAW_RADIUS * 0.99, 0.006, 6, 32), new MeshBasicMaterial({ color: "#1d2440" }));
  ball.add(band);
  const contact = new Mesh(new CircleGeometry(BALL_DRAW_RADIUS * 1.1, 20), new MeshBasicMaterial({ color: "#000000", transparent: true, opacity: 0.25, depthWrite: false }));
  contact.rotation.x = -Math.PI / 2;
  const dots = new InstancedMesh(new SphereGeometry(0.022, 8, 6), new MeshBasicMaterial({ color: "#fff04d" }), AIM_DOTS);
  dots.frustumCulled = false;
  const arrow = new Mesh(new ConeGeometry(0.055, 0.16, 12), new MeshBasicMaterial({ color: "#fff04d" }));
  // The guess is a ring, the real spot a diamond: different shapes, not only colours.
  const guessMarker = new Mesh(new TorusGeometry(0.16, 0.025, 8, 28), new MeshBasicMaterial({ color: "#ffffff" }));
  guessMarker.rotation.x = Math.PI / 2;
  const answerMarker = new Mesh(new OctahedronGeometry(0.12), new MeshBasicMaterial({ color: "#ffd23f" }));
  const velocity = new Group();
  const shaft = new Mesh(new CylinderGeometry(0.012, 0.012, 1, 8), new MeshBasicMaterial({ color: "#ff3d7f", depthTest: false }));
  shaft.position.y = 0.5;
  const tip = new Mesh(new ConeGeometry(0.04, 0.11, 10), new MeshBasicMaterial({ color: "#ff3d7f", depthTest: false }));
  velocity.add(shaft, tip);
  // The "rubber band" behind the ball while the player pulls back: longer means harder.
  const band3d = new Mesh(new BoxGeometry(1, 0.02, 0.035), new MeshBasicMaterial({ color: "#ff7a1a" }));
  const handle = new Mesh(new SphereGeometry(0.05, 12, 8), new MeshBasicMaterial({ color: "#ff7a1a" }));
  // The science view's trail: where the ball has been during this shot.
  const trail = new InstancedMesh(new SphereGeometry(0.014, 6, 4), new MeshBasicMaterial({ color: "#ff3d7f" }), TRAIL_DOTS);
  trail.frustumCulled = false;
  stage.scene.add(ball, contact, dots, arrow, guessMarker, answerMarker, velocity, band3d, handle, trail);

  let level = -1;
  let hole = golfHoleOf(0);
  let ground: Mesh | null = null;
  let flag: Mesh | null = null;
  let lastEvent = 0;
  let lastTime = 0;
  let lastBall: Vector | null = null;
  let path3d: Vector[] = [];

  const build = (next: number) => {
    level = next;
    hole = golfHoleOf(level);
    const theme = THEMES[hole.theme];
    const { x0, y0, x1, y1 } = COURSE_BOUNDS;
    stage.setLook(theme, { x: (x0 + x1) / 2, y: (y0 + y1) / 2 }, 5);
    disposeTree(course);
    disposeTree(decorations);
    disposeTree(obstacles);
    stage.clearParticles();
    ground = buildGround(hole, theme, stage.quality === "low" ? 0.6 : 1);
    // A block of earth under the course, and a wide floor far below it.
    const block = new Mesh(new BoxGeometry(x1 - x0, 0.3, y1 - y0), new MeshLambertMaterial({ color: theme.earth }));
    block.position.set((x0 + x1) / 2, -0.5, (y0 + y1) / 2);
    const floor = new Mesh(new CircleGeometry(40, 48), new MeshLambertMaterial({ color: theme.ground }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set((x0 + x1) / 2, -0.66, (y0 + y1) / 2);
    floor.receiveShadow = true;
    course.add(ground, block, floor);
    const wood = new MeshLambertMaterial({ color: theme.wood });
    const bumper = new MeshLambertMaterial({ color: "#ff5d4d", emissive: "#4a0f0a" });
    for (const wall of hole.course.walls) course.add(buildWall(hole, wall, wall.restitution > 0.8 ? bumper : wood));
    // Skirt: the sides of the course down to the earth block.
    for (const wall of hole.course.walls.slice(0, 4)) {
      const length = Math.hypot(wall.b.x - wall.a.x, wall.b.y - wall.a.y);
      for (let i = 0; i < Math.ceil(length / 0.3); i += 1) {
        const t = (i + 0.5) / Math.ceil(length / 0.3);
        const x = wall.a.x + (wall.b.x - wall.a.x) * t;
        const y = wall.a.y + (wall.b.y - wall.a.y) * t;
        const top = surfaceHeight(hole, x, y);
        const piece = new Mesh(new BoxGeometry(0.32, top + 0.36, 0.06), new MeshLambertMaterial({ color: theme.earth }));
        piece.position.set(x, (top - 0.36) / 2, y);
        piece.rotation.y = -Math.atan2(wall.b.y - wall.a.y, wall.b.x - wall.a.x);
        course.add(piece);
      }
    }
    const cup = hole.course.hole;
    const cupHeight = surfaceHeight(hole, cup.x, cup.y);
    const pit = new Mesh(new CircleGeometry(CUP_DRAW_RADIUS, 32), new MeshBasicMaterial({ color: "#10131f", polygonOffset: true, polygonOffsetFactor: -4 }));
    const rim = new Mesh(new RingGeometry(CUP_DRAW_RADIUS, CUP_DRAW_RADIUS + 0.02, 32), new MeshBasicMaterial({ color: "#ffffff", polygonOffset: true, polygonOffsetFactor: -4 }));
    const slope = sampleTerrain(hole.course, cup.x, cup.y);
    const normal = new Vector3(-slope.dx, 1, -slope.dy).normalize();
    for (const disc of [pit, rim]) {
      disc.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), normal);
      disc.position.set(cup.x, cupHeight, cup.y).addScaledVector(normal, 0.006);
    }
    const pole = new Mesh(new CylinderGeometry(0.012, 0.012, 0.8, 8), new MeshLambertMaterial({ color: "#f4f6ff" }));
    pole.position.set(cup.x, cupHeight + 0.4, cup.y);
    pole.castShadow = true;
    const cloth = new PlaneGeometry(0.34, 0.2, 8, 1).translate(0.17, 0, 0);
    flag = new Mesh(cloth, new MeshLambertMaterial({ color: "#ff3d4d", side: 2 }));
    flag.position.set(cup.x, cupHeight + 0.69, cup.y);
    course.add(pit, rim, pole, flag);
    if (QUALITY[stage.quality].decorations) decorations.add(buildDecorations(hole));
    const obstacleMaterial = new MeshLambertMaterial({ color: "#e8573f", emissive: "#3a0d06" });
    for (const wall of obstacleWalls(hole.course, 0)) {
      const length = Math.hypot(wall.b.x - wall.a.x, wall.b.y - wall.a.y);
      const blade = new Mesh(new BoxGeometry(length, WALL_HEIGHT * 0.8, 0.06), obstacleMaterial);
      blade.castShadow = true;
      obstacles.add(blade);
    }
    lastBall = null;
    path3d = [];
  };

  const placeObstacles = (time: number) => {
    obstacleWalls(hole.course, time).forEach((wall, i) => {
      const blade = obstacles.children[i];
      if (!blade) return;
      const x = (wall.a.x + wall.b.x) / 2;
      const y = (wall.a.y + wall.b.y) / 2;
      blade.position.set(x, surfaceHeight(hole, x, y) + WALL_HEIGHT * 0.45, y);
      blade.rotation.y = -Math.atan2(wall.b.y - wall.a.y, wall.b.x - wall.a.x);
    });
  };

  const above = (point: PlanPoint, lift: number) => new Vector3(point.x, surfaceHeight(hole, point.x, point.y) + lift, point.y);

  return {
    render(frame: FrameView<GolfState>) {
      if (frame.level !== level) {
        build(frame.level);
        lastEvent = frame.current.events.at(-1)?.id ?? 0;
      }
      const { previous, current, alpha } = frame;
      // A shot put back (water, replay jumps) must not be drawn sliding across the course.
      const jumped = Math.hypot(current.ball.x - previous.ball.x, current.ball.y - previous.ball.y) > 0.3;
      const mix = jumped ? 1 : alpha;
      const at = { x: previous.ball.x + (current.ball.x - previous.ball.x) * mix, y: previous.ball.y + (current.ball.y - previous.ball.y) * mix };
      const dt = Math.min(0.05, Math.max(0, frame.time - lastTime));
      lastTime = frame.time;

      const sunk = current.phase === "sunk";
      ball.position.copy(above(at, sunk ? -BALL_DRAW_RADIUS * 0.7 : BALL_DRAW_RADIUS));
      if (lastBall) {
        const dx = at.x - lastBall.x;
        const dy = at.y - lastBall.y;
        const distance = Math.hypot(dx, dy);
        if (distance > 1e-6 && distance < 0.3) ball.quaternion.premultiply(new Quaternion().setFromAxisAngle(new Vector3(dy / distance, 0, -dx / distance), distance / BALL_DRAW_RADIUS));
      }
      lastBall = at;
      contact.visible = QUALITY[stage.quality].shadowMap === 0 && !sunk;
      contact.position.copy(above(at, 0.008));
      placeObstacles((previous.ticks + (current.ticks - previous.ticks) * alpha) * FIXED_STEP);

      const path = frame.aimPath;
      let used = 0;
      if (path.length > 1) {
        const matrix = new Matrix4();
        let carried = 0;
        for (let i = 1; i < path.length && used < AIM_DOTS; i += 1) {
          carried += Math.hypot(path[i]!.x - path[i - 1]!.x, path[i]!.y - path[i - 1]!.y);
          if (carried < 0.11) continue;
          carried = 0;
          const point = above(path[i]!, 0.05);
          matrix.makeTranslation(point.x, point.y, point.z);
          dots.setMatrixAt(used, matrix);
          used += 1;
        }
      }
      dots.count = used;
      dots.instanceMatrix.needsUpdate = true;
      // The putter's direction and strength, always shown while aiming.
      arrow.visible = current.phase === "aim" && path.length > 0;
      if (arrow.visible) {
        const reach = 0.16 + current.speed * 0.16;
        const head = { x: current.ball.x + Math.cos(current.angle) * reach, y: current.ball.y + Math.sin(current.angle) * reach };
        arrow.position.copy(above(head, 0.09));
        arrow.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), new Vector3(Math.cos(current.angle), 0, Math.sin(current.angle)));
        arrow.scale.set(1, 0.7 + current.speed * 0.25, 1);
      }
      band3d.visible = handle.visible = current.aiming;
      if (current.aiming) {
        const pull = current.speed / SPEED_PER_METRE;
        const end = { x: current.ball.x - Math.cos(current.angle) * pull, y: current.ball.y - Math.sin(current.angle) * pull };
        const from = above(current.ball, 0.04);
        const to = above(end, 0.04);
        band3d.position.copy(from).add(to).multiplyScalar(0.5);
        band3d.scale.x = from.distanceTo(to);
        band3d.quaternion.setFromUnitVectors(new Vector3(1, 0, 0), to.clone().sub(from).normalize());
        handle.position.copy(to);
      }
      guessMarker.visible = frame.guess !== null;
      if (frame.guess) guessMarker.position.copy(above(frame.guess, 0.04));
      answerMarker.visible = frame.answer !== null;
      if (frame.answer) {
        answerMarker.position.copy(above(frame.answer, 0.2));
        answerMarker.rotation.y = frame.time * 2;
      }
      const speed = Math.hypot(current.ball.vx, current.ball.vy);
      velocity.visible = frame.scienceView && speed > 0.02;
      if (velocity.visible) {
        const length = 0.15 + speed * 0.25;
        velocity.position.copy(ball.position);
        velocity.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), new Vector3(current.ball.vx, 0, current.ball.vy).normalize());
        shaft.scale.y = length;
        shaft.position.y = length / 2;
        tip.position.y = length;
      }
      if (current.phase === "rolling" && current.rollTicks < 2) path3d = [];
      const last = path3d.at(-1);
      if (current.phase !== "aim" && (!last || Math.hypot(at.x - last.x, at.y - last.y) > 0.08)) path3d = [...path3d, at].slice(-TRAIL_DOTS);
      trail.visible = frame.scienceView;
      if (trail.visible) {
        const matrix = new Matrix4();
        path3d.forEach((point, i) => {
          const world = above(point, 0.02);
          trail.setMatrixAt(i, matrix.makeTranslation(world.x, world.y, world.z));
        });
        trail.count = path3d.length;
        trail.instanceMatrix.needsUpdate = true;
      }
      if (flag) {
        const cloth = flag.geometry.getAttribute("position") as BufferAttribute;
        for (let i = 0; i < cloth.count; i += 1) cloth.setZ(i, frame.reducedMotion ? 0 : Math.sin(frame.time * 5 - cloth.getX(i) * 18) * cloth.getX(i) * 0.12);
        cloth.needsUpdate = true;
        // The flag lifts out of the way as the ball comes close.
        flag.visible = Math.hypot(at.x - hole.course.hole.x, at.y - hole.course.hole.y) > 0.1 || sunk;
      }
      for (const event of current.events) {
        if (event.id <= lastEvent) continue;
        lastEvent = event.id;
        if (frame.reducedMotion || !event.at) continue;
        if (event.effect === "win") stage.burst(above(event.at, 0.1), 160, ["#ffd23f", "#ff8fb1", "#3ed6a5", "#7ab8ff"], 1.6);
        if (event.effect === "splash") stage.burst(above(event.at, 0.05), 40, ["#7ac8ff", "#cdefff"], 1);
        if (event.effect === "bounce") stage.burst(above(event.at, 0.08), 8, ["#fff2c0"], 0.5);
      }
      if (frame.celebrating && !frame.reducedMotion && Math.floor(frame.time * 2) !== Math.floor((frame.time - dt) * 2)) {
        stage.burst(above(hole.course.hole, 0.6), 30, ["#ffd23f", "#ff8fb1", "#7ab8ff"], 1.2);
      }
      stage.animate(dt);
      stage.draw(frame.camera);
    },
    groundPoint: (x, y) => stage.pick(x, y, ground ? [ground] : []),
    screenPoint: (point) => stage.project(above(point, 0.05)),
    resize: (width, height, ratio) => stage.resize(width, height, ratio),
    setQuality(next) {
      if (next === stage.quality) return;
      stage.setQuality(next);
      // Ground detail and decorations depend on the quality level.
      if (level >= 0) build(level);
    },
    dispose() {
      stage.dispose();
    },
  };
}
