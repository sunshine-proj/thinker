import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DirectionalLight,
  DynamicDrawUsage,
  Fog,
  HemisphereLight,
  Material,
  Mesh,
  PCFShadowMap,
  PerspectiveCamera,
  Points,
  PointsMaterial,
  Raycaster,
  Scene,
  SRGBColorSpace,
  Texture,
  Vector2,
  Vector3,
  WebGLRenderer,
  type Object3D,
} from "three";
import { FIELD_OF_VIEW, type CameraPose } from "../camera";
import { QUALITY, type QualityLevel } from "../quality";
import type { PlanPoint } from "../types";

/**
 * The Three.js side shared by every 3D game (ROADMAP tasks 220, 222, 226): renderer, camera, lights, particles,
 * picking, resizing and cleanup. Games add their own meshes to `scene`. Nothing here decides anything about play.
 */
export interface Look {
  readonly sky: string;
  readonly ground: string;
  readonly sun: string;
  readonly sunStrength: number;
  readonly fillStrength: number;
}

/** Frees every geometry, material and texture below an object, and removes its children. */
export function disposeTree(root: Object3D): void {
  root.traverse((object) => {
    const mesh = object as Mesh;
    mesh.geometry?.dispose();
    const materials: Material[] = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
    for (const material of materials) {
      for (const value of Object.values(material)) if (value instanceof Texture) value.dispose();
      material.dispose();
    }
  });
  root.clear();
}

const MAX_PARTICLES = 160;

interface Spark {
  readonly position: Vector3;
  readonly velocity: Vector3;
  life: number;
}

/** `unit` scales the particles for scenes much larger or smaller than a mini-golf course. */
export function createStage(canvas: HTMLCanvasElement, initial: QualityLevel, unit = 1) {
  let quality = initial;
  const renderer = new WebGLRenderer({ canvas, antialias: QUALITY[initial].antialias, powerPreference: "high-performance" });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  const scene = new Scene();
  const camera = new PerspectiveCamera(FIELD_OF_VIEW, 16 / 9, 0.05 * Math.max(1, unit / 2), 800);
  const hemisphere = new HemisphereLight("#ffffff", "#446644", 1.2);
  const sun = new DirectionalLight("#fff4d6", 2);
  sun.position.set(2, 9, -3);
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.02;
  scene.add(hemisphere, sun, sun.target);

  const positions = new BufferAttribute(new Float32Array(MAX_PARTICLES * 3), 3).setUsage(DynamicDrawUsage);
  const colours = new BufferAttribute(new Float32Array(MAX_PARTICLES * 3), 3).setUsage(DynamicDrawUsage);
  const sparkGeometry = new BufferGeometry().setAttribute("position", positions).setAttribute("color", colours);
  const sparkMaterial = new PointsMaterial({ size: 0.09 * unit, vertexColors: true, transparent: true, depthWrite: false, blending: AdditiveBlending });
  const sparkPoints = new Points(sparkGeometry, sparkMaterial);
  sparkPoints.frustumCulled = false;
  scene.add(sparkPoints);
  let sparks: Spark[] = [];
  let seed = 1;
  const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  let size = { width: 1, height: 1, ratio: 1 };

  const applySize = () => {
    renderer.setPixelRatio(Math.min(size.ratio, QUALITY[quality].pixelRatio));
    renderer.setSize(size.width, size.height, false);
    camera.aspect = size.width / size.height;
    camera.updateProjectionMatrix();
  };
  const applyQuality = () => {
    const settings = QUALITY[quality];
    renderer.shadowMap.enabled = settings.shadowMap > 0;
    renderer.shadowMap.type = PCFShadowMap;
    sun.castShadow = settings.shadowMap > 0;
    if (settings.shadowMap > 0 && sun.shadow.mapSize.width !== settings.shadowMap) {
      sun.shadow.mapSize.set(settings.shadowMap, settings.shadowMap);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
    }
    applySize();
  };
  applyQuality();

  return {
    scene,
    camera,
    get quality() {
      return quality;
    },
    setQuality(next: QualityLevel) {
      if (next === quality) return;
      quality = next;
      applyQuality();
    },
    setLook(look: Look, center: PlanPoint, radius: number) {
      scene.background = new Color(look.sky);
      scene.fog = new Fog(look.sky, radius * 4, radius * 12);
      hemisphere.color.set(look.sky).lerp(new Color("#ffffff"), 0.6);
      hemisphere.groundColor.set(look.ground);
      hemisphere.intensity = look.fillStrength;
      sun.color.set(look.sun);
      sun.intensity = look.sunStrength;
      sun.position.set(center.x + 0.6 * radius, 1.8 * radius, center.y - radius);
      sun.target.position.set(center.x, 0, center.y);
      const shadow = sun.shadow.camera;
      shadow.left = shadow.bottom = -radius * 1.4;
      shadow.right = shadow.top = radius * 1.4;
      shadow.far = 6 * radius;
      shadow.updateProjectionMatrix();
    },
    resize(width: number, height: number, ratio: number) {
      size = { width: Math.max(1, width), height: Math.max(1, height), ratio };
      applySize();
    },
    burst(at: Vector3, count: number, palette: readonly string[], speed: number) {
      const allowed = Math.min(count, QUALITY[quality].particles);
      for (let i = 0; i < allowed; i += 1) {
        const angle = random() * Math.PI * 2;
        const out = random() * speed * 0.6;
        const spark = { position: at.clone(), velocity: new Vector3(Math.cos(angle) * out, speed * (0.4 + random()), Math.sin(angle) * out), life: 0.7 + random() * 0.7 };
        sparks.push(spark);
        const tint = new Color(palette[i % palette.length]!);
        colours.setXYZ((sparks.length - 1) % MAX_PARTICLES, tint.r, tint.g, tint.b);
      }
      sparks = sparks.slice(-MAX_PARTICLES);
      colours.needsUpdate = true;
    },
    /** Advances the particles, which are decoration only. */
    animate(dt: number) {
      sparks = sparks.filter((spark) => (spark.life -= dt) > 0);
      sparks.forEach((spark, i) => {
        spark.velocity.y -= 3 * unit * dt;
        spark.position.addScaledVector(spark.velocity, dt);
        positions.setXYZ(i, spark.position.x, spark.position.y, spark.position.z);
      });
      sparkGeometry.setDrawRange(0, sparks.length);
      positions.needsUpdate = true;
    },
    clearParticles() {
      sparks = [];
    },
    draw(pose: CameraPose) {
      camera.position.set(pose.position.x, pose.position.y, pose.position.z);
      camera.lookAt(pose.target.x, pose.target.y, pose.target.z);
      renderer.render(scene, camera);
    },
    /** First point of `surfaces` under the pointer, in plan coordinates; falls back to the ground plane y = 0. */
    pick(ndcX: number, ndcY: number, surfaces: readonly Object3D[]): PlanPoint | null {
      camera.updateMatrixWorld();
      const ray = new Raycaster();
      ray.setFromCamera(new Vector2(ndcX, ndcY), camera);
      const hit = ray.intersectObjects([...surfaces], false)[0];
      if (hit) return { x: hit.point.x, y: hit.point.z };
      const { origin, direction } = ray.ray;
      if (direction.y >= -1e-4) return null;
      const t = -origin.y / direction.y;
      return { x: origin.x + direction.x * t, y: origin.z + direction.z * t };
    },
    /** The point under the pointer on the upright plane z = 0, as (x, height), for scenes seen from the side. */
    pickWall(ndcX: number, ndcY: number): PlanPoint | null {
      camera.updateMatrixWorld();
      const ray = new Raycaster();
      ray.setFromCamera(new Vector2(ndcX, ndcY), camera);
      const { origin, direction } = ray.ray;
      if (Math.abs(direction.z) < 1e-4) return null;
      const t = -origin.z / direction.z;
      return t > 0 ? { x: origin.x + direction.x * t, y: origin.y + direction.y * t } : null;
    },
    project(world: Vector3): { x: number; y: number } {
      camera.updateMatrixWorld();
      const point = world.clone().project(camera);
      return { x: point.x, y: point.y };
    },
    dispose() {
      disposeTree(scene);
      sun.shadow.map?.dispose();
      renderer.renderLists.dispose();
      renderer.dispose();
    },
  };
}

export type Stage = ReturnType<typeof createStage>;
