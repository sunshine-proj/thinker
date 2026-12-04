import { createPlaneView, type Kit } from "../../../game-engine/play3d/three/plane";
import type { ViewOptions } from "../../../game-engine/play3d/types";
import { ARENA, caseOf, readingFor, toStage, type DetectiveState } from "./rules";

function build(kit: Kit, level: number) {
  const round = caseOf(level);
  const side = 100 * ARENA.scale;
  const middle = toStage({ xCm: 50, yCm: 50 });
  kit.place(kit.box("#232c63", side + 16, side + 16, 8), middle.x, middle.y, -12);
  for (let cm = 0; cm <= 100; cm += 10) {
    const line = kit.flat("#6b7bd6", cm % 50 === 0 ? 0.8 : 0.35);
    kit.rod(line, 1.5).span(toStage({ xCm: cm, yCm: 0 }), toStage({ xCm: cm, yCm: 100 }), -5);
    kit.rod(line, 1.5).span(toStage({ xCm: 0, yCm: cm }), toStage({ xCm: 100, yCm: cm }), -5);
  }
  for (const cm of [0, 50, 100]) {
    const along = toStage({ xCm: cm, yCm: 0 });
    kit.label(`${cm} cm`, 14).at(along.x, along.y + 14, 4);
    if (cm > 0) kit.label(`${cm}`, 14).at(toStage({ xCm: 0, yCm: cm }).x - 24, toStage({ xCm: 0, yCm: cm }).y, 4);
  }
  const probes = Array.from({ length: round.maxProbes }, () => {
    const dot = kit.ball("#ffd23f", 8);
    const force = kit.arrow("#2bd98a", 5);
    const text = kit.label("", 15);
    return { dot, force, text };
  });
  const cursor = kit.ring(kit.flat("#ff5db1"), 13, 2);
  const marker = kit.group();
  kit.ring(kit.flat("#ffffff"), 18, 3, marker);
  const guess = kit.label("?", 22, "#ffffff", "rgb(123 92 255 / 95%)", marker);
  guess.sprite.position.y = kit.u(30);
  const truth = kit.group();
  const sphere = kit.ball(round.hidden.chargeNanocoulombs > 0 ? "#e2463b" : "#3f7fd1", 15, truth);
  sphere.castShadow = false;
  const name = kit.label("", 20, "#1d2440", "rgb(255 210 63 / 95%)", truth);
  name.sprite.position.y = kit.u(-30);
  kit.critter("#ffd8a8", 34).position.copy(kit.pos(150, 330));
  kit.label("Detective Pip", 16).at(150, 390, 20);

  return ({ current: state }: { current: DetectiveState }) => {
    probes.forEach(({ dot, force, text }, i) => {
      const probe = state.probes[i];
      dot.visible = probe !== undefined;
      force.object.visible = false;
      text.set("");
      if (!probe) return;
      const at = toStage(probe);
      kit.place(dot, at.x, at.y, 6);
      const reading = readingFor(round, probe);
      const length = Math.min(90, 28 + 22 * Math.max(0, Math.log10(reading.magnitudeMicronewtons * 100)));
      const radians = (reading.directionDegrees * Math.PI) / 180;
      force.span(at, { x: at.x + Math.cos(radians) * length, y: at.y - Math.sin(radians) * length }, 10);
      text.set(`${i + 1}: ${reading.magnitudeMicronewtons.toFixed(3)} µN`);
      text.at(at.x, at.y + 22, 30);
    });
    const here = toStage(state.cursor);
    kit.place(cursor, here.x, here.y, 8);
    const there = toStage(state.guess);
    kit.place(marker, there.x, there.y, 14);
    const charge = state.guess.chargeNanocoulombs;
    guess.set(charge === 0 ? "?" : `? ${charge > 0 ? "+" : ""}${charge} nC`);
    truth.visible = state.answer !== null;
    const real = toStage(round.hidden);
    kit.place(truth, real.x, real.y, 20);
    name.set(`${round.hidden.chargeNanocoulombs > 0 ? "+" : ""}${round.hidden.chargeNanocoulombs} nC`);
  };
}

export const createDetectiveView = (options: ViewOptions) => createPlaneView<DetectiveState>(options, { plane: "wall", theme: "night", build, events: (state) => state.events });
