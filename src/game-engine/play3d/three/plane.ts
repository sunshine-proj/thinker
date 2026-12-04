import {
  BoxGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DynamicDrawUsage,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  OctahedronGeometry,
  Quaternion,
  RingGeometry,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  TorusGeometry,
  Vector3,
  type BufferGeometry,
  type Object3D,
} from "three";
import type { Particle } from "../../arcade/art/motion";
import { QUALITY } from "../quality";
import { STAGE_UNIT, stageToPlan, type StagePlane } from "../stageRules";
import type { FrameView, GameView, Sound3D, ViewOptions } from "../types";
import { createStage, disposeTree, type Stage } from "./stage";

/**
 * The shared scene builder for games whose rules work on the flat stage (ROADMAP task 277). A game builds its models
 * once per level with the kit and moves them each frame. Positions and sizes are given in stage pixels, as the rules
 * use them; `lift` is the depth towards the viewer of a wall scene, or the height above a floor scene, also in pixels.
 */
export interface StagePoint {
  readonly x: number;
  readonly y: number;
}

export type ThemeId = "day" | "evening" | "night" | "space" | "sea" | "deep" | "lab" | "snow" | "desert";

const THEMES: Readonly<Record<ThemeId, { sky: string; ground: string; sun: number; fill: number; decor: "hills" | "stars" | "bubbles" | "panels" | "none" }>> = {
  day: { sky: "#a9ddff", ground: "#4f9d57", sun: 2.1, fill: 1.4, decor: "hills" },
  evening: { sky: "#f6b58c", ground: "#6d5a8c", sun: 1.9, fill: 1.3, decor: "hills" },
  night: { sky: "#1b2250", ground: "#26305e", sun: 2.8, fill: 2.8, decor: "stars" },
  space: { sky: "#070b1d", ground: "#1a2148", sun: 2.8, fill: 2.4, decor: "stars" },
  sea: { sky: "#8fd3f4", ground: "#2e7fb8", sun: 2, fill: 1.4, decor: "bubbles" },
  deep: { sky: "#0b3556", ground: "#0a2c46", sun: 1.6, fill: 1.6, decor: "bubbles" },
  lab: { sky: "#d9e2f3", ground: "#8c97b8", sun: 1.9, fill: 1.4, decor: "panels" },
  snow: { sky: "#cfeaff", ground: "#eef6ff", sun: 1.8, fill: 1.3, decor: "hills" },
  desert: { sky: "#ffd9a0", ground: "#d99a55", sun: 2.1, fill: 1.3, decor: "hills" },
};

export interface Label {
  readonly sprite: Sprite;
  set(text: string): void;
  at(x: number, y: number, lift?: number): void;
}

export interface Dots {
  readonly mesh: InstancedMesh;
  /** Shows these points; `size` scales one by one. */
  set(points: readonly StagePoint[], size?: (index: number) => number, lift?: number): void;
}

export function createKit(plane: StagePlane, stage: Stage, root: Group) {
  const u = (pixels: number) => pixels / STAGE_UNIT;
  const pos = (x: number, y: number, lift = 0): Vector3 => {
    const p = stageToPlan(plane, { x, y });
    return plane === "wall" ? new Vector3(p.x, p.y, u(lift)) : new Vector3(p.x, u(lift), p.y);
  };
  const materials = new Map<string, MeshLambertMaterial>();
  /** A lit material. Shared by colour, so do not change one that came from here; use `own` for that. */
  const paint = (colour: string) => {
    let found = materials.get(colour);
    if (!found) materials.set(colour, (found = new MeshLambertMaterial({ color: colour })));
    return found;
  };
  const own = (colour: string, opacity = 1) => new MeshLambertMaterial({ color: colour, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 });
  const flat = (colour: string, opacity = 1) => new MeshBasicMaterial({ color: colour, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 });

  const mesh = (geometry: BufferGeometry, material: MeshLambertMaterial | MeshBasicMaterial | string, parent: Object3D = root) => {
    const made = new Mesh(geometry, typeof material === "string" ? paint(material) : material);
    made.castShadow = made.receiveShadow = true;
    parent.add(made);
    return made;
  };
  type Fill = MeshLambertMaterial | MeshBasicMaterial | string;
  /** Sizes are stage pixels: `w` across, `h` up the stage, `d` the third direction. */
  const box = (fill: Fill, w: number, h: number, d: number, parent?: Object3D) => mesh(plane === "wall" ? new BoxGeometry(u(w), u(h), u(d)) : new BoxGeometry(u(w), u(d), u(h)), fill, parent);
  const ball = (fill: Fill, radius: number, parent?: Object3D) => mesh(new SphereGeometry(u(radius), 22, 16), fill, parent);
  /** A cylinder standing up in the world. */
  const can = (fill: Fill, radius: number, height: number, parent?: Object3D, top = radius) => mesh(new CylinderGeometry(u(top), u(radius), u(height), 22), fill, parent);
  const cone = (fill: Fill, radius: number, height: number, parent?: Object3D) => mesh(new ConeGeometry(u(radius), u(height), 18), fill, parent);
  /** A flat round plate lying in the stage plane. */
  const disc = (fill: Fill, radius: number, parent?: Object3D) => {
    const made = mesh(new CircleGeometry(u(radius), 40), fill, parent);
    if (plane === "floor") made.rotation.x = -Math.PI / 2;
    made.castShadow = false;
    return made;
  };
  const ring = (fill: Fill, radius: number, thickness: number, parent?: Object3D) => {
    const made = mesh(new TorusGeometry(u(radius), u(thickness), 10, 48), fill, parent);
    if (plane === "floor") made.rotation.x = -Math.PI / 2;
    made.castShadow = false;
    return made;
  };
  const place = <T extends Object3D>(object: T, x: number, y: number, lift = 0): T => {
    object.position.copy(pos(x, y, lift));
    return object;
  };
  /** Turns an object in the stage plane by an angle measured as the rules do: clockwise on screen, radians. */
  const turn = (object: Object3D, angle: number) => {
    if (plane === "wall") object.rotation.z = -angle;
    else object.rotation.y = -angle;
  };
  const group = (parent: Object3D = root) => {
    const made = new Group();
    parent.add(made);
    return made;
  };

  const up = new Vector3(0, 1, 0);
  const direction = new Vector3();
  /** A rod between two stage points, for arms, ropes, beams and arrows. */
  const rod = (fill: Fill, thickness: number, parent?: Object3D) => {
    const made = mesh(new CylinderGeometry(1, 1, 1, 10), fill, parent);
    return {
      mesh: made,
      span(from: StagePoint, to: StagePoint, liftFrom = 0, liftTo = liftFrom, width = thickness) {
        const a = pos(from.x, from.y, liftFrom);
        const b = pos(to.x, to.y, liftTo);
        direction.subVectors(b, a);
        const length = direction.length();
        made.visible = length > 1e-4;
        if (!made.visible) return;
        made.position.copy(a).addScaledVector(direction, 0.5);
        made.scale.set(u(width) / 2, length, u(width) / 2);
        made.quaternion.copy(new Quaternion().setFromUnitVectors(up, direction.normalize()));
      },
    };
  };
  /** An arrow between two stage points. */
  const arrow = (colour: string, width: number, parent?: Object3D) => {
    const holder = group(parent);
    const shaft = rod(flat(colour), width, holder);
    const head = mesh(new ConeGeometry(u(width * 1.3), u(width * 3), 10), flat(colour), holder);
    return {
      object: holder,
      span(from: StagePoint, to: StagePoint, lift = 0) {
        const a = pos(from.x, from.y, lift);
        const b = pos(to.x, to.y, lift);
        direction.subVectors(b, a);
        const length = direction.length();
        holder.visible = length > u(width);
        if (!holder.visible) return;
        direction.normalize();
        shaft.span(from, to, lift);
        head.position.copy(b);
        head.quaternion.copy(new Quaternion().setFromUnitVectors(up, direction));
      },
    };
  };

  const dots = (colour: string, radius: number, most: number, parent: Object3D = root): Dots => {
    const made = new InstancedMesh(new SphereGeometry(u(radius), 8, 6), new MeshBasicMaterial({ color: "#ffffff" }), most);
    made.instanceMatrix.setUsage(DynamicDrawUsage);
    made.frustumCulled = false;
    const tint = new Color(colour);
    for (let i = 0; i < most; i += 1) made.setColorAt(i, tint);
    made.count = 0;
    parent.add(made);
    const matrix = new Matrix4();
    return {
      mesh: made,
      set(points, size, lift = 0) {
        const count = Math.min(most, points.length);
        for (let i = 0; i < count; i += 1) {
          const scale = size?.(i) ?? 1;
          made.setMatrixAt(i, matrix.makeScale(scale, scale, scale).setPosition(pos(points[i]!.x, points[i]!.y, lift)));
        }
        made.count = count;
        made.instanceMatrix.needsUpdate = true;
      },
    };
  };

  /** The rules' own particles (confetti, dust, splashes), in their own colours. */
  const bits = (most = 160, parent: Object3D = root) => {
    const made = new InstancedMesh(new OctahedronGeometry(u(1)), new MeshBasicMaterial({ color: "#ffffff" }), most);
    made.instanceMatrix.setUsage(DynamicDrawUsage);
    made.frustumCulled = false;
    const tint = new Color();
    for (let i = 0; i < most; i += 1) made.setColorAt(i, tint);
    made.count = 0;
    parent.add(made);
    const matrix = new Matrix4();
    return (particles: readonly Particle[], lift = 20) => {
      const count = Math.min(most, particles.length);
      for (let i = 0; i < count; i += 1) {
        const bit = particles[i]!;
        const size = bit.size * Math.max(0, 1 - bit.age / bit.life);
        made.setMatrixAt(i, matrix.makeScale(size, size, size).setPosition(pos(bit.x, bit.y, lift)));
        made.setColorAt(i, tint.set(bit.colour));
      }
      made.count = count;
      made.instanceMatrix.needsUpdate = true;
      if (made.instanceColor) made.instanceColor.needsUpdate = true;
    };
  };

  /** A short text that faces the camera. `size` is its height in stage pixels. */
  const label = (text: string, size = 20, colour = "#1d2440", background = "rgb(255 255 255 / 88%)", parent: Object3D = root): Label => {
    const canvas = document.createElement("canvas");
    const sprite = new Sprite(new SpriteMaterial({ transparent: true, depthTest: false, fog: false }));
    sprite.renderOrder = 5;
    parent.add(sprite);
    let shown: string | null = null;
    const set = (next: string) => {
      if (next === shown) return;
      shown = next;
      sprite.visible = next !== "";
      const context = canvas.getContext("2d");
      if (!context || !next) return;
      const font = "700 44px 'DM Sans', system-ui, sans-serif";
      context.font = font;
      canvas.width = Math.ceil(context.measureText(next).width) + 36;
      canvas.height = 64;
      context.font = font;
      context.fillStyle = background;
      context.beginPath();
      context.roundRect(0, 0, canvas.width, canvas.height, 24);
      context.fill();
      context.fillStyle = colour;
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText(next, canvas.width / 2, canvas.height / 2 + 2);
      sprite.material.map?.dispose();
      const texture = new CanvasTexture(canvas);
      texture.colorSpace = SRGBColorSpace;
      sprite.material.map = texture;
      sprite.material.needsUpdate = true;
      sprite.scale.set((u(size) * canvas.width) / canvas.height, u(size), 1);
    };
    set(text);
    return { sprite, set, at: (x, y, lift = 0) => sprite.position.copy(pos(x, y, lift)) };
  };

  /** A friendly round creature with two eyes, `radius` pixels, looking at the viewer. */
  const critter = (colour: string, radius: number, parent?: Object3D) => {
    const body = group(parent);
    ball(colour, radius, body);
    const towards = plane === "wall" ? new Vector3(0, 0.25, 0.92) : new Vector3(0, 0.75, 0.62);
    for (const side of [-1, 1]) {
      const eye = ball("#ffffff", radius * 0.28, body);
      eye.position.set(u(side * radius * 0.36), 0, 0).addScaledVector(towards, u(radius * 0.9));
      const pupil = ball("#1d2440", radius * 0.13, body);
      pupil.position.set(u(side * radius * 0.36), 0, 0).addScaledVector(towards, u(radius * 1.12));
    }
    return body;
  };
  /** Feedback in words: a few centred lines starting at stage point (x, y), wrapped at `chars` characters. */
  const caption = (x: number, y: number, chars = 40, size = 19, lift = 90) => {
    const rows = [0, 1, 2, 3, 4, 5, 6].map(() => label("", size));
    let shown: string | null = null;
    return (text: string) => {
      if (text === shown) return;
      shown = text;
      const lines: string[] = [];
      for (const word of text.split(" ")) {
        const last = lines[lines.length - 1];
        if (last !== undefined && `${last} ${word}`.length <= chars) lines[lines.length - 1] = `${last} ${word}`;
        else lines.push(word);
      }
      rows.forEach((row, index) => {
        row.set(lines[index] ?? "");
        row.at(x, y + index * size * 1.18, lift);
      });
    };
  };
  /** A tree standing on the stage point. */
  const tree = (x: number, y: number, size: number, lift = -40, leaves = "#2f8f4e") => {
    const made = group();
    can("#8b5a2b", size * 0.09, size * 0.4, made).position.y = u(size * 0.2);
    cone(leaves, size * 0.34, size * 0.8, made).position.y = u(size * 0.75);
    return place(made, x, y, lift);
  };
  /** The ground of a wall scene: everything below stage height `y`. It hides whatever is drawn down there with less lift than `front`. */
  const ground = (y: number, colour: string, depth = 200, front = 60) => place(box(colour, 1600, 600, depth), 480, y + 300, front - depth / 2);
  /** The table or field of a floor scene, its top at height 0. */
  const field = (colour: string, w = 960, h = 540) => place(box(colour, w, h, 20), 480, 270, -10);

  return { plane, stage, root, u, pos, paint, own, flat, mesh, box, ball, can, cone, disc, ring, rod, arrow, dots, bits, label, caption, place, turn, group, critter, tree, ground, field };
}

export type Kit = ReturnType<typeof createKit>;

export interface PlaneSpec<State> {
  readonly plane: StagePlane;
  readonly theme: ThemeId | ((level: number) => ThemeId);
  /** Builds a level's models and returns what moves them every frame. */
  build(kit: Kit, level: number, state: State): (frame: FrameView<State>) => void;
  /** Where on the stage the newest sound happened, for a burst of particles; null for none. */
  burst?(state: State, effect: Sound3D["effect"], level: number): StagePoint | null;
  /** Recent sound events (the same as the rules'), which drive the bursts. */
  events?(state: State): readonly { readonly id: number; readonly effect: Sound3D["effect"] }[];
}

const BURSTS: Partial<Record<Sound3D["effect"], readonly string[]>> = {
  catch: ["#ffd23f", "#2bd98a", "#ffffff"],
  star: ["#ffd23f", "#ffffff"],
  splash: ["#ff9a3c", "#ffd23f", "#ffffff"],
  pop: ["#ff8fb1", "#ffffff", "#7ab8ff"],
};

export function createPlaneView<State>(options: ViewOptions, spec: PlaneSpec<State>): GameView<State> {
  const stage = createStage(options.canvas, options.quality, 2.4);
  const root = new Group();
  const marks = new Group();
  stage.scene.add(root, marks);
  const { plane } = spec;
  let update: ((frame: FrameView<State>) => void) | null = null;
  let built = -1;
  let lastEvent = 0;
  let lastTime = 0;

  const guess = new Mesh(new RingGeometry(0.28, 0.42, 28), new MeshBasicMaterial({ color: "#ff5db1", depthTest: false, side: 2 }));
  const answer = new Mesh(new OctahedronGeometry(0.3), new MeshBasicMaterial({ color: "#ffd23f", depthTest: false }));
  guess.renderOrder = answer.renderOrder = 6;
  if (plane === "floor") guess.rotation.x = -Math.PI / 2;
  marks.add(guess, answer);

  const backdrop = (kit: Kit, theme: (typeof THEMES)[ThemeId], level: number) => {
    if (!QUALITY[stage.quality].decorations) return;
    let seed = level * 977 + 13;
    const random = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
    const floorY = plane === "wall" ? 0 : -0.8;
    if (theme.decor === "stars") {
      const stars = new InstancedMesh(new SphereGeometry(0.05, 4, 3), new MeshBasicMaterial({ color: "#e8eeff", fog: false }), 160);
      const matrix = new Matrix4();
      for (let i = 0; i < 160; i += 1) {
        const x = -24 + random() * 48;
        const other = -6 + random() * 22;
        stars.setMatrixAt(i, plane === "wall" ? matrix.makeTranslation(x, other, -7 - random() * 3) : matrix.makeTranslation(x, -3 - random(), other - 8));
      }
      kit.root.add(stars);
    } else if (theme.decor === "hills" && plane === "wall") {
      for (let i = 0; i < 9; i += 1) {
        const size = 1.5 + random() * 3;
        const hill = kit.mesh(new SphereGeometry(size, 20, 10), new MeshLambertMaterial({ color: new Color(theme.ground).lerp(new Color(theme.sky), 0.45) }));
        hill.position.set(-20 + i * 5 + random() * 2, floorY, -9 - random() * 4);
        hill.scale.y = 0.55;
        hill.castShadow = false;
      }
      for (let i = 0; i < 6; i += 1) {
        const cloud = kit.mesh(new SphereGeometry(0.5 + random() * 0.6, 12, 8), new MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.8 }));
        cloud.position.set(-18 + i * 7 + random() * 3, 10 + random() * 4, -10);
        cloud.scale.set(1.8, 0.6, 0.6);
        cloud.castShadow = false;
      }
    } else if (theme.decor === "bubbles") {
      for (let i = 0; i < 24; i += 1) {
        const bubble = kit.mesh(new SphereGeometry(0.08 + random() * 0.18, 10, 8), new MeshBasicMaterial({ color: "#d6f3ff", transparent: true, opacity: 0.35 }));
        bubble.position.set(-13 + random() * 26, plane === "wall" ? random() * 13 : -0.4, plane === "wall" ? -3 - random() * 4 : -7 + random() * 14);
        bubble.castShadow = false;
      }
    } else if (theme.decor === "panels" && plane === "wall") {
      for (let x = -16; x <= 16; x += 4) {
        const panel = kit.mesh(new BoxGeometry(3.8, 18, 0.2), x % 8 === 0 ? "#c8d3ea" : "#d2dcf0");
        panel.position.set(x, 7, -6);
        panel.castShadow = false;
      }
    }
    if (plane === "floor") {
      const under = kit.mesh(new BoxGeometry(80, 0.2, 60), theme.ground);
      under.position.set(0, -1.2, 0);
      under.castShadow = false;
    }
  };

  const build = (frame: FrameView<State>) => {
    built = frame.level;
    disposeTree(root);
    stage.clearParticles();
    const theme = THEMES[typeof spec.theme === "function" ? spec.theme(frame.level) : spec.theme];
    stage.setLook({ sky: theme.sky, ground: theme.ground, sun: "#fff4e0", sunStrength: theme.sun, fillStrength: theme.fill }, { x: 0, y: 0 }, 14);
    const kit = createKit(plane, stage, root);
    backdrop(kit, theme, frame.level);
    update = spec.build(kit, frame.level, frame.current);
    lastEvent = spec.events?.(frame.current).at(-1)?.id ?? 0;
  };

  const markAt = (object: Object3D, point: { x: number; y: number } | null) => {
    object.visible = point !== null;
    if (!point) return;
    if (plane === "wall") object.position.set(point.x, point.y, 1.4);
    else object.position.set(point.x, 0.6, point.y);
  };

  return {
    render(frame) {
      const dt = Math.min(0.05, Math.max(0, frame.time - lastTime));
      lastTime = frame.time;
      if (frame.level !== built) build(frame);
      const events = spec.events?.(frame.current) ?? [];
      const latest = events.at(-1)?.id ?? 0;
      // A restarted level counts its sounds from the beginning again.
      if (latest < lastEvent) lastEvent = 0;
      for (const event of events) {
        if (event.id <= lastEvent) continue;
        lastEvent = event.id;
        const colours = BURSTS[event.effect];
        const at = colours && !frame.reducedMotion ? spec.burst?.(frame.current, event.effect, frame.level) : null;
        if (at && colours) stage.burst(createKit(plane, stage, root).pos(at.x, at.y, 20), 36, colours, 3);
      }
      update!(frame);
      markAt(guess, frame.guess);
      markAt(answer, frame.answer);
      if (frame.celebrating && !frame.reducedMotion && Math.floor(frame.time * 2) !== Math.floor((frame.time - dt) * 2)) {
        stage.burst(new Vector3(-6 + ((Math.floor(frame.time * 2) * 5) % 13), plane === "wall" ? 9 : 1, plane === "wall" ? 1 : -2), 36, ["#ffd23f", "#ff8fb1", "#7ab8ff"], 3.5);
      }
      stage.animate(dt);
      stage.draw(frame.camera);
    },
    groundPoint: (x, y) => (plane === "wall" ? stage.pickWall(x, y) : stage.pick(x, y, [])),
    screenPoint: (point) => stage.project(plane === "wall" ? new Vector3(point.x, point.y, 0) : new Vector3(point.x, 0, point.y)),
    resize: (width, height, ratio) => stage.resize(width, height, ratio),
    setQuality(next) {
      if (next === stage.quality) return;
      stage.setQuality(next);
      built = -1;
    },
    dispose: () => stage.dispose(),
  };
}

