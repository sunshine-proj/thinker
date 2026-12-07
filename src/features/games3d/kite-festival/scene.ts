import { createPlaneView, type Kit } from "../../../game-engine/play3d/three/plane";
import type { FrameView, ViewOptions } from "../../../game-engine/play3d/types";
import { calculateStallAngle, DIAMOND_KITE } from "../../../physics/fluids";
import { FLYER, LINE_STRENGTH, kiteDayOf, kiteSpot, windAt, type KiteGameState } from "./rules";

const DEG = Math.PI / 180;
const RIBBONS = ["#ff8fb1", "#ffd23f", "#3ed6a5", "#7b5cff"];

function build(kit: Kit, level: number) {
  const day = kiteDayOf(level);
  const stall = calculateStallAngle(DIAMOND_KITE) / DEG;
  kit.ground(FLYER.y, "#5cb86a", 200, 20);
  for (let x = 250; x < 560; x += 40) kit.place(kit.ball("#2f7a3a", 22), x, FLYER.y - 4, 0);
  kit.label("bushes", 15).at(400, FLYER.y - 38, 30);
  kit.dots("#4a5578", 2, 40).set(Array.from({ length: 40 }, (_, i) => kiteSpot((i / 39) * 90 * DEG)), undefined, -10);
  kit.place(kit.critter("#5ab4ff", 24), FLYER.x - 8, FLYER.y - 24, 20);
  const flags = day.ribbons.map((elevation, index) => {
    const flag = kit.group();
    kit.cone(RIBBONS[index % 4]!, 11, 28, flag);
    kit.ball(RIBBONS[index % 4]!, 8, flag).position.y = kit.u(16);
    const spot = kiteSpot(elevation * DEG);
    kit.place(flag, spot.x, spot.y, 0);
    return flag;
  });
  const next = kit.label("", 16);
  const kite = kit.group();
  const sail = kit.box("#ff6b5a", 40, 40, 4, kite);
  sail.rotation.z = Math.PI / 4;
  sail.scale.set(1.25, 0.8, 1);
  kit.box("#ffd23f", 56, 4, 6, kite);
  const line = kit.rod(kit.flat("#1d2440"), 2);
  const tight = kit.rod(kit.flat("#e2463b"), 4);
  const tail = kit.dots("#7b5cff", 4, 6);
  kit.place(kit.box("#4a5578", 5, 170, 5), 840, 385, 0);
  const sock = kit.rod("#ff9f43", 18);
  const wind = kit.label("", 17);
  const gauge = kit.label("", 18);
  const say = kit.caption(640, 410, 36, 17);
  const sparks = kit.bits();

  return ({ current: state, time, reducedMotion }: FrameView<KiteGameState>) => {
    const spot = kiteSpot(state.kite.elevation);
    const motion = reducedMotion ? 0 : time;
    kit.place(kite, spot.x, spot.y, 10);
    // The kite's face is tipped (tilt − elevation) from the horizontal, nose into the wind.
    kite.rotation.z = -(state.tilt * DEG - state.kite.elevation) + (state.stalled ? Math.sin(motion * 18) * 0.15 : 0);
    const strain = state.tension > LINE_STRENGTH * 0.8;
    const from = { x: FLYER.x, y: FLYER.y - 44 };
    line.span(from, spot, 8);
    tight.span(from, spot, 8);
    line.mesh.visible = !strain;
    tight.mesh.visible = strain;
    tail.set(Array.from({ length: 6 }, (_, i) => ({ x: spot.x + (i + 1) * 11, y: spot.y + 10 + i * 6 + Math.sin(motion * 6 + i) * 4 })), undefined, 10);
    flags.forEach((flag, index) => {
      flag.visible = index >= state.ribbon;
      flag.scale.setScalar(index === state.ribbon ? 1.2 : 0.7);
    });
    const target = day.ribbons[state.ribbon];
    next.set(target === undefined ? "" : `${target}°`);
    if (target !== undefined) next.at(kiteSpot(target * DEG).x + 34, kiteSpot(target * DEG).y, 30);
    const speed = windAt(day, state.time);
    const soon = windAt(day, state.time + 2.5);
    const droop = Math.max(0, 1 - speed / 8);
    sock.span({ x: 840, y: 300 }, { x: 840 + 70 * Math.cos(droop), y: 300 + 70 * Math.sin(droop) }, 10);
    wind.set(soon > speed + 1.5 ? "gust coming!" : soon < speed - 1.5 ? "wind dropping…" : `wind ${speed.toFixed(1)} m/s`);
    wind.at(850, 262, 30);
    const alpha = Math.round(state.alpha / DEG);
    gauge.set(state.stalled ? `STALL! ${alpha}° to the wind` : `${alpha}° to the wind (stall ${stall.toFixed(0)}°)`);
    gauge.at(660, 120, 30);
    say(state.stalled ? "Too steep: flatten the kite!" : strain ? "The line is straining!" : "Fly up or down to the next ribbon.");
    sparks(state.fx, 30);
  };
}

export const createKiteView = (options: ViewOptions) => createPlaneView<KiteGameState>(options, { plane: "wall", theme: "day", build, events: (state) => state.events });
