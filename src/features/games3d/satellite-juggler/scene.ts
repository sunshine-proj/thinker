import { createPlaneView, type Kit, type StagePoint } from "../../../game-engine/play3d/three/plane";
import type { FrameView, ViewOptions } from "../../../game-engine/play3d/types";
import { EARTH_MEAN_RADIUS } from "../../../physics/core";
import { ATMOSPHERE_ALTITUDE_KM, EARTH_CENTRE, FLIGHT_SECONDS, PX_PER_KM, launchPoint, speedTip } from "./earth";
import { ARROW_SCALE, CENTRE, CIRCLE_SPEED, CRASH_RADIUS, PLANET_RADIUS, RANGE_RADIUS, STATION_RADIUS, arrowTip, jugglerLevelOf, stationAt, toStage, type JugglerState } from "./rules";

const DEG = Math.PI / 180;

const circle = (centre: StagePoint, radius: number, count: number, from = 0, to = 360): StagePoint[] =>
  Array.from({ length: count }, (_, i) => {
    const angle = (from + ((to - from) * i) / count) * DEG;
    return { x: centre.x + radius * Math.cos(angle), y: centre.y - radius * Math.sin(angle) };
  });

function craft(kit: Kit, colour: string) {
  const body = kit.group();
  const core = kit.ball(kit.own(colour), 8, body);
  for (const side of [-1, 1]) kit.box("#3f7fd1", 11, 8, 2, body).position.x = kit.u(side * 13);
  return { body, core: core.material as ReturnType<Kit["own"]> };
}

function planet(kit: Kit, centre: StagePoint, radius: number, air: number) {
  const world = kit.group();
  kit.ball("#3f7fd1", radius, world);
  // Land as flattened blobs just proud of the sea.
  for (const [x, y, size] of [[-0.3, 0.28, 0.34], [0.32, -0.2, 0.4], [-0.15, -0.5, 0.22], [0.4, 0.45, 0.18]] as const) {
    const land = kit.ball("#5cc461", radius * size, world);
    land.position.set(kit.u(x * radius), kit.u(y * radius), kit.u(radius * Math.sqrt(Math.max(0, 1 - x * x - y * y)) - radius * size * 0.2));
    land.scale.z = 0.3;
  }
  kit.place(world, centre.x, centre.y, 0);
  const halo = kit.disc(kit.flat("#7fd0ff", 0.28), air);
  kit.place(halo, centre.x, centre.y, -2);
  return world;
}

function buildOrbits(kit: Kit, level: number) {
  const entry = jugglerLevelOf(level);
  const world = planet(kit, CENTRE, PLANET_RADIUS, CRASH_RADIUS);
  kit.dots("#7482ad", 2, 90).set(circle(CENTRE, RANGE_RADIUS, 90));
  kit.label("Radio range", 17).at(CENTRE.x + RANGE_RADIUS * 0.74, CENTRE.y + RANGE_RADIUS * 0.74, 20);
  kit.dots("#8d7c4a", 1.4, 80).set(circle(CENTRE, STATION_RADIUS, 80));
  if (entry.arc) {
    kit.dots("#3ed6a5", 5, 60).set(circle(CENTRE, RANGE_RADIUS, 60, entry.arc.from, entry.arc.to + 1), undefined, 4);
    const comet = { x: CENTRE.x + RANGE_RADIUS + 70, y: CENTRE.y };
    kit.place(kit.ball("#e9f3ff", 13), comet.x, comet.y, 0);
    kit.dots("#bfe9ff", 6, 12).set(Array.from({ length: 12 }, (_, i) => ({ x: comet.x + 14 + i * 9, y: comet.y - i * 2 })), (i) => 1 - i / 14);
    kit.label("Comet", 19).at(comet.x + 20, comet.y + 40, 20);
  }
  const junk = (entry.belts ?? []).map((belt, which) => {
    kit.place(kit.ring(kit.flat("#8fa3c8", 0.22), (belt.inner + belt.outer) / 2, (belt.outer - belt.inner) / 2), CENTRE.x, CENTRE.y, -8).scale.z = 0.1;
    const rocks = kit.dots("#b9c6e4", 2.4, 70);
    return { belt, which, rocks };
  });
  if (entry.belts?.length) kit.label("Space junk", 17).at(CENTRE.x - entry.belts[0]!.outer - 56, CENTRE.y + 74, 30);
  if (entry.reach) {
    kit.dots("#ffd23f", 2.6, 70).set(circle(CENTRE, entry.reach.radius, 70), undefined, 4);
    kit.label(entry.reach.name, 18).at(CENTRE.x, CENTRE.y + entry.reach.radius * (entry.reach.side === "high" ? -1 : 1), 40);
  }

  const station = kit.group();
  kit.box("#e9f3ff", 28, 24, 18, station);
  for (const side of [-1, 1]) kit.box("#3f7fd1", 12, 22, 3, station).position.y = kit.u(side * 24);
  kit.ball("#ff8fb1", 7, station).position.z = kit.u(12);
  const satellites = Array.from({ length: 6 }, () => craft(kit, "#ffd23f"));
  const trails = satellites.map(() => ({ new: kit.dots("#ffd23f", 1.7, 90), round: kit.dots("#7fd0ff", 1.7, 90), done: kit.dots("#3ed6a5", 1.7, 90) }));
  const own = kit.dots("#c9d4f2", 2, 12);
  const aim = kit.arrow("#ffd23f", 6);
  const speed = kit.label("", 19);
  const say = kit.caption(140, 350, 26, 17);
  const sparks = kit.bits();

  return ({ current: state, time, reducedMotion }: FrameView<JugglerState>) => {
    world.rotation.y = reducedMotion ? 0 : Math.sin(time * 0.2) * 0.25;
    for (const { belt, which, rocks } of junk) {
      rocks.set(
        Array.from({ length: 70 }, (_, i) => {
          const angle = i * 2.4 + (reducedMotion ? 0 : time * (0.05 + which * 0.02));
          const r = belt.inner + ((i * 37) % 100) / 100 * (belt.outer - belt.inner);
          return { x: CENTRE.x + r * Math.cos(angle), y: CENTRE.y - r * Math.sin(angle) };
        }),
        (i) => 0.6 + ((i * 13) % 10) / 10,
      );
    }
    const at = stationAt(state.time);
    const here = toStage(at.x, at.y);
    kit.place(station, here.x, here.y, 6);
    kit.turn(station, -at.angle);
    satellites.forEach((model, index) => {
      const satellite = state.satellites[index];
      model.body.visible = satellite !== undefined;
      const trail = trails[index]!;
      const points = satellite?.trail.map((point) => toStage(point.x, point.y)) ?? [];
      trail.new.set(satellite?.status === "first-turn" ? points : []);
      trail.round.set(satellite?.status === "circling" ? points : []);
      trail.done.set(satellite?.status === "counted" ? points : []);
      if (!satellite) return;
      const spot = toStage(satellite.x, satellite.y);
      kit.place(model.body, spot.x, spot.y, 10);
      model.core.color.set(satellite.status === "counted" ? "#3ed6a5" : satellite.status === "circling" ? "#7fd0ff" : "#ffd23f");
    });
    // The station's own motion, dotted, beside the launch arrow.
    const ahead = at.angle + Math.PI / 2;
    own.set(Array.from({ length: 12 }, (_, i) => toStage(at.x + (ARROW_SCALE * CIRCLE_SPEED * Math.cos(ahead) * (i + 1)) / 12, at.y + (ARROW_SCALE * CIRCLE_SPEED * Math.sin(ahead) * (i + 1)) / 12)), undefined, 8);
    const ready = state.launches < entry.satellites && state.counted < entry.target;
    aim.object.visible = ready;
    speed.sprite.visible = ready;
    if (ready) {
      const tip = arrowTip(state.time, state.aim);
      aim.span(here, tip, 16);
      speed.set(`speed ${state.aim.speed.toFixed(1)}`);
      speed.at(tip.x, tip.y - 22, 50);
    }
    say(state.message);
    sparks(state.fx, 30);
  };
}

function buildEarth(kit: Kit, level: number) {
  const mission = jugglerLevelOf(level).mission!;
  const radius = (EARTH_MEAN_RADIUS / 1000) * PX_PER_KM;
  const world = planet(kit, EARTH_CENTRE, radius, radius + ATMOSPHERE_ALTITUDE_KM * PX_PER_KM + 5);
  kit.label("Earth", 20).at(EARTH_CENTRE.x, EARTH_CENTRE.y, radius + 20);
  if (mission.goal.kind === "apoapsis") {
    // The wanted height, on the far side of the orbit.
    const far = radius + mission.goal.targetAltitudeKm * PX_PER_KM;
    kit.dots("#ffd23f", 2.8, 80).set(circle(EARTH_CENTRE, far, 80), undefined, 4);
    kit.label(`${mission.goal.targetAltitudeKm} km`, 18).at(EARTH_CENTRE.x - far, EARTH_CENTRE.y, 40);
  }
  const satellite = craft(kit, "#ffd23f");
  const path = kit.dots("#7fd0ff", 2.2, 241);
  const aim = kit.arrow("#ffd23f", 6);
  const speed = kit.label("", 20);
  const height = kit.label("", 20);
  const line = kit.rod(kit.flat("#c9d4f2"), 2);
  const say = kit.caption(140, 350, 26, 17);
  const sparks = kit.bits();

  return ({ current: state, time, reducedMotion }: FrameView<JugglerState>) => {
    world.rotation.y = reducedMotion ? 0 : Math.sin(time * 0.2) * 0.2;
    const earth = state.earth!;
    const { flight, setting } = earth;
    const at = launchPoint(setting.altitudeKm);
    const share = flight ? Math.min(1, (state.time - flight.at) / FLIGHT_SECONDS) : 0;
    const shown = flight ? flight.points.slice(0, Math.floor(share * (flight.points.length - 1)) + 1) : [];
    path.set(shown, undefined, 6);
    const spot = flight && !flight.done ? shown[shown.length - 1]! : at;
    kit.place(satellite.body, spot.x, spot.y, 10);
    line.span({ x: EARTH_CENTRE.x + radius, y: EARTH_CENTRE.y }, at, 4);
    const tip = speedTip(setting);
    const ready = !(flight && !flight.done) && state.counted === 0;
    aim.object.visible = ready;
    if (ready) aim.span({ x: at.x, y: at.y - 14 }, tip, 16);
    speed.set(`${setting.speedKmPerSecond.toFixed(2)} km/s`);
    speed.at(tip.x + 66, tip.y, 50);
    height.set(`${setting.altitudeKm} km up`);
    height.at(at.x + 40, at.y + 32, 50);
    say(state.message);
    sparks(state.fx, 30);
  };
}

export const createJugglerView = (options: ViewOptions) =>
  createPlaneView<JugglerState>(options, { plane: "wall", theme: "space", build: (kit, level) => (jugglerLevelOf(level).mission ? buildEarth(kit, level) : buildOrbits(kit, level)), events: (state) => state.events });
