import { createPlaneView, type Kit } from "../../../game-engine/play3d/three/plane";
import type { ViewOptions } from "../../../game-engine/play3d/types";
import { calculateSleepingSpin, type TopDesign } from "../../../physics/mechanics";
import { BOUTS, CHIPS, RIMS, designTop, type ArenaState } from "./rules";

interface Spinner {
  readonly spin: number;
  readonly phase: number;
  readonly standing: boolean;
  readonly time: number;
}

/** A top model that can be refitted with any rim and size. Its tip is at the group's origin. */
function makeTop(kit: Kit, name: string) {
  const holder = kit.group();
  const lean = kit.group(holder);
  const turning = kit.group(lean);
  const body = kit.cone("#f4f1ff", 26, 40, turning);
  body.rotation.x = Math.PI;
  body.position.y = kit.u(20);
  const rim = kit.ring(RIMS[1].colour, 40, 11, turning);
  rim.position.y = kit.u(44);
  const lid = kit.can("#f4f1ff", 36, 8, turning);
  lid.position.y = kit.u(48);
  kit.can("#1d2440", 5, 36, turning).position.y = kit.u(66);
  kit.ball("#ffd23f", 8, turning).position.y = kit.u(86);
  // Stripes on the lid make the turning visible.
  for (const side of [-1, 1]) kit.box("#1d2440", 22, 4, 8, turning).position.set(kit.u(side * 20), kit.u(53), 0);
  const label = kit.label("", 22);
  const shadow = kit.disc(kit.flat("#000000", 0.2), 46);

  return (x: number, y: number, design: TopDesign, colour: string, size: number, spinner: Spinner, time: number, reducedMotion: boolean) => {
    const limit = calculateSleepingSpin(design);
    let tilt = 0;
    let swing = 0;
    if (!spinner.standing && spinner.spin >= 0 && spinner.time > 0) {
      tilt = 1.15;
    } else if (spinner.spin > 0 && spinner.spin < 1.8 * limit && !reducedMotion) {
      tilt = 0.3 * (1 - (spinner.spin - limit) / (0.8 * limit));
      swing = time * 7;
    }
    kit.place(holder, x, y, 4);
    holder.scale.setScalar(0.85 + size * 0.28);
    lean.rotation.set(tilt * Math.sin(swing), 0, tilt * Math.cos(swing));
    // Turned slower than life, so the stripes can still be followed.
    turning.rotation.y = reducedMotion ? 0 : spinner.phase / 12;
    rim.material = kit.paint(colour);
    label.set(`${name}: ${spinner.standing ? (spinner.spin > 0 ? `${Math.round((spinner.spin * 60) / (2 * Math.PI))} rpm` : "ready") : "fallen"}`);
    label.at(x, y, 150);
    kit.place(shadow, x, y, 3);
  };
}

function build(kit: Kit, level: number) {
  const bout = BOUTS[level]!;
  kit.field("#151638", 1100, 660).position.y -= kit.u(8);
  const bowl = kit.can("#3b2f74", 300, 12);
  bowl.scale.set(1.4, 1, 0.52);
  kit.place(bowl, 480, 180, -4);
  const surface = kit.can(bout.surface.colour, 285, 6);
  surface.scale.set(1.4, 1, 0.5);
  kit.place(surface, 480, 180, 1);
  const edge = kit.ring("#7b5cff", 300, 7);
  edge.scale.set(1.4, 0.52, 1);
  kit.place(edge, 480, 180, 6);

  const mine = makeTop(kit, "You");
  const rival = makeTop(kit, bout.rival.name);
  const rivalDesign = designTop(bout.rival.rim, bout.rival.size);

  const chips = CHIPS.map((chip) => {
    const plate = kit.box("#2a2b66", chip.width, chip.height, 10);
    kit.place(plate, chip.x + chip.width / 2, chip.y + chip.height / 2, 12);
    const label = kit.label(chip.label, 22);
    label.at(chip.x + chip.width / 2, chip.y + chip.height / 2, 28);
    return { chip, plate, label };
  });
  const sparks = kit.bits();

  return ({ current: state, time, reducedMotion }: { current: ArenaState; time: number; reducedMotion: boolean }) => {
    const design = designTop(state.rim, state.size);
    const choosing = state.phase === "design" || state.phase === "pulling";
    mine(320, 190, design, RIMS[state.rim]!.colour, state.size, state.mine, time, reducedMotion);
    rival(640, 190, rivalDesign, RIMS[bout.rival.rim]!.colour, bout.rival.size, choosing ? { spin: 0, phase: 0, standing: true, time: 0 } : state.rival, time, reducedMotion);
    for (const { chip, plate, label } of chips) {
      const chosen = chip.index === (chip.kind === "rim" ? state.rim : state.size);
      plate.visible = label.sprite.visible = choosing;
      plate.material = kit.paint(chosen ? "#ffd23f" : "#4a4c9e");
      label.set(`${chosen ? "✓ " : ""}${chip.label}`);
    }
    sparks(state.sparks, 12);
  };
}

export const createArenaView = (options: ViewOptions) => createPlaneView<ArenaState>(options, { plane: "floor", theme: "night", build, events: (state) => state.events });
