import { AdditiveBlending, BoxGeometry, Color, ConeGeometry, CylinderGeometry, DodecahedronGeometry, Fog, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, OctahedronGeometry, PlaneGeometry, SphereGeometry, TorusGeometry, Vector3 } from "three";
import { QUALITY } from "../../../game-engine/play3d/quality";
import { createStage, disposeTree } from "../../../game-engine/play3d/three/stage";
import type { FrameView, GameView, ViewOptions } from "../../../game-engine/play3d/types";
import { PARTS, createStack, downrangeOf, heightOf, massProperties, orbitOf, thrustOf, thrustToWeight, type Craft, type World } from "../../../physics/astronomy/launch";
import { missionOf, worldOf } from "./missions";
import { ORBIT_VIEW_HEIGHT, buildHeights, squeeze, trayPoint, type RocketState } from "./game";

/** The hangar and flight scene. It only reads game states; flight is in launch.ts and waterRocket.ts. */
const SMOKE = 90;
const DOTS = 140;
const SKIES: Readonly<Record<string, string>> = { home: "#9fd8ff", moon: "#070b1d", mars: "#e7a77c", asteroid: "#05060f" };
const GROUNDS: Readonly<Record<string, string>> = { home: "#4cae4f", moon: "#a9afc2", mars: "#c4633a", asteroid: "#7d7268" };
const SPACE = new Color("#070b1d");
const ORBIT_DOTS = 160;
/** Seconds a dropped stage stays in sight. */
const DEBRIS_SECONDS = 2.5;

const solid = (colour: string) => new MeshLambertMaterial({ color: colour });

/** One part, with its bottom at y = 0. Each kind has its own shape, so colour is never the only cue. */
function buildPart(id: string, paint: string): Group {
  const part = PARTS[id]!;
  const group = new Group();
  const add = (mesh: Mesh, y: number) => {
    mesh.position.y = y;
    mesh.castShadow = true;
    group.add(mesh);
    return mesh;
  };
  const length = Math.max(0.4, part.length);
  if (part.kind === "engine") {
    add(new Mesh(new CylinderGeometry(id === "boost" ? 0.42 : 0.26, id === "boost" ? 0.68 : id === "vacuum" ? 0.62 : 0.46, length * 0.65, 18), solid(id === "vacuum" ? "#8a93ab" : "#454a5c")), length * 0.33);
    add(new Mesh(new CylinderGeometry(0.62, 0.62, length * 0.35, 20), solid(paint)), length * 0.83);
  } else if (part.kind === "tank") {
    add(new Mesh(new CylinderGeometry(0.62, 0.62, length, 22), solid(paint)), length / 2);
    for (let y = 0.2; y < length; y += id === "large" ? 0.85 : 1.2) add(new Mesh(new TorusGeometry(0.63, 0.04, 6, 24), solid("#e0452f")), y).rotation.x = Math.PI / 2;
  } else if (part.kind === "decoupler") add(new Mesh(new CylinderGeometry(0.66, 0.66, length, 20), solid("#ffd23f")), length / 2);
  else if (part.kind === "chute") add(new Mesh(new SphereGeometry(0.45, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), solid("#ff7a1a")), 0);
  else if (part.kind === "payload") {
    if (id === "capsule") {
      add(new Mesh(new CylinderGeometry(0.32, 0.64, length, 20), solid("#b9c2d8")), length / 2);
      add(new Mesh(new SphereGeometry(0.17, 10, 8), solid("#19b5b0")), length * 0.55).position.z = 0.44;
    } else add(new Mesh(new ConeGeometry(0.62, length, 22), solid("#e0452f")), length / 2);
  } else {
    const legs = part.kind === "legs";
    const big = id === "big-fins" ? 1.35 : 1;
    for (const side of [-1, 1]) {
      const fin = add(new Mesh(new BoxGeometry(legs ? 0.14 : 0.6 * big, legs ? 1.3 : 0.9 * big, 0.12), solid(legs ? "#454a5c" : "#e0452f")), legs ? 0.15 : 0.4);
      fin.position.x = side * (legs ? 0.95 : 0.62 + 0.28 * big);
      fin.rotation.z = side * (legs ? 0.5 : 0.35);
    }
  }
  return group;
}

function buildRocket(parts: readonly string[], paint: string): Group {
  const group = new Group();
  const heights = buildHeights(parts);
  parts.forEach((id, i) => {
    const part = buildPart(id, paint);
    part.position.y = PARTS[id]!.length > 0 ? heights[i]! : Math.max(0, heights[i]! - 1.4);
    group.add(part);
  });
  return group;
}

/** A picture of the whole world with the craft's path: round the world, the air, the orbit, and its high and low points. */
function buildGlobe(size: number) {
  const group = new Group();
  const surface = new MeshLambertMaterial({ color: "#3f8f57", fog: false });
  const globe = new Mesh(new SphereGeometry(size, 40, 28), surface);
  const air = new Mesh(new SphereGeometry(1, 40, 28), new MeshBasicMaterial({ color: "#9fd8ff", transparent: true, opacity: 0.22, fog: false, depthWrite: false }));
  const course = new InstancedMesh(new SphereGeometry(size * 0.022, 6, 4), new MeshBasicMaterial({ color: "#ffffff", fog: false }), ORBIT_DOTS);
  course.frustumCulled = false;
  // The craft is an arrow, the highest point of the path a ball and the lowest a diamond.
  const here = new Mesh(new ConeGeometry(size * 0.06, size * 0.18, 8), new MeshBasicMaterial({ color: "#ffd23f", fog: false }));
  const high = new Mesh(new SphereGeometry(size * 0.05, 10, 8), new MeshBasicMaterial({ color: "#ff8fb1", fog: false }));
  const low = new Mesh(new OctahedronGeometry(size * 0.065), new MeshBasicMaterial({ color: "#7df0ff", fog: false }));
  const flown = new InstancedMesh(new SphereGeometry(size * 0.016, 5, 4), new MeshBasicMaterial({ color: "#ff8a3d", fog: false }), DOTS);
  flown.frustumCulled = false;
  group.add(globe, air, course, flown, here, high, low);
  const matrix = new Matrix4();
  return {
    group,
    setWorld(world: World) {
      surface.color.set(GROUNDS[world.id]!);
      air.visible = world.airDensity > 0;
      air.scale.setScalar(size * (1 + world.airTop / world.radius));
    },
    /** `trail` holds distances along the ground and heights, m. */
    draw(world: World, craft: Craft, tilt: number, trail: readonly { readonly x: number; readonly y: number }[] = []) {
      const scale = size / world.radius;
      const marks = trail.slice(-DOTS);
      marks.forEach((point, i) => {
        // Distance along the ground is the angle round the world, measured from the pad at the top.
        const angle = Math.PI / 2 - point.x / world.radius;
        const r = (world.radius + point.y) * scale;
        flown.setMatrixAt(i, matrix.makeTranslation(r * Math.cos(angle), r * Math.sin(angle), 0.1));
      });
      flown.count = marks.length;
      flown.instanceMatrix.needsUpdate = true;
      // The arrow stands just outside the craft's place, so the ground does not hide it.
      const out = 1 + (size * 0.08) / Math.max(1, Math.hypot(craft.x, craft.y) * scale);
      here.position.set(craft.x * scale * out, craft.y * scale * out, 0.2);
      here.rotation.z = Math.atan2(craft.y, craft.x) - Math.PI / 2 - tilt;
      const orbit = orbitOf(world, craft);
      const at = (angle: number) => orbit.latus / (1 + orbit.eccentricity * Math.cos(angle - orbit.argument));
      let used = 0;
      for (let i = 0; i < ORBIT_DOTS; i += 1) {
        const angle = (i / ORBIT_DOTS) * Math.PI * 2;
        const r = at(angle);
        if (r > world.radius && r < world.radius * 2.2) course.setMatrixAt(used++, matrix.makeTranslation(r * Math.cos(angle) * scale, r * Math.sin(angle) * scale, 0.1));
      }
      course.count = used;
      course.instanceMatrix.needsUpdate = true;
      for (const [mark, angle] of [[low, orbit.argument], [high, orbit.argument + Math.PI]] as const) {
        const r = at(angle);
        mark.visible = r > world.radius && r < world.radius * 2.2 && orbit.eccentricity > 0.01;
        mark.position.set(r * Math.cos(angle) * scale, r * Math.sin(angle) * scale, 0.15);
      }
    },
  };
}

export function createRocketView({ canvas, quality, cosmetics }: ViewOptions): GameView<RocketState> {
  const paint = cosmetics["Rocket paint"]?.colour ?? "#eef0f6";
  const stage = createStage(canvas, quality, 6);
  const scenery = new Group();
  const tray = new Group();
  const holder = new Group();
  const ghost = new Group();
  const flame = new Mesh(new ConeGeometry(0.45, 2.4, 14), new MeshBasicMaterial({ color: "#ffb02e", transparent: true, opacity: 0.85, blending: AdditiveBlending, depthWrite: false }));
  flame.rotation.x = Math.PI;
  const smoke = new InstancedMesh(new SphereGeometry(0.5, 7, 5), new MeshBasicMaterial({ color: "#e8e9f2", transparent: true, opacity: 0.45, depthWrite: false }), SMOKE);
  const path = new InstancedMesh(new SphereGeometry(0.2, 5, 4), new MeshBasicMaterial({ color: "#ffd23f", fog: false }), DOTS);
  const aim = new InstancedMesh(new SphereGeometry(0.25, 6, 4), new MeshBasicMaterial({ color: "#ffffff" }), 20);
  // Balance cues in the hangar: a ball marks the centre of mass, a diamond the centre of pressure.
  const massMark = new Mesh(new SphereGeometry(0.3, 14, 10), new MeshBasicMaterial({ color: "#ffd23f", depthTest: false }));
  const pressureMark = new Mesh(new OctahedronGeometry(0.36), new MeshBasicMaterial({ color: "#3d8bfd", depthTest: false }));
  const thrustArrow = new Mesh(new ConeGeometry(0.28, 1, 10), new MeshBasicMaterial({ color: "#2bd98a" }));
  const weightArrow = new Mesh(new ConeGeometry(0.28, 1, 10), new MeshBasicMaterial({ color: "#ff5d5d" }));
  weightArrow.rotation.x = Math.PI;
  massMark.renderOrder = pressureMark.renderOrder = 2;
  const canopy = new Mesh(new SphereGeometry(2.2, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2.4), new MeshLambertMaterial({ color: "#ff7a1a", side: 2 }));
  // A small map of the world and the path ahead, shown high up; and the large one the orbit camera looks at.
  const map = buildGlobe(3);
  const orbitScene = buildGlobe(8);
  orbitScene.group.position.set(0, ORBIT_VIEW_HEIGHT, 0);
  const debris = new Group();
  smoke.frustumCulled = path.frustumCulled = aim.frustumCulled = false;
  stage.scene.add(scenery, tray, holder, ghost, flame, smoke, path, aim, massMark, pressureMark, thrustArrow, weightArrow, canopy, map.group, orbitScene.group, debris);

  let missionIndex = -1;
  let holderKey = "";
  let ghostKey = "";
  let lastEvent = 0;
  let lastTime = 0;
  let puffs: { position: Vector3; age: number }[] = [];
  let shownParts: readonly string[] = [];
  let debrisAge = 0;
  const sky = new Color();

  const build = (state: RocketState) => {
    missionIndex = state.mission;
    const mission = missionOf(missionIndex);
    const world = worldOf(mission);
    stage.setLook({ sky: SKIES[world.id]!, ground: GROUNDS[world.id]!, sun: "#fff4e0", sunStrength: 2.2, fillStrength: 1.3 }, { x: 0, y: 0 }, 30);
    disposeTree(scenery);
    disposeTree(tray);
    stage.clearParticles();
    puffs = [];
    shownParts = [];
    disposeTree(debris);
    map.setWorld(world);
    orbitScene.setWorld(world);
    holderKey = ghostKey = "";
    const ground = new Mesh(new PlaneGeometry(900, 300), solid(GROUNDS[world.id]!));
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -0.05, -60);
    ground.receiveShadow = true;
    scenery.add(ground);
    const launchPad = new Mesh(new BoxGeometry(4.4, 0.2, 4), solid("#8a93ab"));
    launchPad.position.y = -0.04;
    scenery.add(launchPad);
    const pad = "pad" in mission ? mission.pad : undefined;
    if (pad) {
      const centre = squeeze(pad.at);
      const half = Math.max(1, (squeeze(pad.at + pad.halfWidth) - squeeze(pad.at - pad.halfWidth)) / 2);
      const deck = new Mesh(new BoxGeometry(half * 2, 0.3, 5), solid("#2bd98a"));
      deck.position.set(centre, 0.06, 0);
      const pole = new Mesh(new CylinderGeometry(0.1, 0.1, 4, 6), solid("#ffffff"));
      pole.position.set(centre, 2, -2.4);
      const flag = new Mesh(new PlaneGeometry(1.8, 1), new MeshBasicMaterial({ color: "#ff5d5d", side: 2 }));
      flag.position.set(centre + 0.9 * (mission.kind === "drop" ? 1 : -1), 3.5, -2.4);
      scenery.add(deck, pole, flag);
    }
    if (mission.kind === "launch") {
      mission.parts.forEach((id, i) => {
        const item = buildPart(id, paint);
        const at = trayPoint(i);
        const scale = Math.min(1, 1.2 / Math.max(0.4, PARTS[id]!.length));
        item.scale.setScalar(scale);
        item.position.set(at.x, at.y - (PARTS[id]!.length * scale) / 2, 0);
        const shelf = new Mesh(new BoxGeometry(2.4, 0.1, 1), solid("#8a93ab"));
        shelf.position.set(at.x, at.y - 0.72, 0);
        tray.add(item, shelf);
      });
      const ring = new Mesh(new TorusGeometry(0.95, 0.07, 8, 32), new MeshBasicMaterial({ color: "#ffd23f" }));
      ring.name = "chosen";
      tray.add(ring);
    }
    if (QUALITY[stage.quality].decorations) {
      let seed = missionIndex * 389 + 11;
      const random = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
      const rock = solid(world.id === "home" ? "#2f7d43" : world.id === "mars" ? "#a4502e" : "#767e9a");
      for (let i = 0; i < 40; i += 1) {
        const size = 0.6 + random() * 2.5;
        const item = new Mesh(world.id === "home" ? new ConeGeometry(size * 0.5, size * 1.6, 7) : new DodecahedronGeometry(size * 0.6), rock);
        item.position.set(-90 + random() * 200, size * 0.4, -14 - random() * 60);
        scenery.add(item);
      }
      if (world.id === "home") {
        const cloud = new MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.85, fog: false });
        for (let i = 0; i < 22; i += 1) {
          const item = new Mesh(new SphereGeometry(1.5 + random() * 2.5, 10, 7), cloud);
          item.position.set(-60 + random() * 120, 18 + random() * 80, -18 - random() * 20);
          item.scale.y = 0.4;
          scenery.add(item);
        }
      }
      const stars = new InstancedMesh(new SphereGeometry(0.18, 4, 3), new MeshBasicMaterial({ color: "#ffffff", fog: false }), 120);
      const high = world.airDensity === 0 ? 8 : squeeze(world.airTop);
      const matrix = new Matrix4();
      for (let i = 0; i < 120; i += 1) stars.setMatrixAt(i, matrix.makeTranslation(-90 + random() * 180, high + random() * 110, -40 - random() * 20));
      scenery.add(stars);
    }
  };

  const showStack = (parts: readonly string[], key: string) => {
    if (key === holderKey) return;
    holderKey = key;
    disposeTree(holder);
    holder.add(buildRocket(parts, paint));
  };

  return {
    render(frame: FrameView<RocketState>) {
      const { previous, current, alpha } = frame;
      if (current.mission !== missionIndex) {
        build(current);
        lastEvent = current.events.at(-1)?.id ?? 0;
      }
      if (current.clock === 0 && lastEvent > (current.events.at(-1)?.id ?? 0)) lastEvent = 0;
      const dt = Math.min(0.05, Math.max(0, frame.time - lastTime));
      lastTime = frame.time;
      const mix = (a: number, b: number) => a + (b - a) * alpha;
      const mission = missionOf(missionIndex);
      const world = worldOf(mission);
      const hangar = current.phase === "hangar";
      tray.visible = hangar;
      massMark.visible = pressureMark.visible = thrustArrow.visible = weightArrow.visible = hangar && current.build.length > 0;
      ghost.visible = hangar && current.drag !== null;
      flame.visible = false;
      canopy.visible = false;
      map.group.visible = false;
      const orbiting = current.orbitView && (mission.kind === "launch" || mission.kind === "lander") && !hangar;
      orbitScene.group.visible = orbiting;
      scenery.visible = !orbiting;
      let x = 0;
      let y = 0;
      let angle = 0;
      let burning = 0;
      if (hangar) {
        showStack(current.build, `h:${current.build.join()}`);
        const ring = tray.getObjectByName("chosen");
        if (ring) ring.position.set(trayPoint(current.choice).x, trayPoint(current.choice).y, 0.7);
        if (current.build.length) {
          const stack = createStack(current.build);
          const m = massProperties(stack);
          massMark.position.set(0, m.centreOfMass, 1);
          pressureMark.position.set(0, m.centreOfPressure, 1);
          const ratio = Math.min(3, thrustToWeight(stack, world));
          weightArrow.position.set(2.2, m.centreOfMass - 0.8, 0);
          weightArrow.scale.y = 1.6;
          thrustArrow.scale.y = Math.max(0.05, 1.6 * ratio);
          thrustArrow.position.set(3.1, m.centreOfMass - 1.6 + thrustArrow.scale.y / 2, 0);
        }
        if (current.drag) {
          if (ghostKey !== current.drag.part) {
            ghostKey = current.drag.part;
            disposeTree(ghost);
            ghost.add(buildPart(current.drag.part, paint));
          }
          ghost.position.set(current.drag.at.x, current.drag.at.y - PARTS[current.drag.part]!.length / 2, 0.8);
        }
      } else if (mission.kind === "water") {
        showStack([], "bottle");
        if (holder.children.length === 1 && holder.children[0]!.children.length === 0) {
          const body = new Mesh(new CylinderGeometry(0.45, 0.45, 1.6, 18), new MeshLambertMaterial({ color: "#7ad7ff", transparent: true, opacity: 0.85 }));
          const nose = new Mesh(new ConeGeometry(0.45, 0.8, 18), solid(paint));
          nose.position.y = 1.2;
          holder.children[0]!.add(body, nose, new Mesh(new BoxGeometry(1.6, 0.4, 0.1).translate(0, -0.7, 0), solid("#e0452f")));
        }
        const bottle = current.bottle!;
        const flight = bottle.flight;
        const was = previous.bottle?.flight ?? flight;
        x = flight && was ? squeeze(mix(was.x, flight.x)) : 0;
        y = flight && was ? Math.max(0.8, squeeze(mix(was.y, flight.y))) : 1;
        angle = flight ? Math.atan2(flight.vy, Math.max(0.01, flight.vx)) - Math.PI / 2 : (bottle.angle * Math.PI) / 180 - Math.PI / 2;
        burning = flight?.phase === "water" ? 1 : 0;
      } else if (mission.kind === "drop") {
        showStack(["capsule"], "drop");
        const drop = current.drop!;
        const was = previous.drop ?? drop;
        x = squeeze(mix(was.x, drop.x));
        y = squeeze(mix(was.y, drop.y));
        canopy.visible = drop.open && !(current.phase === "done");
        canopy.position.set(x, y + 3.2, 0);
        canopy.scale.setScalar(drop.canopy === 0 ? 0.65 : 1.1);
      } else {
        const craft = current.craft!;
        const was = previous.craft ?? craft;
        showStack(craft.stack.parts, `f:${craft.stack.parts.join()}`);
        x = squeeze(mix(downrangeOf(world, was), downrangeOf(world, craft)));
        y = Math.max(0, squeeze(mix(heightOf(world, was), heightOf(world, craft))));
        angle = -mix(was.tilt, craft.tilt);
        const thrust = thrustOf(craft.stack, world, heightOf(world, craft), current.throttle);
        burning = current.phase === "flight" && thrust > 0 ? current.throttle : 0;
        canopy.visible = craft.chute && current.phase !== "done" && world.airDensity > 0;
        canopy.position.set(x, y + massProperties(craft.stack).length + 2, 0);
        canopy.scale.setScalar(1.1);
        // A dropped stage is left behind, tumbling. This is only a picture; the flight model forgets it.
        if (craft.stack.parts.length < shownParts.length && !frame.reducedMotion) {
          disposeTree(debris);
          debris.add(buildRocket(shownParts.slice(0, shownParts.length - craft.stack.parts.length), paint));
          debris.position.set(x, y - 1.5, -0.6);
          debris.rotation.z = angle;
          debrisAge = 0;
        }
        shownParts = craft.stack.parts;
        if (orbiting) orbitScene.draw(world, craft, craft.tilt, current.trail);
        else if (mission.kind === "launch" && (heightOf(world, craft) > 4000 || frame.scienceView)) {
          map.group.visible = true;
          map.group.position.set(x + 7.5, y + 4, 0.5);
          map.draw(world, craft, craft.tilt);
        }
        // The sky darkens as the air runs out.
        if ((world.airDensity > 0 || orbiting) && stage.scene.background instanceof Color) {
          const thin = orbiting ? 1 : Math.min(1, Math.max(0, heightOf(world, craft)) / world.airTop);
          sky.set(SKIES[world.id]!).lerp(SPACE, thin ** 0.6);
          (stage.scene.background as Color).copy(sky);
          if (stage.scene.fog instanceof Fog) stage.scene.fog.color.copy(sky);
        }
      }
      if (debris.children.length) {
        debrisAge += dt;
        debris.position.y -= (1 + 6 * debrisAge) * dt;
        debris.position.x -= 1.2 * dt;
        debris.rotation.z += 1.8 * dt;
        if (debrisAge > DEBRIS_SECONDS) disposeTree(debris);
      }
      holder.position.set(hangar ? 0 : x, hangar ? 0 : y, 0);
      holder.rotation.z = hangar ? 0 : angle;
      // A wreck is hidden; the burst shows what happened.
      holder.visible = !(current.phase === "done" && !current.won && current.landed);
      if (burning > 0) {
        flame.visible = true;
        const length = (0.5 + burning) * (frame.reducedMotion ? 1 : 0.9 + 0.2 * Math.sin(frame.time * 40));
        flame.scale.set(1, length, 1);
        const down = mission.kind === "water" ? 1 + 1.2 * length : 1.2 * length;
        flame.position.set(x + Math.sin(angle) * down, y - Math.cos(angle) * down, 0);
        flame.rotation.z = angle;
        (flame.material as MeshBasicMaterial).color.set(mission.kind === "water" ? "#7ad7ff" : "#ffb02e");
        if (!frame.reducedMotion && dt > 0 && (mission.kind === "water" || world.airDensity > 0) && puffs.length < SMOKE) puffs.push({ position: new Vector3(x + Math.sin(angle) * 2.6, Math.max(0.2, y - Math.cos(angle) * 2.6), -0.2), age: 0 });
      }
      puffs = puffs.filter((puff) => (puff.age += dt) < 1.4);
      const matrix = new Matrix4();
      puffs.forEach((puff, i) => {
        const size = 0.4 + puff.age;
        smoke.setMatrixAt(i, matrix.makeScale(size, size, size).setPosition(puff.position));
      });
      smoke.count = puffs.length;
      smoke.instanceMatrix.needsUpdate = true;
      if (orbiting) holder.visible = canopy.visible = flame.visible = false;
      debris.visible = !orbiting;
      smoke.visible = !orbiting;
      const trail = hangar || orbiting || !(frame.scienceView || current.phase === "done" || mission.kind === "water") ? [] : current.trail;
      trail.slice(-DOTS).forEach((point, i) => path.setMatrixAt(i, matrix.makeTranslation(squeeze(point.x), squeeze(point.y), -0.3)));
      path.count = Math.min(DOTS, trail.length);
      path.instanceMatrix.needsUpdate = true;
      frame.aimPath.slice(0, 20).forEach((point, i) => aim.setMatrixAt(i, matrix.makeTranslation(point.x, point.y + 1, 0)));
      aim.count = Math.min(20, frame.aimPath.length);
      aim.instanceMatrix.needsUpdate = true;
      for (const event of current.events) {
        if (event.id <= lastEvent) continue;
        lastEvent = event.id;
        if (frame.reducedMotion) continue;
        if (event.effect === "splash") stage.burst(new Vector3(x, y + 1, 0.5), 90, ["#ffd23f", "#ff7a1a", GROUNDS[world.id]!], 7);
        else if (event.effect === "star" || (event.effect === "pop" && !hangar)) stage.burst(new Vector3(x, y + 1, 0.5), 30, ["#ffffff", "#ffd23f"], 4);
      }
      if (frame.celebrating && !frame.reducedMotion && Math.floor(frame.time * 2) !== Math.floor((frame.time - dt) * 2)) stage.burst(new Vector3(x, y + 5, 0.5), 40, ["#ffd23f", "#ff8fb1", "#7ab8ff"], 6);
      stage.animate(dt);
      stage.draw(frame.camera);
    },
    groundPoint: (x, y) => stage.pickWall(x, y),
    screenPoint: (point) => stage.project(new Vector3(point.x, point.y, 0)),
    resize: (width, height, ratio) => stage.resize(width, height, ratio),
    setQuality(next) {
      if (next === stage.quality) return;
      stage.setQuality(next);
      missionIndex = -1;
    },
    dispose: () => stage.dispose(),
  };
}
