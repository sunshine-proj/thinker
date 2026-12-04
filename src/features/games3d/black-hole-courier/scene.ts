import { createPlaneView, type Kit, type StagePoint } from "../../../game-engine/play3d/three/plane";
import type { FrameView, ViewOptions } from "../../../game-engine/play3d/types";
import { calculateHoleCircularSpeed } from "../../../physics/astronomy";
import { HORIZON_KM, OBSERVED_MASS, formatSetting, horizonKm, type Observation } from "./observatory";
import { BASE, BASE_RATE, CENTRE, HOLE, TOUCH, baseClock, beaconAt, courierLevelOf, observationOf, toStage, type CourierState } from "./rules";

const circle = (centre: StagePoint, radius: number, count: number, from = 0): StagePoint[] =>
  Array.from({ length: count }, (_, i) => ({ x: centre.x + radius * Math.cos(from + (i / count) * 2 * Math.PI), y: centre.y + radius * Math.sin(from + (i / count) * 2 * Math.PI) }));

/** A black ball with a warm glowing rim. */
function hole(kit: Kit, centre: StagePoint, radius: number) {
  const body = kit.group();
  kit.ball(kit.flat("#000000"), radius, body);
  kit.ring(kit.flat("#ffb347"), radius * 1.08, 2.5, body);
  kit.disc(kit.flat("#ff8fb1", 0.16), radius * 1.9, body).position.z = kit.u(-4);
  kit.disc(kit.flat("#ffb347", 0.2), radius * 1.45, body).position.z = kit.u(-2);
  kit.place(body, centre.x, centre.y, 0);
  return body;
}

/** A clock face whose hand turns once every ten of its own seconds. */
function clock(kit: Kit) {
  const body = kit.group();
  kit.disc(kit.flat("#e9f3ff"), 14, body);
  const hand = kit.group(body);
  hand.position.z = kit.u(3);
  kit.box(kit.flat("#c4512d"), 3, 12, 2, hand).position.y = kit.u(6);
  return { body, run: (seconds: number) => (hand.rotation.z = -(seconds / 10) * 2 * Math.PI) };
}

function buildFlight(kit: Kit, level: number) {
  const entry = courierLevelOf(level);
  const heart = hole(kit, CENTRE, HOLE.rs);
  kit.label("Event horizon", 17).at(CENTRE.x, CENTRE.y + HOLE.rs + 20, 50);
  const stable = kit.dots("#b8a066", 1.5, 60);
  const base = toStage(BASE.x, BASE.y);
  kit.place(kit.ring(kit.paint("#8fa3c8"), 26, 4), base.x, base.y, 0);
  for (const side of [-1, 1]) kit.place(kit.box("#3f7fd1", 18, 10, 6), base.x + side * 36, base.y, 0);
  const baseFace = clock(kit);
  kit.place(baseFace.body, base.x, base.y - 48, 4);
  const baseName = kit.label("", 17);

  const beacons = entry.beacons.map((beacon, index) => {
    const body = kit.group();
    const skin = kit.own("#ffd23f");
    const gem = kit.box(skin, 17, 17, 12, body);
    gem.rotation.z = Math.PI / 4;
    const reach = kit.ring(kit.flat("#ffd23f", 0.5), TOUCH + 5, 1.5, body);
    const face = clock(kit);
    const name = kit.label("", 16);
    if (beacon.orbiting) kit.dots("#6c7db0", 1.3, 70).set(circle(CENTRE, beacon.r * HOLE.rs, 70), undefined, -6);
    return { beacon, index, body, skin, reach, face, name };
  });

  const trail = kit.dots("#7fd0ff", 1.8, 120);
  const ship = kit.group();
  const nose = kit.cone("#e9f3ff", 9, 24, ship);
  nose.rotation.z = -Math.PI / 2;
  kit.ball("#ff6b5a", 4, ship).position.z = kit.u(8);
  const flame = kit.cone(kit.flat("#ff9a1f"), 5, 16, ship);
  flame.rotation.z = Math.PI / 2;
  flame.position.x = kit.u(-20);
  const mine = kit.label("", 16);
  const say = kit.caption(330, 462, 58, 17);
  const sparks = kit.bits();

  return ({ current: state, time, reducedMotion }: FrameView<CourierState>) => {
    heart.rotation.z = reducedMotion ? 0 : time * 0.15;
    stable.set(circle(CENTRE, 3 * HOLE.rs, 60, reducedMotion ? 0 : time * 0.2), undefined, -4);
    baseFace.run(baseClock(state.time));
    baseName.set(`Base ${baseClock(state.time).toFixed(1)} s`);
    baseName.at(base.x + 10, base.y + 50, 40);
    for (const { beacon, index, body, skin, reach, face, name } of beacons) {
      const spot = beaconAt(beacon, state.time);
      const at = toStage(spot.x, spot.y);
      const done = index < state.delivered;
      const next = index === state.delivered;
      kit.place(body, at.x, at.y, 6);
      skin.color.set(done ? "#3ed6a5" : next ? "#ffd23f" : "#8fa3c8");
      reach.visible = next;
      reach.scale.setScalar(reducedMotion ? 1 : 1 + 0.08 * Math.sin(time * 4));
      kit.place(face.body, at.x + 28, at.y - 24, 12);
      face.run(spot.rate * state.time);
      name.set(`${done ? "✓" : `${index + 1}.`} ${beacon.name} · clock ×${(spot.rate / BASE_RATE).toFixed(2)}`);
      name.at(at.x, at.y + 34, 40);
    }
    trail.set(state.trail.map((point) => toStage(point.x, point.y)), undefined, 2);
    ship.visible = !state.fellIn;
    const at = toStage(state.ship.x, state.ship.y);
    kit.place(ship, at.x, at.y, 20);
    ship.rotation.z = state.thrusting ? Math.atan2(state.thrusting.ay, state.thrusting.ax) : Math.atan2(state.ship.vy, state.ship.vx || 1e-9);
    flame.visible = state.thrusting !== null;
    flame.scale.y = reducedMotion ? 1 : 1 + 0.3 * Math.sin(time * 40);
    mine.set(`your clock ${state.ship.tau.toFixed(1)} s`);
    mine.at(at.x, at.y - 30, 60);
    mine.sprite.visible = !state.fellIn;
    say(state.message);
    sparks(state.fx, 30);
  };
}

function buildObservatory(kit: Kit, entry: Observation) {
  const centre = { x: 480, y: 214 };
  /** Stage pixels per kilometre. */
  const scale = entry.kind === "horizon" ? 3 : entry.kind === "clock" ? 1.3 : 1.7;
  const rs = horizonKm(OBSERVED_MASS) * scale;
  const horizonLevel = entry.kind === "horizon";
  const heart = hole(kit, centre, horizonLevel ? 40 : rs);
  const name = kit.label("", 17);
  if (horizonLevel) kit.dots("#3ed6a5", 2.4, 80).set(circle(centre, HORIZON_KM * scale, 80), undefined, 4);
  const orbit = horizonLevel ? null : kit.dots("#7482ad", 1.6, 100);
  const probe = kit.group();
  kit.box("#e9f3ff", 18, 14, 12, probe);
  for (const side of [-1, 1]) kit.box("#3f7fd1", 10, 16, 3, probe).position.x = kit.u(side * 15);
  probe.visible = !horizonLevel;
  const near = clock(kit);
  const far = clock(kit);
  near.body.visible = far.body.visible = entry.kind === "clock";
  const farName = kit.label(entry.kind === "clock" ? "Far-away clock" : "", 16);
  if (entry.kind === "clock") {
    kit.place(far.body, 860, 130, 10);
    farName.at(850, 164, 20);
  }
  // Which way to drag.
  const way = horizonLevel ? [{ x: 790, y: 210 }, { x: 790, y: 120 }, { x: 790, y: 300 }] : [{ x: 480, y: 432 }, { x: 600, y: 432 }, { x: 360, y: 432 }];
  for (const end of way.slice(1)) kit.arrow("#ffd23f", 5).span(way[0]!, end, 20);
  kit.label(horizonLevel ? "drag: up more mass, down less" : "closer ← drag → farther", 17).at(horizonLevel ? 760 : 480, horizonLevel ? 330 : 456, 30);
  const reading = kit.label("", 21);
  const say = kit.caption(480, 440, 72, 17);
  const sparks = kit.bits();

  return ({ current: state, time, reducedMotion }: FrameView<CourierState>) => {
    const lab = state.observatory!;
    const tested = lab.result && lab.value === lab.result.value ? lab.result : null;
    const spin = reducedMotion ? 0 : time;
    heart.rotation.z = spin * 0.15;
    if (horizonLevel) {
      // The mass is only turned into a size once it is tested.
      const km = tested ? horizonKm(tested.value) : null;
      heart.scale.setScalar(km === null ? 1 : Math.min(190, km * scale) / 40);
      heart.visible = km !== null;
      name.set(km === null ? `Dashed ring: ${HORIZON_KM} km. Test to see your horizon.` : `Your horizon: ${km.toFixed(1)} km`);
      name.at(centre.x, 338, 40);
    } else {
      name.set(`${OBSERVED_MASS} Suns · horizon ${horizonKm(OBSERVED_MASS).toFixed(1)} km`);
      name.at(180, 110, 40);
      const radius = lab.value * scale;
      orbit!.set(circle(centre, Math.min(420, radius), 100).filter((point) => point.y < 380 && point.y > 60), undefined, -4);
      // A station on a stable orbit goes round; otherwise the probe is simply held at the chosen distance.
      const circling = entry.kind === "orbit" && tested?.ok === true;
      const speed = circling ? calculateHoleCircularSpeed(HOLE, 3 * HOLE.rs) / (3 * HOLE.rs) : 0;
      const angle = circling && !reducedMotion ? lab.since * speed : 0;
      const at = { x: Math.min(940, centre.x + radius * Math.cos(angle)), y: centre.y - radius * Math.sin(angle) };
      kit.place(probe, at.x, at.y, 20);
      if (entry.kind === "clock") {
        kit.place(near.body, at.x, at.y - 34, 30);
        far.run(time);
        near.run(tested && lab.value > horizonKm(OBSERVED_MASS) ? time * Math.sqrt(1 - horizonKm(OBSERVED_MASS) / lab.value) : 0);
        near.body.visible = tested !== null;
      }
    }
    reading.set(formatSetting(entry, lab.value));
    reading.at(480, 404, 60);
    say(state.message);
    sparks(state.fx, 40);
  };
}

export const createCourierView = (options: ViewOptions) =>
  createPlaneView<CourierState>(options, {
    plane: "wall",
    theme: "space",
    build: (kit, level) => {
      const observation = observationOf(level);
      return observation ? buildObservatory(kit, observation) : buildFlight(kit, level);
    },
    events: (state) => state.events,
  });
