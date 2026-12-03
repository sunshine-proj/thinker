import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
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
  PlaneGeometry,
  SphereGeometry,
  Vector3,
} from "three";
import { QUALITY } from "../../../game-engine/play3d/quality";
import { createStage, disposeTree, type Look } from "../../../game-engine/play3d/three/stage";
import type { FrameView, GameView, ViewOptions } from "../../../game-engine/play3d/types";
import { groundHeight, type Ground } from "../../../physics/mechanics/artillery";
import { battlefieldOf, type Battlefield, type World } from "./fields";
import { FIELD_LENGTH, SHELLS, facing, type TankState } from "./game";

/** The battlefield scene. It only reads game states; flight and craters are in artillery.ts. */
const DEPTH = 7;
const ROWS = 6;
const AIM_DOTS = 60;
const TRAIL_DOTS = 150;
const SMOKE = 36;

interface Theme extends Look {
  readonly top: string;
  readonly face: string;
}

const themeOf = (field: Battlefield): Theme => {
  const themes: Readonly<Record<World, Theme>> = {
    earth: { sky: field.night ? "#1a2145" : "#9fd8ff", ground: "#3f7d3a", sun: "#fff2cc", sunStrength: field.night ? 1.4 : 2.1, fillStrength: 1.3, top: "#4cae4f", face: "#8a5d35" },
    moon: { sky: "#070b1d", ground: "#30344f", sun: "#ffffff", sunStrength: 2.4, fillStrength: 0.9, top: "#a9afc2", face: "#6a7088" },
    mars: { sky: "#e7a77c", ground: "#7a3d24", sun: "#ffe0c0", sunStrength: 2.1, fillStrength: 1.2, top: "#c4633a", face: "#8c3f22" },
  };
  return themes[field.world];
};

/** The land as a block: a top surface running back in depth, and the cut face towards the camera. */
function buildLand(columns: number, theme: Theme) {
  const vertices = columns * (ROWS + 1) + columns * 2;
  const positions = new BufferAttribute(new Float32Array(vertices * 3), 3);
  const colours = new BufferAttribute(new Float32Array(vertices * 3), 3);
  const index: number[] = [];
  for (let i = 0; i < columns - 1; i += 1) {
    for (let r = 0; r < ROWS; r += 1) {
      const a = i * (ROWS + 1) + r;
      const b = a + ROWS + 1;
      index.push(a, a + 1, b, b, a + 1, b + 1);
    }
    const face = columns * (ROWS + 1) + i * 2;
    index.push(face, face + 1, face + 2, face + 2, face + 1, face + 3);
  }
  const geometry = new BufferGeometry().setAttribute("position", positions).setAttribute("color", colours);
  geometry.setIndex(index);
  const mesh = new Mesh(geometry, new MeshLambertMaterial({ vertexColors: true }));
  mesh.receiveShadow = true;
  const top = new Color(theme.top);
  const deep = new Color(theme.face);
  const tint = new Color();
  const update = (ground: Ground) => {
    const heights = ground.heights;
    for (let i = 0; i < columns; i += 1) {
      const x = i * ground.spacing;
      const h = heights[i]!;
      for (let r = 0; r <= ROWS; r += 1) {
        const v = i * (ROWS + 1) + r;
        // Gentle bumps away from the play plane, for depth only.
        const bump = r === ROWS ? 0 : Math.sin(x * 0.7 + r * 2.1) * 0.35 * (1 - r / ROWS);
        positions.setXYZ(v, x, Math.max(0, h + bump), -DEPTH + (r / ROWS) * DEPTH);
        tint.copy(top).offsetHSL(0, 0, (Math.sin(x / 3 + r) * 0.5 + (h - 8) / 18) * 0.06);
        colours.setXYZ(v, tint.r, tint.g, tint.b);
      }
      const face = columns * (ROWS + 1) + i * 2;
      positions.setXYZ(face, x, h, 0);
      positions.setXYZ(face + 1, x, -8, 0);
      colours.setXYZ(face, deep.r, deep.g, deep.b);
      colours.setXYZ(face + 1, deep.r * 0.45, deep.g * 0.45, deep.b * 0.45);
    }
    positions.needsUpdate = true;
    colours.needsUpdate = true;
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
  };
  return { mesh, update };
}

/** The two tanks differ in shape as well as colour: a round turret and a square one. */
function buildTank(colour: string, round: boolean) {
  const group = new Group();
  const paint = new MeshLambertMaterial({ color: colour });
  const dark = new MeshLambertMaterial({ color: "#23252e" });
  const tracks = new Mesh(new BoxGeometry(3.4, 0.7, 2.4), dark);
  tracks.position.y = 0.35;
  const hull = new Mesh(new BoxGeometry(2.8, 0.7, 2), paint);
  hull.position.y = 1;
  const turret = new Mesh(round ? new SphereGeometry(0.75, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2) : new BoxGeometry(1.3, 0.75, 1.3), paint);
  turret.position.y = round ? 1.35 : 1.7;
  const pivot = new Group();
  pivot.position.y = 1.5;
  const barrel = new Mesh(new CylinderGeometry(0.17, 0.2, 2.1, 10), dark);
  barrel.rotation.z = -Math.PI / 2;
  barrel.position.x = 1.2;
  pivot.add(barrel);
  for (const mesh of [tracks, hull, turret, barrel]) mesh.castShadow = true;
  group.add(tracks, hull, turret, pivot);
  return { group, pivot };
}

export function createTankView({ canvas, quality, cosmetics }: ViewOptions): GameView<TankState> {
  const stage = createStage(canvas, quality, 8);
  const scenery = new Group();
  stage.scene.add(scenery);
  const tanks = [buildTank(cosmetics["Tank paint"]?.colour ?? "#2f6fe0", true), buildTank("#e0452f", false)] as const;
  const shell = new Mesh(new SphereGeometry(0.45, 12, 8), new MeshBasicMaterial({ color: "#1d1f28" }));
  const glow = new Mesh(new SphereGeometry(0.7, 12, 8), new MeshBasicMaterial({ color: "#ffd23f", transparent: true, opacity: 0.45 }));
  shell.add(glow);
  const flash = new Mesh(new SphereGeometry(1, 20, 14), new MeshBasicMaterial({ color: "#ffb02e", transparent: true, opacity: 0.6, depthWrite: false }));
  const dots = new InstancedMesh(new SphereGeometry(0.22, 6, 4), new MeshBasicMaterial({ color: "#ffffff" }), AIM_DOTS);
  const trail = new InstancedMesh(new SphereGeometry(0.14, 5, 3), new MeshBasicMaterial({ color: "#ff4d8d" }), TRAIL_DOTS);
  const smoke = new InstancedMesh(new SphereGeometry(0.32, 6, 4), new MeshBasicMaterial({ color: "#eef0f6", transparent: true, opacity: 0.5, depthWrite: false }), SMOKE);
  dots.frustumCulled = trail.frustumCulled = smoke.frustumCulled = false;
  stage.scene.add(tanks[0].group, tanks[1].group, shell, flash, dots, trail, smoke);

  let fieldIndex = -1;
  let field = battlefieldOf(0);
  let land: ReturnType<typeof buildLand> | null = null;
  let shownGround: Ground | null = null;
  let flags: Mesh[] = [];
  let lastEvent = 0;
  let lastTime = 0;

  const build = (state: TankState) => {
    fieldIndex = state.field;
    field = battlefieldOf(fieldIndex);
    const theme = themeOf(field);
    stage.setLook(theme, { x: FIELD_LENGTH / 2, y: 0 }, 45);
    disposeTree(scenery);
    stage.clearParticles();
    land = buildLand(state.ground.heights.length, theme);
    shownGround = null;
    const floor = new Mesh(new PlaneGeometry(600, 400), new MeshLambertMaterial({ color: theme.ground }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(FIELD_LENGTH / 2, -8, 0);
    scenery.add(land.mesh, floor);
    let seed = fieldIndex * 977 + 31;
    const random = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
    flags = [];
    for (const x of [30, 50, 70]) {
      const pole = new Mesh(new CylinderGeometry(0.1, 0.1, 5, 6), new MeshLambertMaterial({ color: "#e9ecf5" }));
      const cloth = new Mesh(new PlaneGeometry(2.6, 1.3, 8, 1).translate(1.3, 0, 0), new MeshLambertMaterial({ color: "#ffd23f", side: 2 }));
      pole.userData.x = cloth.userData.x = x;
      scenery.add(pole, cloth);
      flags.push(pole, cloth);
    }
    if (QUALITY[stage.quality].decorations) {
      const rock = new MeshLambertMaterial({ color: field.world === "moon" ? "#767e9a" : field.world === "mars" ? "#a4502e" : "#2f7d43", flatShading: true });
      for (let i = 0; i < 34; i += 1) {
        const size = 1.5 + random() * 4;
        const item = new Mesh(field.world === "earth" ? (i % 2 ? new ConeGeometry(size * 0.6, size * 1.8, 7) : new IcosahedronGeometry(size * 0.6)) : new DodecahedronGeometry(size * 0.7), rock);
        item.position.set(-30 + random() * 160, -8 + size * 0.7 + random() * 2, -16 - random() * 40);
        scenery.add(item);
      }
      const high = new MeshBasicMaterial({ color: field.world === "moon" || field.night ? "#ffffff" : "#f6fbff", fog: false, transparent: true, opacity: field.world === "moon" || field.night ? 1 : 0.8 });
      for (let i = 0; i < (field.world === "moon" || field.night ? 90 : 9); i += 1) {
        const star = field.world === "moon" || field.night;
        const item = new Mesh(star ? new SphereGeometry(0.22, 4, 3) : new SphereGeometry(2 + random() * 2.4, 10, 7), high);
        item.position.set(-40 + random() * 180, 26 + random() * 36, -55 - random() * 20);
        if (!star) item.scale.y = 0.45;
        scenery.add(item);
      }
      if (field.world === "moon") {
        const earth = new Mesh(new CircleGeometry(5, 40), new MeshBasicMaterial({ color: "#4d93e8", fog: false }));
        earth.position.set(72, 40, -60);
        scenery.add(earth);
      }
    }
  };

  return {
    render(frame: FrameView<TankState>) {
      const { previous, current, alpha } = frame;
      if (current.field !== fieldIndex) {
        build(current);
        lastEvent = current.events.at(-1)?.id ?? 0;
      }
      if (current.shots === 0 && lastEvent > (current.events.at(-1)?.id ?? 0)) lastEvent = 0;
      const dt = Math.min(0.05, Math.max(0, frame.time - lastTime));
      lastTime = frame.time;
      if (current.ground !== shownGround) {
        land!.update(current.ground);
        shownGround = current.ground;
      }
      current.tanks.forEach((tank, side) => {
        const model = tanks[side as 0 | 1];
        model.group.position.set(tank.x, tank.y, -0.2);
        model.pivot.rotation.z = (tank.angle * Math.PI) / 180;
        model.group.scale.set(facing(side as 0 | 1), 1, 1);
        // A knocked-out tank keels over.
        model.group.rotation.z = tank.health === 0 ? 0.35 : 0;
      });
      const shot = current.shot;
      shell.visible = shot !== null;
      if (shot) {
        const was = previous.shot ?? shot;
        shell.position.set(was.x + (shot.x - was.x) * alpha, was.y + (shot.y - was.y) * alpha, 0);
      }
      const blast = current.blast;
      flash.visible = blast !== null && blast.age < 0.5;
      if (blast && flash.visible) {
        flash.position.set(blast.x, blast.y, 0);
        flash.scale.setScalar(blast.radius * Math.min(1, 0.3 + blast.age * 3));
      }
      const matrix = new Matrix4();
      let used = 0;
      for (let i = 1; i < frame.aimPath.length && used < AIM_DOTS; i += 1) {
        if (i % 2) continue;
        dots.setMatrixAt(used++, matrix.makeTranslation(frame.aimPath[i]!.x, frame.aimPath[i]!.y, 0));
      }
      dots.count = used;
      dots.instanceMatrix.needsUpdate = true;
      trail.visible = frame.scienceView || current.phase !== "flying";
      const stride = Math.max(1, Math.ceil(current.trail.length / TRAIL_DOTS));
      let marks = 0;
      for (let i = 0; i < current.trail.length && marks < TRAIL_DOTS; i += stride) trail.setMatrixAt(marks++, matrix.makeTranslation(current.trail[i]!.x, current.trail[i]!.y, 0));
      trail.count = marks;
      trail.instanceMatrix.needsUpdate = true;
      // Flags and smoke show which way the wind blows and how hard.
      const strength = Math.min(1, Math.abs(field.wind) / 20);
      for (const item of flags) {
        const x = item.userData.x as number;
        const base = groundHeight(current.ground, x);
        const cloth = (item as Mesh).geometry.type === "PlaneGeometry";
        item.position.set(x, base + (cloth ? 4.3 : 2.5), -3.5);
        if (!cloth) continue;
        item.scale.x = field.wind < 0 ? -1 : 1;
        item.rotation.z = -(1 - strength) * 1.3 * Math.sign(item.scale.x);
        const points = (item as Mesh).geometry.getAttribute("position") as BufferAttribute;
        for (let i = 0; i < points.count; i += 1) points.setZ(i, frame.reducedMotion ? 0 : Math.sin(frame.time * 8 - points.getX(i) * 3) * points.getX(i) * 0.12 * strength);
        points.needsUpdate = true;
      }
      smoke.visible = strength > 0 && battlefieldOf(current.field).world !== "moon" && QUALITY[stage.quality].decorations;
      if (smoke.visible) {
        for (let i = 0; i < SMOKE; i += 1) {
          const age = ((frame.reducedMotion ? 0 : frame.time * 0.35) + i / SMOKE) % 1;
          const from = [30, 50, 70][i % 3]!;
          const size = 0.4 + age;
          smoke.setMatrixAt(i, matrix.makeScale(size, size, size).setPosition(from + field.wind * age * 0.55, groundHeight(current.ground, from) + 6 + age * 2.5 + Math.sin(i) * 0.4, -3.5));
        }
        smoke.instanceMatrix.needsUpdate = true;
      }
      for (const event of current.events) {
        if (event.id <= lastEvent) continue;
        lastEvent = event.id;
        if (frame.reducedMotion || event.effect !== "splash" || !blast) continue;
        const theme = themeOf(field);
        stage.burst(new Vector3(blast.x, blast.y + 0.5, 0), 70 + SHELLS[current.tanks[current.turn].shell]!.radius * 8, ["#ffd23f", "#ff7a1a", theme.top], 9);
      }
      if (frame.celebrating && !frame.reducedMotion && Math.floor(frame.time * 2) !== Math.floor((frame.time - dt) * 2)) {
        const winner = current.tanks[current.winner ?? 0];
        stage.burst(new Vector3(winner.x, winner.y + 5, 0), 40, ["#ffd23f", "#ff8fb1", "#7ab8ff"], 7);
      }
      stage.animate(dt);
      stage.draw(frame.camera);
    },
    groundPoint: (x, y) => stage.pickWall(x, y),
    screenPoint: (point) => stage.project(new Vector3(point.x, point.y, 0)),
    resize: (width, height, ratio) => stage.resize(width, height, ratio),
    setQuality(next) {
      if (next === stage.quality) return;
      stage.setQuality(next);
      fieldIndex = -1;
    },
    dispose: () => stage.dispose(),
  };
}
