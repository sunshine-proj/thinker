import { BoxGeometry, BufferAttribute, BufferGeometry, ConeGeometry, DynamicDrawUsage, LineBasicMaterial, LineSegments, CylinderGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, PlaneGeometry, SphereGeometry, TorusGeometry, Vector3 } from "three";
import { createStage, disposeTree } from "../../../game-engine/play3d/three/stage";
import type { FrameView, GameView, ViewOptions } from "../../../game-engine/play3d/types";
import { BALL_RADIUS, MAGNET_RADIUS, fieldAt, traceFieldLines } from "../../../physics/electromagnetism/magneticPull";
import { HEIGHT, WIDTH, courseOf } from "./courses";
import { activeCoils, fieldPoles, type PullState } from "./game";

/** The course scene. It only reads game states; forces and motion are in magneticPull.ts. */
const FIELD_DOTS = 14 * 24;
const TRAIL_DOTS = 120;
/** Room for two poles' lines: 24 lines of up to 160 pieces. */
const LINE_PIECES = 24 * 160;
const LINE_ARROWS = 24;
const NORTH = "#e0452f";
const SOUTH = "#2f6fe0";

/** A magnet shows its pole by colour and by shape: north has one stud, south has a ring. */
function buildMagnet(mobile: string | null) {
  const group = new Group();
  const body = new Mesh(new CylinderGeometry(MAGNET_RADIUS, MAGNET_RADIUS, 1.1, 20), new MeshLambertMaterial({ color: SOUTH }));
  body.rotation.x = Math.PI / 2;
  const stud = new Mesh(new SphereGeometry(0.16, 10, 8), new MeshLambertMaterial({ color: "#ffffff" }));
  stud.position.z = 0.62;
  const ring = new Mesh(new TorusGeometry(0.24, 0.06, 8, 20), new MeshLambertMaterial({ color: "#ffffff" }));
  ring.position.z = 0.58;
  const halo = new Mesh(new TorusGeometry(MAGNET_RADIUS + 0.22, 0.08, 8, 28), new MeshBasicMaterial({ color: "#ffd23f" }));
  const chosen = new Mesh(new ConeGeometry(0.22, 0.4, 4), new MeshBasicMaterial({ color: "#ffffff" }));
  chosen.rotation.x = Math.PI;
  chosen.position.y = 1.05;
  body.castShadow = true;
  group.add(body, stud, ring, halo, chosen);
  if (mobile) {
    // Arrows mark magnets that can be moved.
    for (const side of [-1, 1]) {
      const arrow = new Mesh(new ConeGeometry(0.16, 0.34, 8), new MeshBasicMaterial({ color: "#2bb673" }));
      arrow.rotation.z = (-side * Math.PI) / 2;
      arrow.position.x = side * (MAGNET_RADIUS + 0.5);
      group.add(arrow);
    }
  }
  return { group, body, stud, ring, halo, chosen };
}

export function createPullView({ canvas, quality, cosmetics }: ViewOptions): GameView<PullState> {
  const stage = createStage(canvas, quality, 2.5);
  const scenery = new Group();
  const ballColour = cosmetics.Ball?.colour ?? "#e0452f";
  const ball = new Mesh(new SphereGeometry(BALL_RADIUS, 20, 14), new MeshLambertMaterial({ color: ballColour }));
  const cap = new Mesh(new SphereGeometry(BALL_RADIUS * 0.45, 10, 8), new MeshLambertMaterial({ color: "#ffffff" }));
  cap.position.y = BALL_RADIUS * 0.7;
  ball.add(cap);
  ball.castShadow = true;
  const string = new Mesh(new CylinderGeometry(0.04, 0.04, 1, 6), new MeshBasicMaterial({ color: "#f4f1e8" }));
  const field = new InstancedMesh(new ConeGeometry(0.07, 0.36, 5), new MeshBasicMaterial({ color: "#7df0ff", transparent: true, opacity: 0.8 }), FIELD_DOTS);
  const trail = new InstancedMesh(new SphereGeometry(0.08, 5, 4), new MeshBasicMaterial({ color: "#ffd23f" }), TRAIL_DOTS);
  const linePositions = new BufferAttribute(new Float32Array(LINE_PIECES * 6), 3).setUsage(DynamicDrawUsage);
  const lines = new LineSegments(new BufferGeometry().setAttribute("position", linePositions), new LineBasicMaterial({ color: "#7df0ff", transparent: true, opacity: 0.9 }));
  const heads = new InstancedMesh(new ConeGeometry(0.13, 0.34, 6), new MeshBasicMaterial({ color: "#ffffff" }), LINE_ARROWS);
  field.frustumCulled = trail.frustumCulled = lines.frustumCulled = heads.frustumCulled = false;
  stage.scene.add(scenery, ball, string, field, trail, lines, heads);

  let courseIndex = -1;
  let magnets: ReturnType<typeof buildMagnet>[] = [];
  let rings: Mesh[] = [];
  let lastEvent = 0;
  let lastTime = 0;

  const build = (state: PullState) => {
    courseIndex = state.course;
    const course = courseOf(courseIndex);
    stage.setLook({ sky: "#1d2348", ground: "#343a6b", sun: "#fff4e0", sunStrength: 2, fillStrength: 1.5 }, { x: WIDTH / 2, y: 0 }, 11);
    disposeTree(scenery);
    stage.clearParticles();
    const back = new Mesh(new PlaneGeometry(WIDTH + 8, HEIGHT + 8), new MeshLambertMaterial({ color: "#2b3262" }));
    back.position.set(WIDTH / 2, HEIGHT / 2 - 1, -1.8);
    back.receiveShadow = true;
    scenery.add(back);
    const wood = new MeshLambertMaterial({ color: "#c58b52" });
    const iceMaterial = new MeshLambertMaterial({ color: "#bfe8ff" });
    const carpet = new MeshLambertMaterial({ color: "#8f4fa8" });
    for (const wall of course.walls) {
      const length = Math.hypot(wall.x2 - wall.x1, wall.y2 - wall.y1);
      const mesh = new Mesh(new BoxGeometry(length + 0.2, 0.22, 2), wall.friction < 0.01 ? iceMaterial : wall.friction > 0.2 ? carpet : wood);
      mesh.position.set((wall.x1 + wall.x2) / 2, (wall.y1 + wall.y2) / 2 - (wall.y1 === wall.y2 ? 0.11 : 0), 0);
      mesh.rotation.z = Math.atan2(wall.y2 - wall.y1, wall.x2 - wall.x1);
      mesh.receiveShadow = true;
      scenery.add(mesh);
    }
    const spike = new MeshLambertMaterial({ color: "#ff5d5d" });
    for (const zone of course.hazards) {
      for (let x = zone.x + 0.25; x < zone.x + zone.w; x += 0.5) {
        const tooth = new Mesh(new ConeGeometry(0.22, Math.min(0.7, zone.h), 6), spike);
        const hanging = zone.y > 2;
        tooth.rotation.x = hanging ? Math.PI : 0;
        tooth.position.set(x, hanging ? zone.y + zone.h / 2 : zone.y + zone.h - 0.3, 0);
        scenery.add(tooth);
      }
    }
    rings = course.rings.map((ring) => {
      const mesh = new Mesh(new TorusGeometry(0.75, 0.1, 10, 32), new MeshBasicMaterial({ color: "#ffd23f" }));
      mesh.position.set(ring.x, ring.y, 0);
      scenery.add(mesh);
      return mesh;
    });
    const cup = course.cup;
    const rim = new Mesh(new TorusGeometry(cup.radius, 0.09, 10, 40), new MeshBasicMaterial({ color: "#2bd98a" }));
    rim.position.set(cup.x, cup.y, -0.4);
    const base = new Mesh(new CylinderGeometry(cup.radius, cup.radius * 0.8, 0.16, 24), new MeshLambertMaterial({ color: "#2bd98a" }));
    base.position.set(cup.x, cup.y - BALL_RADIUS - 0.08, 0);
    scenery.add(rim, base);
    magnets = state.magnets.map((magnet) => {
      const model = buildMagnet(magnet.mobile);
      scenery.add(model.group);
      return model;
    });
    const material = ball.material as MeshLambertMaterial;
    material.color.set(course.material === "magnet" ? ballColour : course.material === "steel" ? "#9aa3b5" : "#d9dde4");
    cap.visible = course.material === "magnet";
  };

  return {
    render(frame: FrameView<PullState>) {
      const { previous, current, alpha } = frame;
      if (current.course !== courseIndex) {
        build(current);
        lastEvent = current.events.at(-1)?.id ?? 0;
      }
      if (!current.released && lastEvent > (current.events.at(-1)?.id ?? 0)) lastEvent = 0;
      const dt = Math.min(0.05, Math.max(0, frame.time - lastTime));
      lastTime = frame.time;
      const course = courseOf(courseIndex);
      const x = previous.ball.x + (current.ball.x - previous.ball.x) * alpha;
      const y = previous.ball.y + (current.ball.y - previous.ball.y) * alpha;
      ball.position.set(x, y, 0);
      ball.rotation.z = -x / BALL_RADIUS;
      string.visible = course.rope !== undefined;
      if (course.rope) {
        const dx = x - course.rope.x;
        const dy = y - course.rope.y;
        string.position.set(course.rope.x + dx / 2, course.rope.y + dy / 2, 0);
        string.scale.y = Math.hypot(dx, dy);
        string.rotation.z = Math.atan2(dy, dx) - Math.PI / 2;
      }
      current.magnets.forEach((magnet, i) => {
        const model = magnets[i]!;
        model.group.position.set(magnet.x, magnet.y, -0.2);
        (model.body.material as MeshLambertMaterial).color.set(magnet.cutOut ? "#6b6b6b" : magnet.pole === "N" ? NORTH : SOUTH);
        model.stud.visible = magnet.pole === "N";
        model.ring.visible = magnet.pole === "S";
        model.halo.visible = current.on === i;
        model.halo.scale.setScalar(frame.reducedMotion ? 1 : 1 + 0.08 * Math.sin(frame.time * 10));
        model.chosen.visible = current.selected === i && current.magnets.length > 1;
      });
      rings.forEach((ring, i) => {
        ring.visible = !current.rings[i];
        ring.rotation.y = frame.reducedMotion ? 0.3 : frame.time * 1.5;
      });
      // Field arrows show the live field, or the chosen magnet's field in the science view.
      const coils = current.fieldLines ? [] : current.on >= 0 ? activeCoils(current) : frame.scienceView ? [current.magnets[current.selected]!] : [];
      const matrix = new Matrix4();
      const turn = new Matrix4();
      let used = 0;
      if (coils.length) {
        for (let i = 0; i < 24; i += 1) {
          for (let j = 0; j < 14; j += 1) {
            const px = 0.6 + (i * (WIDTH - 1.2)) / 23;
            const py = 0.6 + (j * (HEIGHT - 1.2)) / 13;
            const { bx, by } = fieldAt(px, py, coils);
            const strength = Math.min(1, Math.cbrt(Math.hypot(bx, by)) * 2.4);
            if (strength < 0.2) continue;
            matrix.makeTranslation(px, py, -0.9).multiply(turn.makeRotationZ(Math.atan2(by, bx) - Math.PI / 2)).scale(new Vector3(strength, strength, strength));
            field.setMatrixAt(used++, matrix);
          }
        }
      }
      field.count = used;
      field.instanceMatrix.needsUpdate = true;
      let pieces = 0;
      let arrows = 0;
      if (current.fieldLines) {
        for (const line of traceFieldLines(fieldPoles(current), { width: WIDTH, height: HEIGHT })) {
          for (let i = 1; i < line.points.length && pieces < LINE_PIECES; i += 1) {
            linePositions.setXYZ(pieces * 2, line.points[i - 1]!.x, line.points[i - 1]!.y, -0.6);
            linePositions.setXYZ(pieces * 2 + 1, line.points[i]!.x, line.points[i]!.y, -0.6);
            pieces += 1;
          }
          // An arrowhead part of the way along each line shows which way the field points.
          const at = Math.min(line.points.length - 1, 8);
          const from = line.points[at - 1]!;
          const to = line.points[at]!;
          if (arrows < LINE_ARROWS) heads.setMatrixAt(arrows++, matrix.makeTranslation(to.x, to.y, -0.6).multiply(turn.makeRotationZ(Math.atan2(to.y - from.y, to.x - from.x) - Math.PI / 2)));
        }
      }
      lines.geometry.setDrawRange(0, pieces * 2);
      linePositions.needsUpdate = true;
      heads.count = arrows;
      heads.instanceMatrix.needsUpdate = true;
      const shown = frame.scienceView || current.status !== "playing" ? current.trail : [];
      shown.slice(0, TRAIL_DOTS).forEach((point, i) => trail.setMatrixAt(i, matrix.makeTranslation(point.x, point.y, -0.3)));
      trail.count = Math.min(TRAIL_DOTS, shown.length);
      trail.instanceMatrix.needsUpdate = true;
      for (const event of current.events) {
        if (event.id <= lastEvent) continue;
        lastEvent = event.id;
        if (frame.reducedMotion) continue;
        if (event.effect === "star" || event.effect === "catch") stage.burst(new Vector3(x, y, 0.4), 40, ["#ffd23f", "#2bd98a", "#ffffff"], 3);
        else if (event.effect === "splash") stage.burst(new Vector3(x, Math.max(0.5, y), 0.4), 50, ["#ff5d5d", "#ffd23f"], 3);
      }
      if (frame.celebrating && !frame.reducedMotion && Math.floor(frame.time * 2) !== Math.floor((frame.time - dt) * 2)) stage.burst(new Vector3(course.cup.x, course.cup.y + 1.5, 0.5), 40, ["#ffd23f", "#ff8fb1", "#7ab8ff"], 3);
      stage.animate(dt);
      stage.draw(frame.camera);
    },
    groundPoint: (x, y) => stage.pickWall(x, y),
    screenPoint: (point) => stage.project(new Vector3(point.x, point.y, 0)),
    resize: (width, height, ratio) => stage.resize(width, height, ratio),
    setQuality(next) {
      if (next === stage.quality) return;
      stage.setQuality(next);
      courseIndex = -1;
    },
    dispose: () => stage.dispose(),
  };
}
