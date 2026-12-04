import { createPlaneView, type Kit, type StagePoint } from "../../../game-engine/play3d/three/plane";
import type { FrameView, ViewOptions } from "../../../game-engine/play3d/types";
import { RUN_SECONDS, controlText, starMass, startAu, systemLevelOf, toStageAu, type SystemState } from "./rules";

const COLOURS: Readonly<Record<string, string>> = { Planet: "#3f9bff", Red: "#ff6b5a", Green: "#3ed6a5", Blue: "#3f9bff", Comet: "#e9f3ff", Jupiter: "#d9a066" };

function buildScene(kit: Kit, level: number) {
  const entry = systemLevelOf(level);
  const { centre, scale } = entry;
  // Rings every astronomical unit, to judge distances by.
  for (let au = 1; au <= 5 && au * scale < 330; au += 1) kit.place(kit.ring(kit.flat("#39467a"), au * scale, 1), centre.x, centre.y, 0);
  kit.label("1 AU", 15).at(centre.x, centre.y + scale, 8);
  const sun = kit.ball(kit.flat("#ffd23f"), 20);
  kit.place(sun, centre.x, centre.y, 20);
  const glow = kit.ball(kit.flat("#ffd23f", 0.2), 28);
  kit.place(glow, centre.x, centre.y, 20);
  const planets = entry.planets.map((planet, index) => {
    const colour = COLOURS[planet.name] ?? "#3f9bff";
    const body = kit.ball(colour, planet.name === "Jupiter" ? 15 : planet.comet ? 7 : 10);
    const name = kit.label("", 16);
    const plan = kit.dots(colour, 1.3, 90);
    const trail = kit.dots(colour, 2, 302);
    const controlIndex = entry.controls.findIndex((control) => control.planet === index);
    return { planet, index, body, name, plan, trail, controlIndex };
  });
  const chosen = kit.ring(kit.flat("#ffffff"), 18, 2);
  const aim = kit.arrow("#ffd23f", 5);
  const settings = entry.controls.map(() => kit.label("", 17));
  const clock = kit.label("", 19);
  const say = kit.caption(480, 410, 74, 17);
  const sparks = kit.bits();
  // The star lights the system, so nothing in it throws a shadow on the backdrop.
  for (const object of [sun, glow, ...planets.map((model) => model.body)]) object.castShadow = false;

  return ({ current: state, time, reducedMotion }: FrameView<SystemState>) => {
    const run = state.run;
    const share = run ? Math.min(1, (state.time - run.at) / RUN_SECONDS) : 0;
    // A finished run stays on screen until something is changed.
    const showing = run && (!run.done || run.values === state.values) ? run : null;
    const frame = showing ? Math.min(showing.result.frames.length - 1, Math.floor(share * (showing.result.frames.length - 1))) : 0;
    const mass = starMass(level, state.values);
    const size = 0.7 + 0.45 * Math.cbrt(mass);
    sun.scale.setScalar(size);
    glow.scale.setScalar(size * (reducedMotion ? 1 : 1 + 0.04 * Math.sin(time * 3)));
    for (const model of planets) {
      const start = startAu(level, state.values, model.index);
      const au = showing ? showing.result.frames[frame]![model.index]! : start;
      const at = toStageAu(level, au);
      kit.place(model.body, at.x, at.y, 16);
      model.name.set(model.planet.target ? `${model.planet.name}: want ${model.planet.target.years} ${model.planet.target.years === 1 ? "year" : "years"}` : model.planet.name);
      model.name.at(at.x, at.y - 30, 30);
      // Before a run: the circle it starts on. A comet's path is only known once gravity has flown it.
      const r = Math.hypot(start.x, start.y);
      model.plan.set(showing || model.planet.comet ? [] : Array.from({ length: 90 }, (_, i) => toStageAu(level, { x: r * Math.cos((i / 90) * 2 * Math.PI), y: r * Math.sin((i / 90) * 2 * Math.PI) })), undefined, 2);
      const path: StagePoint[] = showing ? showing.result.frames.slice(0, frame + 1).map((positions) => toStageAu(level, positions[model.index]!)) : [];
      model.trail.set(path, undefined, 4);
    }
    const control = entry.controls[state.selected]!;
    const spot = control.planet === undefined ? centre : toStageAu(level, startAu(level, state.values, control.planet));
    const idle = !showing && !state.won;
    chosen.visible = idle;
    kit.place(chosen, spot.x, spot.y, 16);
    chosen.scale.setScalar(control.planet === undefined ? size * 1.9 : 1);
    // A comet's launch speed, drawn as an arrow across its start.
    const speedIndex = entry.controls.findIndex((c) => c.kind === "speed");
    aim.object.visible = idle && speedIndex >= 0;
    if (aim.object.visible) aim.span(spot, { x: spot.x, y: spot.y - 20 - (state.values[speedIndex]! - 28) * 9 }, 16);
    settings.forEach((label, index) => {
      label.set(`${index === state.selected && entry.controls.length > 1 ? "▶ " : ""}${controlText(level, state.values, index)}`);
      label.at(120, 90 + index * 34, 30);
    });
    clock.set(showing ? `${(share * showing.result.span).toFixed(1)} years gone` : "");
    clock.at(820, 90, 30);
    say(state.message);
    sparks(state.fx, 30);
  };
}

export const createSystemView = (options: ViewOptions) => createPlaneView<SystemState>(options, { plane: "floor", theme: "space", build: (kit, level) => buildScene(kit, level), events: (state) => state.events });
