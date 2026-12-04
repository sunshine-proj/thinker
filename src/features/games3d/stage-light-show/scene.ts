import { AdditiveBlending } from "three";
import { createPlaneView, type Kit } from "../../../game-engine/play3d/three/plane";
import type { ViewOptions } from "../../../game-engine/play3d/types";
import { calculateConeSignals, type ConeSignals } from "../../../physics/optics";
import {
  CONTROL_XS,
  CONTROL_Y,
  DIAL_HALF,
  DIAL_STEPS,
  DRESS,
  GEL_IDS,
  LAMP_NAMES,
  LAMP_Y,
  SWATCHES,
  gelSpectrum,
  mixSpectrum,
  notchX,
  screenMix,
  seenSignals,
  showOf,
  swatchSpot,
  targetSignals,
  type LightShowState,
} from "./rules";

const LAMP_COLOURS = ["#ff4d4d", "#3ed65a", "#4d7bff"] as const;
const GEL_COLOURS = { yellow: "#ffe14d", cyan: "#4de8ff", magenta: "#ff4dff" } as const;

/** A colour shown exactly: the screen's red, green and blue amounts that match the stage light's cone signals. */
function showColour(material: ReturnType<Kit["flat"]>, signals: ConeSignals) {
  const [r, g, b] = screenMix(signals);
  material.color.setRGB(r, g, b);
}

function buildScene(kit: Kit, level: number) {
  const show = showOf(level);
  const mixing = show.kind === "mix";
  kit.place(kit.box(kit.flat("#14112b"), 1600, 1000, 10), 480, 270, -90);
  kit.place(kit.box("#1e1a3d", 660, 340, 10), 480, 220, -70);
  kit.place(kit.box("#5a3a22", 760, 24, 120), 480, 388, -30);
  kit.place(kit.box("#2b2050", 760, 12, 30), 480, 36, 0);

  const lamps = mixing ? [0, 1, 2] : [3];
  const lampX = (lamp: number) => (lamp === 3 ? 480 : CONTROL_XS[lamp]!);
  const poolAt = (lamp: number) => (lamp === 0 ? { x: 430, y: 220 } : lamp === 1 ? { x: 530, y: 220 } : lamp === 2 ? { x: 480, y: 290 } : { x: 480, y: 250 });
  // Pools of light on the back wall add up where they overlap, as light does.
  const pools = lamps.map((lamp) => {
    const material = kit.flat("#000000", 0.95);
    material.blending = AdditiveBlending;
    const pool = kit.place(kit.disc(material, 100), poolAt(lamp).x, poolAt(lamp).y, -60 + lamp);
    const beam = kit.rod(material, 8);
    beam.span({ x: lampX(lamp), y: LAMP_Y + 20 }, poolAt(lamp), -20, -58);
    kit.place(kit.box("#3a3f5c", 44, 36, 36), lampX(lamp), LAMP_Y - 4);
    const lens = kit.flat("#ffffff");
    kit.place(kit.ball(lens, 12), lampX(lamp), LAMP_Y + 18, 6);
    return { lamp, material, pool, beam, lens };
  });
  const gels = GEL_IDS.map((id, index) => kit.place(kit.box(kit.flat(GEL_COLOURS[id], 0.75), 44, 8, 30), 470 + index * 8, LAMP_Y + 34 + index * 10, 20));

  // The dancer stands where every beam overlaps: the dress shows the full mix.
  const dancer = kit.group();
  const dress = kit.flat("#ffffff");
  const skirt = kit.cone(dress, 46, 90, dancer);
  skirt.castShadow = false;
  kit.ball("#e8b48a", 17, dancer).position.y = kit.u(62);
  kit.ball("#3b2414", 10, dancer).position.y = kit.u(82);
  const arms = [-1, 1].map((side) => ({ side, mesh: kit.box("#e8b48a", 7, 46, 7, dancer) }));
  for (const side of [-1, 1]) kit.box("#e8b48a", 7, 36, 7, dancer).position.set(kit.u(side * 11), kit.u(-60), 0);
  kit.place(dancer, DRESS.x, DRESS.y + 6, 10);

  const curtains = [0, 1].map(() => kit.box("#a3122a", 1, 340, 14));

  SWATCHES.forEach((swatch, index) => {
    const spot = swatchSpot(index);
    const material = kit.flat("#000000");
    showColour(material, calculateConeSignals(mixSpectrum(swatch.dials)));
    kit.place(kit.disc("#ffffff", 21), spot.x, spot.y, 12);
    kit.place(kit.disc(material, 18), spot.x, spot.y, 14);
    kit.label(swatch.name, 19, "#ffffff", "rgb(20 17 43 / 85%)").at(spot.x + 68, spot.y, 40);
  });

  // The costume designer's sketch and the eye's three cone signals.
  const target = targetSignals(level);
  kit.place(kit.box("#f5efe0", 92, 120, 12), 905, 150, -20);
  const sketch = kit.flat("#000000");
  showColour(sketch, target);
  kit.place(kit.cone(sketch, 30, 70), 905, 150, 10);
  kit.label("Sketch", 23).at(905, 222, 40);
  const bars = LAMP_COLOURS.map((colour, index) => {
    const x = 868 + index * 36;
    const height = (value: number) => (Math.min(1.2, value) / 1.2) * 110;
    kit.place(kit.box("#2b2d4a", 24, 112, 8), x, 316, -20);
    const bar = kit.box(colour, 18, 1, 14);
    kit.place(kit.box(kit.flat("#ffffff"), 32, 5, 20), x, 371 - height(target[index]!), 10);
    kit.label(["L", "M", "S"][index]!, 22).at(x, 390, 60);
    return { bar, x, height };
  });
  kit.label("Cones", 23).at(905, 249, 40);

  // Brightness dials, or the three gels.
  const controls = CONTROL_XS.map((cx, index) => {
    const frame = kit.place(kit.box("#39415c", DIAL_HALF * 2 + 30, 62, 10), cx, CONTROL_Y, -4);
    const text = kit.label("", 24);
    text.at(cx, CONTROL_Y - 44, 40);
    if (mixing) {
      kit.rod(LAMP_COLOURS[index]!, 6).span({ x: notchX(index, 0), y: CONTROL_Y }, { x: notchX(index, DIAL_STEPS), y: CONTROL_Y }, 20);
      for (let step = 0; step <= DIAL_STEPS; step += 1) kit.place(kit.ball("#c9d1e8", 6), notchX(index, step), CONTROL_Y, 20);
      return { frame, text, knob: kit.ball(LAMP_COLOURS[index]!, 15) };
    }
    return { frame, text, knob: kit.box(kit.flat(GEL_COLOURS[GEL_IDS[index]!]), 70, 36, 14) };
  });
  const bits = kit.bits();

  return ({ current: state, time, reducedMotion }: { current: LightShowState; time: number; reducedMotion: boolean }) => {
    for (const { lamp, material, lens } of pools) {
      const dials: [number, number, number] = [0, 0, 0];
      if (lamp < 3) dials[lamp] = state.dials[lamp]!;
      const light = lamp === 3 ? calculateConeSignals(gelSpectrum(state.gels)) : calculateConeSignals(mixSpectrum(dials));
      showColour(material, light);
      const power = lamp === 3 ? 1 : state.dials[lamp]! / DIAL_STEPS;
      lens.color.set(lamp === 3 ? "#ffffff" : LAMP_COLOURS[lamp]!).multiplyScalar(0.15 + 0.85 * power);
    }
    gels.forEach((gel, index) => (gel.visible = !mixing && state.gels[GEL_IDS[index]!]));
    showColour(dress, seenSignals(state, level));
    dancer.rotation.z = reducedMotion ? 0 : Math.sin(time * 3) * (state.matched ? 0.2 : 0.05);
    for (const { side, mesh } of arms) {
      const raised = state.matched ? 1 : 0;
      mesh.position.set(kit.u(side * 28), kit.u(raised ? 52 : 20), 0);
      mesh.rotation.z = side * (raised ? -0.65 : 1.15);
    }
    // The curtains are closed until the show starts, so the first mix can be guessed.
    const open = reducedMotion ? (state.time > 0 ? 1 : 0) : Math.min(1, state.time / 0.8);
    const width = 330 * (1 - open) + 40;
    curtains.forEach((curtain, side) => {
      curtain.scale.x = width;
      kit.place(curtain, side === 0 ? 110 + width / 2 : 850 - width / 2, 210, 40);
    });
    bars.forEach(({ bar, x, height }, index) => {
      const tall = Math.max(1, height(seenSignals(state, level)[index]!));
      bar.scale.y = tall;
      kit.place(bar, x, 371 - tall / 2, 0);
    });
    controls.forEach(({ frame, text, knob }, index) => {
      frame.scale.setScalar(state.selected === index ? 1.08 : 1);
      if (mixing) {
        text.set(`${LAMP_NAMES[index]} ${state.dials[index]}/${DIAL_STEPS}`);
        kit.place(knob, notchX(index, state.dials[index]!), CONTROL_Y, 30);
      } else {
        const id = GEL_IDS[index]!;
        text.set(`${id} gel: ${state.gels[id] ? "IN" : "out"}`);
        kit.place(knob, CONTROL_XS[index]!, CONTROL_Y + (state.gels[id] ? -4 : 6), state.gels[id] ? 24 : 8);
        knob.scale.setScalar(state.gels[id] ? 1 : 0.7);
      }
    });
    bits(state.fx, 80);
  };
}

export const createLightShowView = (options: ViewOptions) => createPlaneView<LightShowState>(options, { plane: "wall", theme: "night", build: (kit, level) => buildScene(kit, level), events: (state) => state.events });
