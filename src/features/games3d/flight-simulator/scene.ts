import { createPlaneView, type Kit } from "../../../game-engine/play3d/three/plane";
import type { FrameView, ViewOptions } from "../../../game-engine/play3d/types";
import { flightOf, type FlyState } from "./rules";

/** Stage pixels per metre: along the ground, and (stretched) up. */
const ALONG = 1.6;
const UP = 3.2;
const GROUND = 480;
const PLANE_X = 220;

function build(kit: Kit, level: number) {
  const flight = flightOf(level);
  kit.ground(GROUND, "#5cb86a", 200, 20);
  const yOf = (height: number) => GROUND - height * UP;
  // The course moves past the plane.
  const course = kit.group();
  const along = (x: number) => kit.u(x * ALONG);
  const rings = flight.rings.map((ring) => {
    const material = kit.own("#ffd23f");
    const hoop = kit.ring(material, ring.half * UP, 5, course);
    hoop.position.copy(kit.pos(PLANE_X + ring.x * ALONG, yOf(ring.height), 0));
    hoop.scale.x = 0.4;
    kit.label(ring.slow ? `${ring.height} m · under ${ring.slow} m/s` : `${ring.height} m`, 15, undefined, undefined, course).at(PLANE_X + ring.x * ALONG, yOf(ring.height + ring.half) - 16, 20);
    return material;
  });
  if (!flight.airborne) kit.box("#6b7196", 900, 8, 60, course).position.copy(kit.pos(PLANE_X + 300, GROUND, 24));
  if (flight.landing) {
    const [from, to] = flight.landing;
    kit.box("#4a5578", (to - from) * ALONG, 10, 60, course).position.copy(kit.pos(PLANE_X + ((from + to) / 2) * ALONG, GROUND - 2, 24));
    kit.label("RUNWAY", 17, undefined, undefined, course).at(PLANE_X + from * ALONG + 50, GROUND + 28, 60);
  }
  if (flight.id === "over-the-trees") for (const x of [230, 260, 290]) course.add(kit.tree(PLANE_X + x * ALONG, GROUND, 52, 0));
  const posts = Array.from({ length: 16 }, () => kit.box("#ffffff", 4, 18, 4));
  const plane = kit.group();
  kit.ball("#ff6b5a", 11, plane).scale.set(2.8, 1, 1);
  kit.box("#ffd23f", 20, 4, 70, plane);
  kit.box("#ffd23f", 8, 18, 4, plane).position.set(-kit.u(28), kit.u(10), 0);
  const prop = kit.box("#4a5578", 3, 30, 3, plane);
  prop.position.x = kit.u(34);
  const warn = kit.label("STALL!", 26, "#ffffff", "#c92a2a");
  const say = kit.caption(600, 80, 50, 17);

  return ({ current: state, time, reducedMotion }: FrameView<FlyState>) => {
    const { x, height } = state.plane;
    course.position.x = -along(x);
    posts.forEach((post, i) => kit.place(post, ((i * 70 - x * ALONG) % 1120 + 1120) % 1120 - 60, GROUND - 9, -20));
    kit.place(plane, PLANE_X, yOf(height) - 12, 30);
    kit.turn(plane, (-state.tune.values.pitch * Math.PI) / 180);
    prop.rotation.x = reducedMotion ? 0 : time * state.tune.values.throttle * 0.4;
    rings.forEach((material, index) => material.color.set(index < state.ring ? "#3ed6a5" : index === state.ring ? "#ffd23f" : "#b9a7ff"));
    warn.sprite.visible = state.stalled;
    warn.at(PLANE_X, yOf(height) - 52, 40);
    say(state.time < 6 ? flight.goal : "");
  };
}

export const createFlightView = (options: ViewOptions) => createPlaneView<FlyState>(options, { plane: "wall", theme: "day", build, events: (state) => state.events });
