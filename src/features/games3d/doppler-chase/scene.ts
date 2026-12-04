import { createPlaneView, type Kit, type StagePoint } from "../../../game-engine/play3d/three/plane";
import type { FrameView, ViewOptions } from "../../../game-engine/play3d/types";
import { ARROW, CATCH_GAP, DRIVE_SECONDS, JINGLE_HZ, SOUND_SPEED, arrowX, caseOf, jingleHeard, vanSpeed, type Chase, type DopplerState, type Match } from "./rules";

const ROAD_Y = 262;
const CLIP = Object.freeze({ top: 122, bottom: 345 });
/** Pixels between the drawn wavefronts of a source standing still. */
const SPACING = 40;

/**
 * Wavefronts around a moving source. Each one is a circle about the point where the source was when it sent it, so
 * ahead they bunch up and behind they stretch out, in the true ratio of the source's speed to the speed of sound.
 */
function wavefronts(kit: Kit) {
  const dots = kit.dots("#ffffff", 2.6, 900);
  return (x: number, y: number, rightward: number, time: number) => {
    const points: StagePoint[] = [];
    const ratio = rightward / SOUND_SPEED;
    for (let k = 0; k < 6; k += 1) {
      const radius = 24 + k * SPACING + ((time * 55) % SPACING);
      const centre = x - ratio * radius;
      const count = Math.ceil(radius / 3.2);
      for (let i = 0; i < count; i += 1) {
        const angle = (i / count) * 2 * Math.PI;
        const point = { x: centre + radius * Math.cos(angle), y: y + radius * Math.sin(angle) };
        if (point.y > CLIP.top && point.y < CLIP.bottom && point.x > 0 && point.x < 960) points.push(point);
      }
    }
    dots.set(points, undefined, -20);
  };
}

type Rider = Match["rider"] | "van" | "police" | "person" | "alarm";

/** A little vehicle or listener, facing right, standing with its middle on the stage point. */
function actor(kit: Kit, kind: Rider) {
  const body = kit.group();
  const wheel = (dx: number, r = 12) => {
    const made = kit.ball("#232946", r, body);
    made.position.set(kit.u(dx), kit.u(-18), kit.u(22));
    made.scale.z = 0.4;
  };
  const block = (colour: string, w: number, h: number, dx: number, dy: number, d = 40) => {
    const made = kit.box(colour, w, h, d, body);
    made.position.set(kit.u(dx), kit.u(dy), 0);
    return made;
  };
  let lamp: ReturnType<Kit["box"]> | null = null;
  if (kind === "person") {
    kit.critter("#ffb347", 20, body);
    block("#3f7fd1", 22, 20, 0, -26, 20);
  } else if (kind === "alarm") {
    block("#8c97b8", 10, 60, 0, -14, 10);
    const bell = kit.cone("#e2463b", 22, 30, body);
    bell.position.y = kit.u(28);
  } else if (kind === "cyclist") {
    for (const dx of [-24, 24]) {
      const rim = kit.ring("#232946", 15, 3, body);
      rim.position.set(kit.u(dx), kit.u(-16), 0);
    }
    block("#e2463b", 50, 5, 0, -10, 6);
    const rider = kit.group(body);
    rider.position.y = kit.u(12);
    kit.critter("#3ed6a5", 17, rider);
  } else {
    const look = {
      ambulance: { colour: "#f4f6ff", w: 92, h: 40 },
      car: { colour: "#ff8f3c", w: 88, h: 28 },
      train: { colour: "#2f8f4e", w: 150, h: 46 },
      "fire engine": { colour: "#d62839", w: 112, h: 38 },
      van: { colour: "#ff9ecb", w: 90, h: 46 },
      police: { colour: "#2f5fd0", w: 88, h: 30 },
    }[kind];
    block(look.colour, look.w, look.h, 0, 0);
    block("#bfe9ff", 22, 16, look.w / 2 - 16, 6, 42);
    for (const dx of [-look.w / 2 + 18, look.w / 2 - 18]) wheel(dx);
    if (kind === "ambulance") {
      block("#e2463b", 26, 8, -14, 2, 44);
      block("#e2463b", 8, 26, -14, 2, 44);
    }
    if (kind === "fire engine") block("#d7dbe8", 76, 7, -10, look.h / 2 + 8, 14);
    if (kind === "train") for (const dx of [-48, -16, 16]) block("#bfe9ff", 22, 16, dx, 8, 42);
    if (kind === "van") {
      const scoop = kit.ball("#fff2cf", 15, body);
      scoop.position.set(kit.u(-12), kit.u(52), 0);
      const holder = kit.cone("#d99a55", 12, 26, body);
      holder.position.set(kit.u(-12), kit.u(32), 0);
      holder.rotation.z = Math.PI;
    }
    if (kind === "police" || kind === "ambulance" || kind === "fire engine") lamp = block("#4dc3ff", 18, 10, 0, look.h / 2 + (kind === "fire engine" ? 18 : 6), 20);
  }
  return { body, lamp };
}

function road(kit: Kit) {
  kit.ground(ROAD_Y + 26, "#5b6178");
  const stripes = Array.from({ length: 13 }, () => kit.box(kit.flat("#ffffff"), 38, 5, 4));
  return (travelled: number) => stripes.forEach((stripe, i) => kit.place(stripe, ((((i * 80 - travelled) % 1040) + 1040) % 1040) - 40, ROAD_Y + 44, 64));
}

const flash = (kit: Kit, lamp: ReturnType<Kit["box"]> | null, time: number, reducedMotion: boolean) => {
  if (lamp) lamp.material = kit.paint(!reducedMotion && Math.floor(time * 4) % 2 ? "#ff4d6d" : "#4dc3ff");
};

function buildMatch(kit: Kit, spec: Match) {
  const first = spec.heard[0]!;
  const passing = spec.heard.length > 1;
  const stripes = road(kit);
  stripes(0);
  const still = first.source.yours === 0 && first.source.steady === 0;
  const source = actor(kit, still ? "alarm" : spec.rider);
  const listenerMoves = first.listener.yours !== 0 || first.listener.steady !== 0;
  const listener = actor(kit, first.listener.yours !== 0 ? "cyclist" : listenerMoves ? "car" : "person");
  const waves = wavefronts(kit);
  const speeds = (speed: number, back: boolean) => {
    const heard = spec.heard[back ? 1 : 0]!;
    return { source: heard.source.yours * speed + heard.source.steady, listener: heard.listener.yours * speed + heard.listener.steady };
  };
  const goingAway = first.source.yours < 0 || first.listener.yours < 0;
  const start = { source: passing ? 120 : goingAway && !still ? 390 : 230, listener: passing ? 500 : goingAway && still ? 510 : 720 };
  const listenerY = passing ? 322 : ROAD_Y;
  const siren = kit.label(`Siren ${spec.sirenHz.toFixed(0)} Hz`, 23);
  const wanted = kit.label(passing ? `${first.hz} Hz coming, ${spec.heard[1]!.hz} Hz going` : `You hear ${first.hz} Hz`, 24, "#1d2440", "rgb(255 226 120 / 95%)");
  const steady = first.listener.steady !== 0 ? kit.label(`${first.listener.steady} m/s towards it`, 22) : null;

  kit.rod(kit.flat("#ffffff"), 10).span({ x: ARROW.x0, y: ARROW.y }, { x: ARROW.x1, y: ARROW.y }, 60);
  for (let speed = 0; speed <= spec.fastest; speed += 10) {
    kit.place(kit.box(kit.flat("#ffffff"), 3, 20, 4), arrowX(spec, speed), ARROW.y, 64);
    kit.label(`${speed}`, 22).at(arrowX(spec, speed), ARROW.y + 31, 70);
  }
  const arrow = kit.arrow("#ffd23f", 11);
  const knob = kit.ball("#ffd23f", 16);
  const value = kit.label("", 27);
  const sparks = kit.bits();

  return ({ current: state, time, reducedMotion }: FrameView<DopplerState>) => {
    const driving = state.drivingSince !== null;
    const progress = driving ? Math.min(1, (state.time - state.drivingSince!) / DRIVE_SECONDS) : state.solved || state.misses >= 3 ? 1 : 0;
    const back = passing && progress > 0.5;
    const sourceX = start.source + (still ? 0 : passing ? progress * 700 : Math.sign(first.source.yours + first.source.steady) * progress * 230);
    const listenerX = start.listener - (listenerMoves ? Math.sign(first.listener.yours + first.listener.steady) * progress * 150 : 0);
    kit.place(source.body, sourceX, ROAD_Y, 10);
    kit.place(listener.body, listenerX, listenerY, passing ? 70 : 10);
    // A listener riding towards the source faces it; one riding away, or driving up to it, faces the way it goes.
    listener.body.scale.x = first.listener.yours < 0 ? 1 : -1;
    flash(kit, source.lamp, time, reducedMotion);
    // In a puzzle the picture shows your setting's own wavefronts: compare their bunching as you change it.
    const rightward = still ? 0 : passing ? state.speed : speeds(state.speed, back).source;
    waves(sourceX, ROAD_Y - 6, rightward, reducedMotion ? 0 : time);
    siren.at(Math.min(860, Math.max(110, sourceX)), ROAD_Y - 72, 50);
    wanted.at(Math.min(780, Math.max(180, passing ? 480 : listenerX)), 138, 60);
    steady?.at(listenerX, ROAD_Y + 52, 80);
    const x = arrowX(spec, state.speed);
    arrow.span({ x: ARROW.x0, y: ARROW.y }, { x: Math.max(ARROW.x0 + 1, x), y: ARROW.y }, 76);
    kit.place(knob, x, ARROW.y, 80);
    knob.scale.setScalar(state.dragging ? 1.25 : 1);
    value.set(`${first.source.yours === 0 ? "your" : spec.rider} speed ${state.speed.toFixed(1)} m/s`);
    value.at(Math.min(780, Math.max(180, x)), ARROW.y - 32, 90);
    sparks(state.fx, 90);
  };
}

function buildChase(kit: Kit, spec: Chase) {
  const stripes = road(kit);
  const police = actor(kit, "police");
  const van = actor(kit, "van");
  const waves = wavefronts(kit);
  const gap = kit.label("", 27);
  // The jingle's pitch as heard, on a dial from 40 Hz below to 40 Hz above its true note.
  const dial = { x0: 270, x1: 690, y: 392 };
  const dialX = (hz: number) => dial.x0 + (Math.min(40, Math.max(-40, hz - JINGLE_HZ)) / 80 + 0.5) * (dial.x1 - dial.x0);
  kit.rod(kit.flat("#ffffff"), 10).span({ x: dial.x0, y: dial.y }, { x: dial.x1, y: dial.y }, 60);
  kit.place(kit.box(kit.flat("#3ed6a5"), dialX(JINGLE_HZ + spec.within) - dialX(JINGLE_HZ - spec.within), 30, 4), dialX(JINGLE_HZ), dial.y, 62);
  for (const offset of [-40, -20, 0, 20, 40]) kit.label(`${JINGLE_HZ + offset}`, 21).at(dialX(JINGLE_HZ + offset), dial.y + 31, 70);
  const needle = kit.box(kit.flat("#ff4d6d"), 9, 38, 10);
  const heard = kit.label("", 25);
  kit.label("Hold: brake", 24).at(140, 160, 40);
  kit.label("Hold: gas", 24).at(790, 160, 40);
  const sparks = kit.bits();
  let travelled = 0;
  let last = 0;

  return ({ current: state, time, reducedMotion }: FrameView<DopplerState>) => {
    const dt = state.time >= last ? state.time - last : 0;
    last = state.time;
    travelled += state.speed * dt * 9;
    stripes(reducedMotion ? 0 : travelled);
    const policeX = 200;
    const vanX = Math.min(900, Math.max(policeX + 96, 285 + state.gap * 2.7));
    kit.place(police.body, policeX, ROAD_Y, 10);
    kit.place(van.body, vanX, ROAD_Y, 10);
    flash(kit, police.lamp, time, reducedMotion);
    const speed = vanSpeed(spec, state.time);
    waves(vanX, ROAD_Y - 8, speed, reducedMotion ? 0 : time);
    gap.set(`${Math.max(0, state.gap).toFixed(0)} m behind${state.gap <= CATCH_GAP.maximum ? " · close enough" : ""}`);
    gap.at(480, 140, 50);
    const hz = jingleHeard(state.speed, speed);
    kit.place(needle, dialX(hz), dial.y, 76);
    heard.set(`Jingle: ${hz.toFixed(0)} Hz`);
    heard.at(480, dial.y - 36, 90);
    sparks(state.fx, 90);
  };
}

export const createDopplerView = (options: ViewOptions) =>
  createPlaneView<DopplerState>(options, {
    plane: "wall",
    theme: (level) => (caseOf(level).kind === "chase" ? "evening" : "day"),
    build: (kit, level) => {
      const spec = caseOf(level);
      return spec.kind === "chase" ? buildChase(kit, spec) : buildMatch(kit, spec);
    },
    events: (state) => state.events,
  });
