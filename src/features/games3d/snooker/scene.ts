import {
  BoxGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  CylinderGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshPhongMaterial,
  Quaternion,
  RingGeometry,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  Vector3,
} from "three";
import { isComputer } from "../../../game-engine/play3d/duel/turns";
import { createStage } from "../../../game-engine/play3d/three/stage";
import type { FrameView, GameView, PlanPoint, ViewOptions } from "../../../game-engine/play3d/types";
import { BALL_RADIUS, CUSHIONS, HALF_LENGTH, HALF_WIDTH, POCKETS, type Ball } from "../../../physics/mechanics/billiards";
import { SPEED_PER_METRE, cueBall, type SnookerState } from "./game";
import { snookerLevelOf } from "./levels";
import { BAULK_X, CUE, D_RADIUS, SPOTS, ballValue, isColour, isRed } from "./rules";

/** The snooker hall and table. It only reads game states; the physics is in billiards.ts. */
const R = BALL_RADIUS;
const AIM_DOTS = 90;
const TRAIL_DOTS = 160;
const COLOUR: Readonly<Record<number, string>> = { 16: "#ffd21f", 17: "#12813f", 18: "#7a4a24", 19: "#1d55c9", 20: "#ff86b0", 21: "#16161c" };

/** Colours carry their point value, so they are never told apart by colour alone. */
function ballTexture(id: number): CanvasTexture | null {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 64;
  const context = canvas.getContext("2d");
  if (!context) return null;
  context.fillStyle = id === CUE ? "#f8f4e6" : isRed(id) ? "#c4161c" : COLOUR[id]!;
  context.fillRect(0, 0, 128, 64);
  for (const x of [32, 96]) {
    context.fillStyle = id === CUE ? "#c2410c" : "#ffffff";
    context.beginPath();
    context.arc(x, 32, id === CUE ? 4 : isColour(id) ? 11 : 0, 0, Math.PI * 2);
    context.fill();
    if (!isColour(id)) continue;
    context.fillStyle = "#16161c";
    context.font = "700 17px sans-serif";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(String(ballValue(id)), x, 33);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

export function createSnookerView({ canvas, quality, cosmetics }: ViewOptions): GameView<SnookerState> {
  const stage = createStage(canvas, quality);
  stage.setLook({ sky: "#1b1f33", ground: "#2a2320", sun: "#fff3da", sunStrength: 1.7, fillStrength: 1.5 }, { x: 0, y: 0 }, 2.2);
  const flat = (color: string) => new MeshLambertMaterial({ color });
  const clothColour = new Color(cosmetics.Cloth?.colour ?? "#1f7a4a");
  const room = new Group();

  const cloth = new Mesh(new BoxGeometry(2 * HALF_LENGTH + 0.12, 0.05, 2 * HALF_WIDTH + 0.12), flat(`#${clothColour.getHexString()}`));
  cloth.position.y = -0.025;
  cloth.receiveShadow = true;
  room.add(cloth);
  const cushionColour = clothColour.clone().offsetHSL(0, 0, -0.06);
  for (const cushion of CUSHIONS) {
    const horizontal = cushion.ay === cushion.by;
    const length = Math.hypot(cushion.bx - cushion.ax, cushion.by - cushion.ay);
    const mesh = new Mesh(new BoxGeometry(horizontal ? length : 0.05, 0.036, horizontal ? 0.05 : length), new MeshLambertMaterial({ color: cushionColour }));
    mesh.position.set((cushion.ax + cushion.bx) / 2 + (horizontal ? 0 : Math.sign(cushion.ax) * 0.025), 0.018, (cushion.ay + cushion.by) / 2 + (horizontal ? Math.sign(cushion.ay) * 0.025 : 0));
    mesh.castShadow = mesh.receiveShadow = true;
    room.add(mesh);
  }
  const wood = flat("#5c3317");
  for (const side of [-1, 1]) {
    const long = new Mesh(new BoxGeometry(2 * HALF_LENGTH + 0.36, 0.075, 0.12), wood);
    long.position.set(0, 0.0, side * (HALF_WIDTH + 0.12));
    const short = new Mesh(new BoxGeometry(0.12, 0.075, 2 * HALF_WIDTH + 0.12), wood);
    short.position.set(side * (HALF_LENGTH + 0.12), 0.0, 0);
    room.add(long, short);
  }
  for (const pocket of POCKETS) {
    const hole = new Mesh(new CylinderGeometry(pocket.radius * 0.95, pocket.radius * 0.8, 0.09, 24), new MeshBasicMaterial({ color: "#050507" }));
    hole.position.set(pocket.x, -0.002, pocket.y);
    const collar = new Mesh(new TorusGeometry(pocket.radius, 0.008, 8, 24), flat("#c9a24a"));
    collar.rotation.x = Math.PI / 2;
    collar.position.set(pocket.x, 0.044, pocket.y);
    room.add(hole, collar);
  }
  const line = new MeshBasicMaterial({ color: "#dfeee4", transparent: true, opacity: 0.55 });
  const baulk = new Mesh(new BoxGeometry(0.006, 0.001, 2 * HALF_WIDTH), line);
  baulk.position.set(BAULK_X, 0.001, 0);
  const d = new Mesh(new RingGeometry(D_RADIUS - 0.004, D_RADIUS + 0.002, 48, 1, Math.PI / 2, Math.PI), line);
  d.rotation.x = -Math.PI / 2;
  d.position.set(BAULK_X, 0.0015, 0);
  room.add(baulk, d);
  for (const spot of Object.values(SPOTS)) {
    const mark = new Mesh(new CircleGeometry(0.008, 10), line);
    mark.rotation.x = -Math.PI / 2;
    mark.position.set(spot.x, 0.0012, spot.y);
    room.add(mark);
  }
  for (const [x, y] of [[-1, -1], [-1, 1], [1, -1], [1, 1], [0, -1], [0, 1]] as const) {
    const leg = new Mesh(new CylinderGeometry(0.07, 0.05, 0.75, 12), wood);
    leg.position.set(x * (HALF_LENGTH - 0.05), -0.42, y * (HALF_WIDTH - 0.05));
    room.add(leg);
  }
  const floor = new Mesh(new CircleGeometry(9, 40), flat("#33261f"));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.8;
  room.add(floor);
  stage.scene.add(room);

  const ballGeometry = new SphereGeometry(R, quality === "low" ? 16 : 28, quality === "low" ? 10 : 18);
  const balls = new Map<number, Mesh>();
  const textures = new Map<number, CanvasTexture | null>();
  const ballMesh = (id: number) => {
    let mesh = balls.get(id);
    if (!mesh) {
      const key = isRed(id) ? 1 : id;
      if (!textures.has(key)) textures.set(key, ballTexture(key));
      const map = textures.get(key);
      mesh = new Mesh(ballGeometry, new MeshPhongMaterial({ map, color: map ? "#ffffff" : isRed(id) ? "#c4161c" : (COLOUR[id] ?? "#f8f4e6"), shininess: 90, specular: "#777777" }));
      mesh.castShadow = true;
      balls.set(id, mesh);
      stage.scene.add(mesh);
    }
    return mesh;
  };
  const cue = new Group();
  const shaft = new Mesh(new CylinderGeometry(0.0065, 0.016, 1.4, 12), flat(cosmetics.Cue?.colour ?? "#d9b57a"));
  const tip = new Mesh(new CylinderGeometry(0.0065, 0.0065, 0.018, 12), flat("#3a6ea8"));
  shaft.position.y = -0.7;
  tip.position.y = 0.004;
  cue.add(shaft, tip);
  const dots = new InstancedMesh(new SphereGeometry(0.0055, 6, 4), new MeshBasicMaterial({ color: "#ffffff" }), AIM_DOTS);
  const trail = new InstancedMesh(new SphereGeometry(0.006, 6, 4), new MeshBasicMaterial({ color: "#ff4d8d" }), TRAIL_DOTS);
  dots.frustumCulled = trail.frustumCulled = false;
  const ghost = new Mesh(new TorusGeometry(R, 0.0025, 6, 28), new MeshBasicMaterial({ color: "#ffffff" }));
  ghost.rotation.x = Math.PI / 2;
  const ring = new Mesh(new RingGeometry(0.94, 1, 56), new MeshBasicMaterial({ color: "#ffd23f" }));
  ring.rotation.x = -Math.PI / 2;
  const park = new Mesh(new RingGeometry(0.94, 1, 56), new MeshBasicMaterial({ color: "#ff8fb1" }));
  park.rotation.x = -Math.PI / 2;
  const held = new Mesh(new TorusGeometry(R * 1.8, 0.004, 8, 32), new MeshBasicMaterial({ color: "#ffd23f" }));
  held.rotation.x = Math.PI / 2;
  stage.scene.add(cue, dots, trail, ghost, ring, park, held);

  let lastEvent = 0;
  let lastLevel = -1;
  let lastShots = -1;
  let lastTime = 0;
  let path: PlanPoint[] = [];
  const at = (point: PlanPoint, height = R) => new Vector3(point.x, height, point.y);
  const spin = new Quaternion();

  return {
    render(frame: FrameView<SnookerState>) {
      const { previous, current, alpha } = frame;
      if (frame.level !== lastLevel || current.shots < lastShots) {
        lastLevel = frame.level;
        lastEvent = current.events.at(-1)?.id ?? 0;
        path = [];
        stage.clearParticles();
      }
      if (current.shots !== lastShots) {
        lastShots = current.shots;
        path = [];
      }
      const dt = Math.min(0.05, Math.max(0, frame.time - lastTime));
      lastTime = frame.time;
      const before = new Map(previous.balls.map((ball) => [ball.id, ball]));
      const position = (ball: Ball): PlanPoint => {
        const was = before.get(ball.id);
        if (!was || was.potted || Math.hypot(ball.x - was.x, ball.y - was.y) > 0.2) return ball;
        return { x: was.x + (ball.x - was.x) * alpha, y: was.y + (ball.y - was.y) * alpha };
      };
      const seen = new Set<number>();
      for (const ball of current.balls) {
        seen.add(ball.id);
        const mesh = ballMesh(ball.id);
        mesh.visible = !ball.potted;
        mesh.position.copy(at(position(ball)));
        // Table axes (x, y, up) map to scene axes (x, up, y), which mirrors the turning direction.
        const rate = Math.hypot(ball.wx, ball.wy, ball.wz);
        if (rate > 0.01 && dt > 0) mesh.quaternion.premultiply(spin.setFromAxisAngle(new Vector3(-ball.wx / rate, -ball.wz / rate, -ball.wy / rate), rate * dt));
      }
      for (const [id, mesh] of balls) if (!seen.has(id)) mesh.visible = false;

      const white = cueBall(current.balls);
      const human = !(current.frame && isComputer(current.match, current.frame.turn));
      cue.visible = current.phase === "aim" && !white.potted;
      if (cue.visible) {
        const direction = new Vector3(Math.cos(current.angle), 0, Math.sin(current.angle));
        const right = new Vector3(-direction.z, 0, direction.x);
        const draw = 0.025 + (current.aiming ? current.speed / SPEED_PER_METRE : frame.reducedMotion ? 0.03 : 0.025 + Math.sin(frame.time * 3) * 0.012);
        cue.position
          .copy(at(white))
          .addScaledVector(direction, -(R + draw))
          .addScaledVector(right, current.tipX * R);
        cue.position.y = R + current.tipY * R;
        // The cue's long axis points along the aim, dipping a little so the butt clears the rail.
        cue.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), direction.clone().setY(-0.09).normalize());
      }
      held.visible = current.phase === "place" && human;
      if (held.visible) held.position.copy(at(white, 0.006));

      let used = 0;
      const matrix = new Matrix4();
      const points = frame.aimPath;
      for (let i = 1; i < points.length && points.length > 1; i += 1) {
        // The gap between the ghost ball and the struck ball is not part of either line.
        if (i === 2) continue;
        const from = points[i - 1]!;
        const to = points[i]!;
        const length = Math.hypot(to.x - from.x, to.y - from.y);
        for (let s = i === 1 ? R * 2 : 0; s < length && used < AIM_DOTS; s += 0.035) {
          const t = s / length;
          dots.setMatrixAt(used++, matrix.makeTranslation(from.x + (to.x - from.x) * t, R, from.y + (to.y - from.y) * t));
        }
      }
      dots.count = used;
      dots.instanceMatrix.needsUpdate = true;
      ghost.visible = points.length > 2;
      if (ghost.visible) ghost.position.copy(at(points[1]!));

      const spec = current.match ? null : snookerLevelOf(frame.level);
      ring.visible = spec?.leave !== undefined;
      if (spec?.leave) {
        ring.position.set(spec.leave.x, 0.003, spec.leave.y);
        ring.scale.setScalar(spec.leave.radius);
      }
      park.visible = spec?.park !== undefined;
      if (spec?.park) {
        park.position.set(spec.park.x, 0.004, spec.park.y);
        park.scale.setScalar(spec.park.radius);
      }
      if (current.phase === "rolling") {
        const last = path.at(-1);
        if (!white.potted && (!last || Math.hypot(white.x - last.x, white.y - last.y) > 0.04)) path = [...path, { x: white.x, y: white.y }].slice(-TRAIL_DOTS);
      }
      trail.visible = frame.scienceView;
      path.forEach((point, i) => trail.setMatrixAt(i, matrix.makeTranslation(point.x, 0.006, point.y)));
      trail.count = path.length;
      trail.instanceMatrix.needsUpdate = true;

      for (const event of current.events) {
        if (event.id <= lastEvent) continue;
        lastEvent = event.id;
        if (!frame.reducedMotion && event.effect === "pop" && event.at) stage.burst(at(event.at, 0.08), 24, ["#ffd23f", "#ffffff"], 0.35);
      }
      if (frame.celebrating && !frame.reducedMotion && Math.floor(frame.time * 2) !== Math.floor((frame.time - dt) * 2)) stage.burst(new Vector3(0, 0.3, 0), 24, ["#ffd23f", "#ff8fb1", "#7ab8ff"], 0.7);
      stage.animate(dt);
      stage.draw(frame.camera);
    },
    groundPoint: (x, y) => stage.pick(x, y, [cloth]),
    screenPoint: (point) => stage.project(at(point)),
    resize: (width, height, ratio) => stage.resize(width, height, ratio),
    setQuality: (next) => stage.setQuality(next),
    dispose() {
      for (const texture of textures.values()) texture?.dispose();
      stage.dispose();
    },
  };
}
