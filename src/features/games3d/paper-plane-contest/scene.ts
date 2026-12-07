import { createPlaneView, type Kit } from "../../../game-engine/play3d/three/plane";
import type { FrameView, ViewOptions } from "../../../game-engine/play3d/types";
import { FIELD, FLIGHT_SECONDS, contestOf, fieldLength, inZone, type PlaneState } from "./rules";

function build(kit: Kit, level: number) {
  const contest = contestOf(level);
  const far = fieldLength(contest);
  const scaleX = FIELD.width / far;
  const scaleY = Math.min(scaleX * 4, 260 / contest.launchHeight);
  const at = (x: number, height: number) => ({ x: FIELD.x + x * scaleX, y: FIELD.ground - height * scaleY });
  kit.ground(FIELD.ground, "#5cb86a", 200, 20);
  const from = at(contest.zone[0], 0).x;
  const to = at(Math.min(contest.zone[1], far), 0).x;
  kit.place(kit.box("#ff8fb1", to - from, 10, 50), (from + to) / 2, FIELD.ground - 4, 24);
  kit.label(contest.zone[1] === 100 ? `${contest.zone[0]} m or more` : `mat ${contest.zone[0]}–${contest.zone[1]} m`, 17).at((from + to) / 2, FIELD.ground + 30, 60);
  const top = at(0, contest.launchHeight);
  kit.place(kit.box("#adb5bd", 50, FIELD.ground - top.y, 60), FIELD.x - 26, (FIELD.ground + top.y) / 2, 0);
  kit.label(`${contest.launchHeight} m up`, 16).at(FIELD.x, top.y - 36, 40);
  const plane = kit.group();
  const body = kit.cone("#ffffff", 9, 46, plane);
  body.rotation.z = -Math.PI / 2;
  const wings = kit.box("#dbe7ff", 18, 4, 60, plane);
  wings.position.x = -kit.u(6);
  const trail = kit.dots("#ffffff", 3, 40);
  // A close-up of the folded plane, seen from above: this is what dragging changes.
  const model = kit.group();
  const left = kit.box("#ffffff", 100, 100, 6, model);
  const spine = kit.box("#3f7fd1", 8, 100, 8, model);
  kit.label("your wings, from above", 15).at(480, 82, 20);
  const shape = kit.label("", 17);
  const say = kit.caption(480, 495, 66, 17);

  return ({ current: state }: FrameView<PlaneState>) => {
    const { aspect, angle } = state.tune.values;
    // The same wing area, spread long and thin or short and wide.
    const span = 55 * Math.sqrt(aspect);
    const chord = span / aspect;
    left.scale.set(span / 100, chord / 100, 1);
    spine.scale.y = (chord + 26) / 100;
    kit.place(model, 480, 150, 30);
    shape.set(`shape ${aspect.toFixed(1)} · nose up ${angle.toFixed(1)}°`);
    shape.at(480, 215, 30);
    const flight = state.flight;
    const progress = flight ? Math.min(1, state.time / FLIGHT_SECONDS) : 0;
    const spot = at(Math.min(far, (flight?.distance ?? 0) * progress), contest.launchHeight * (1 - progress));
    kit.place(plane, spot.x, spot.y - 8, 30);
    kit.turn(plane, (-angle * Math.PI) / 180);
    wings.scale.z = 0.4 + aspect / 6;
    trail.set(flight ? Array.from({ length: 40 }, (_, i) => at(Math.min(far, (flight.distance * progress * i) / 39), contest.launchHeight * (1 - (progress * i) / 39))) : [], undefined, 10);
    const done = flight && progress >= 1;
    say(!flight ? contest.goal : !done ? "Whoosh…" : inZone(contest, flight.distance) ? `It glided ${flight.distance.toFixed(1)} m!` : flight.stalled ? "Stalled: the nose was too high." : `${flight.distance.toFixed(1)} m: ${flight.distance < contest.zone[0] ? "not far enough." : "too far."}`);
  };
}

export const createPaperPlaneView = (options: ViewOptions) => createPlaneView<PlaneState>(options, { plane: "wall", theme: "day", build, events: (state) => state.events });
