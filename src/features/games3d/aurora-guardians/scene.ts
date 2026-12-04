import { createPlaneView, type Kit } from "../../../game-engine/play3d/three/plane";
import type { ViewOptions } from "../../../game-engine/play3d/types";
import { MAX_FIELD, SCENE, STORMS, UNIT_PX, type AuroraState, type Zone } from "./rules";

const GROUND = 526;
const toStage = (x: number, y: number) => ({ x: x * UNIT_PX, y: 540 - y * UNIT_PX });
const LINES = 15;

function build(kit: Kit, level: number) {
  const storm = STORMS[level]!;
  kit.ground(GROUND, "#1f3a6a", 200);
  const zone = (area: Zone, colour: string) => kit.place(kit.box(kit.flat(colour), (area.to - area.from) * UNIT_PX, 12, 90), ((area.from + area.to) / 2) * UNIT_PX, GROUND - 4, 0);
  zone(storm.aurora, "#3ed6a5");
  for (const city of storm.cities) {
    zone(city, "#8890b0");
    for (let x = city.from + 0.4; x < city.to - 0.4; x += 0.8) {
      const tall = 16 + ((x * 37) % 24);
      kit.place(kit.box("#3b4168", 22, tall, 30), x * UNIT_PX, GROUND - 10 - tall / 2);
      kit.place(kit.box(kit.flat("#fff2b3"), 5, 5, 2), x * UNIT_PX - 3, GROUND - tall, 17);
    }
  }
  kit.label("Polar sky", 20).at(((storm.aurora.from + storm.aurora.to) / 2) * UNIT_PX, GROUND - 44, 50);
  kit.label("Solar wind ↘", 20).at(((storm.entry.from + storm.entry.to) / 2) * UNIT_PX, 66, 20);
  for (const satellite of storm.satellites) {
    const at = toStage(satellite.x, satellite.y);
    kit.place(kit.box("#c9d1e0", 17, 17, 17), at.x, at.y);
    for (const side of [-1, 1]) kit.place(kit.box("#3f7fd1", 19, 11, 3), at.x + side * 22, at.y);
  }
  // The aurora curtains glow above where particles came down.
  const curtains = Array.from({ length: 40 }, () => {
    const green = kit.flat("#3ed6a5", 0.3);
    const violet = kit.flat("#9b7cff", 0.3);
    const sheet = kit.box(green, 26, 210, 3);
    return { sheet, green, violet };
  });
  const lines = Array.from({ length: LINES }, () => kit.rod(kit.flat("#4f86c8", 0.55), 2));
  const pointer = kit.arrow("#7fd0ff", 6);
  const protons = kit.dots("#ff6b5a", 6, 40);
  const electrons = kit.dots("#7fd0ff", 4, 40);
  const protonTrail = kit.dots("#ff6b5a", 1.8, 900);
  const electronTrail = kit.dots("#7fd0ff", 1.8, 900);
  const flashes = kit.dots("#ff6b5a", 18, 12);

  return ({ current: state, time, reducedMotion }: { current: AuroraState; time: number; reducedMotion: boolean }) => {
    curtains.forEach(({ sheet, green, violet }, i) => {
      const glow = state.glows[i];
      sheet.visible = glow !== undefined && glow.age < 6;
      if (!glow || !sheet.visible) return;
      const material = glow.electron ? violet : green;
      material.opacity = 0.42 * (1 - glow.age / 6);
      sheet.material = material;
      kit.place(sheet, glow.x * UNIT_PX + (reducedMotion ? 0 : Math.sin(time * 1.3 + glow.x) * 8), GROUND - 110, -20 - (i % 3) * 8);
    });
    // The field lines: parallel, and closer together for a stronger field.
    const shown = state.strength > 0.05;
    const ux = Math.cos(state.angle);
    const uy = Math.sin(state.angle);
    const spacing = 4.5 - 3 * (state.strength / MAX_FIELD);
    lines.forEach((line, i) => {
      const offset = (i - (LINES - 1) / 2) * spacing;
      const x = SCENE.width / 2 - uy * offset;
      const y = SCENE.height / 2 + ux * offset;
      line.mesh.visible = shown;
      if (shown) line.span(toStage(x - ux * 40, y - uy * 40), toStage(x + ux * 40, y + uy * 40), -40);
    });
    const centre = toStage(SCENE.width / 2, SCENE.height / 2);
    pointer.span({ x: centre.x - ux * 40, y: centre.y + uy * 40 }, { x: centre.x + ux * 40, y: centre.y - uy * 40 }, -30);
    const kinds = [
      { mine: state.flying.filter((p) => p.chargeToMass > 0), ball: protons, trail: protonTrail },
      { mine: state.flying.filter((p) => p.chargeToMass < 0), ball: electrons, trail: electronTrail },
    ];
    for (const { mine, ball, trail } of kinds) {
      ball.set(mine.map((p) => toStage(p.position.x, p.position.y)));
      // The trail is the spiral seen from the side.
      trail.set(mine.flatMap((p) => p.trail.map((point) => toStage(point.x, point.y))));
    }
    flashes.set(state.flashes.map((flash) => toStage(flash.x, flash.y)), (i) => 0.5 + state.flashes[i]!.age);
  };
}

export const createAuroraView = (options: ViewOptions) => createPlaneView<AuroraState>(options, { plane: "wall", theme: "space", build, events: (state) => state.events });
