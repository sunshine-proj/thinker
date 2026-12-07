import { createPlaneView, type Kit } from "../../../game-engine/play3d/three/plane";
import type { FrameView, ViewOptions } from "../../../game-engine/play3d/types";
import { calculateReboundHeight } from "../../../physics/mechanics";
import { DROP, HIGH, LOW } from "./cases";
import { BASELINE, COURT_Y, NET_HEIGHT, NET_X, PX_PER_M, SERVICE_LINE, ballAt, caseOf, pointOf, stageX, stageY, strokeNow, swing, type TennisState } from "./rules";

/** The two ball tests: a drop beside a scale, or a fall past a speed gauge. */
function buildTest(kit: Kit, level: number) {
  const entry = caseOf(level)!;
  const bounce = entry.id === "the-bounce-test";
  kit.ground(COURT_Y, "#2f9e6b", 200, -40);
  const at = (metres: number) => COURT_Y - metres * 122;
  if (bounce) {
    kit.place(kit.box(kit.flat("#37b24d", 0.8), 320, (HIGH - LOW) * 122, 4), 480, at((HIGH + LOW) / 2), -20);
    kit.label("approved", 17).at(270, at((HIGH + LOW) / 2), 20);
    kit.rod(kit.flat("#495057"), 3).span({ x: 320, y: at(DROP) }, { x: 640, y: at(DROP) });
    kit.label(`drop ${DROP} m`, 17).at(250, at(DROP), 20);
  }
  const marker = kit.rod(kit.flat("#e8590c"), 5);
  const name = kit.label("", 20);
  const ball = kit.ball("#c0eb34", 20);
  const weight = bounce ? null : kit.arrow("#e03131", 8);
  const drag = bounce ? null : kit.arrow("#1971c2", 8);
  const note = kit.caption(480, 70, 60);
  let shot = 0;
  let since = 0;

  return ({ current: state, time, reducedMotion }: FrameView<TennisState>) => {
    const lab = state.lab!;
    const set = lab.tune.values.value;
    if (lab.shots !== shot) {
      shot = lab.shots;
      since = time;
    }
    note(lab.judged?.message ?? "");
    if (!bounce) {
      kit.place(ball, 480, 260, 10);
      // Weight stays the same; drag grows with the square of the speed you set.
      weight!.span({ x: 480, y: 285 }, { x: 480, y: 385 }, 20);
      drag!.span({ x: 480, y: 235 }, { x: 480, y: 235 - Math.min(180, 100 * (set / entry.answer) ** 2) }, 20);
      name.set(entry.text(set));
      name.at(620, 260, 30);
      marker.mesh.visible = false;
      return;
    }
    const rebound = lab.judged ? calculateReboundHeight(DROP, lab.judged.value) : null;
    marker.mesh.visible = rebound !== null;
    if (rebound !== null) marker.span({ x: 560, y: at(rebound) }, { x: 700, y: at(rebound) }, 10);
    name.set(rebound === null ? "" : `${rebound.toFixed(2)} m`);
    name.at(760, at(rebound ?? 0), 20);
    let height = DROP;
    if (lab.shots > 0 && rebound !== null) {
      const down = Math.sqrt((2 * DROP) / 9.81);
      const up = Math.sqrt((2 * rebound) / 9.81);
      const age = reducedMotion ? down + up : time - since;
      height = age < down ? DROP - 4.905 * age * age : age < down + up ? rebound - 4.905 * (down + up - age) ** 2 : rebound;
    }
    kit.place(ball, 480, at(Math.max(0, height)) - 20, 10);
  };
}

function buildCourt(kit: Kit, level: number) {
  kit.ground(COURT_Y, "#2f9e6b", 200, -40);
  const line = (metres: number) => kit.place(kit.box(kit.flat("#ffffff"), 5, 5, 130), stageX(metres), COURT_Y - 1, 0);
  for (const x of [0, SERVICE_LINE, BASELINE]) line(x);
  kit.place(kit.box(kit.flat("#ffffff", 0.75), 6, NET_HEIGHT * PX_PER_M, 150), stageX(NET_X), stageY(NET_HEIGHT / 2), 0);
  kit.label("net", 14).at(stageX(NET_X), COURT_Y + 20, 20);
  kit.label("baseline", 14).at(stageX(BASELINE) - 14, COURT_Y + 20, 20);
  const zone = kit.box(kit.flat("#ffd43b", 0.9), 1, 6, 120);
  const zoneName = kit.label("", 15);
  const player = kit.group();
  kit.box("#1c7ed6", 16, 28, 16, player).position.y = kit.u(14);
  kit.critter("#ffd8a8", 11, player).position.y = kit.u(38);
  const racket = kit.rod("#495057", 4);
  const opponent = kit.group();
  const body = kit.box("#e64980", 18, 1, 18, opponent);
  const head = kit.critter("#ffd8a8", 12, opponent);
  const aim = kit.arrow("#1d2440", 4);
  const ball = kit.ball("#c0eb34", 9);
  const trail = kit.dots("#e9ff9e", 2.5, 100);
  const note = kit.caption(480, 90, 64);

  return ({ current: state }: FrameView<TennisState>) => {
    const stroke = strokeNow(state, level);
    const [from, to] = stroke.land;
    zone.scale.x = (to - from) * PX_PER_M;
    kit.place(zone, stageX((from + to) / 2), COURT_Y - 2, 0);
    zoneName.set(stroke.kick ? `bounce ≥ ${stroke.kick} m at the baseline` : "land here");
    zoneName.at(stageX((from + to) / 2), COURT_Y - 22, 70);
    const contact = { x: stageX(stroke.at), y: stageY(stroke.height) };
    kit.place(player, contact.x - 22, COURT_Y, 0);
    racket.span({ x: contact.x - 20, y: COURT_Y - 28 }, contact, 10);
    opponent.visible = Boolean(stroke.over);
    if (stroke.over) {
      // Their racket reaches the height you must clear.
      const reach = stroke.over.height * PX_PER_M;
      body.scale.y = reach - 20;
      body.position.y = kit.u((reach - 20) / 2);
      head.position.y = kit.u(reach - 12);
      kit.place(opponent, stageX(stroke.over.x), COURT_Y, 0);
    }
    const { speed, angle } = swing(state, level);
    const radians = (angle * Math.PI) / 180;
    aim.span(contact, { x: contact.x + Math.cos(radians) * speed * 2.2, y: contact.y - Math.sin(radians) * speed * 2.2 }, 20);
    aim.object.visible = !state.shot;
    const spot = state.shot ? ballAt(state.shot, state.time) : { x: stroke.at, y: stroke.height };
    kit.place(ball, stageX(spot.x), stageY(spot.y), 10);
    const seen = state.shot ? state.shot.path.slice(0, Math.floor(state.time / 0.02)) : [];
    trail.set(seen.filter((_, i) => i % 2 === 0).map((p) => ({ x: stageX(p.x), y: stageY(p.y) })));
    // The goal is in the HUD at first; after that, what happened to the last ball.
    const first = state.message === pointOf(level).goal;
    note(state.shot ? (state.time >= state.shot.landed * 0.02 ? state.shot.message : "") : first ? "" : state.message);
  };
}

export const createTennisView = (options: ViewOptions) => createPlaneView<TennisState>(options, { plane: "wall", theme: "day", build: (kit, level) => (caseOf(level) ? buildTest(kit, level) : buildCourt(kit, level)), events: (state) => state.events });
