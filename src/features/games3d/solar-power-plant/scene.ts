import { lightColour } from "../../../game-engine/play3d/photonKnob";
import { buildLightWave } from "../../../game-engine/play3d/three/hydrogen";
import { createPlaneView, type Kit } from "../../../game-engine/play3d/three/plane";
import type { FrameView, ViewOptions } from "../../../game-engine/play3d/types";
import { calculatePhotonEnergyEv } from "../../../physics/quantum";
import { robotOf, solarMessage, type SolarState } from "./rules";

const LAMP = { x: 130, y: 150 };
const PANEL = { x: 440, y: 300 };

function buildScene(kit: Kit, level: number) {
  const robot = robotOf(level);
  const bulb = kit.flat("#ffffff");
  kit.place(kit.ball(bulb, 30), LAMP.x, LAMP.y, 0);
  const halo = kit.flat("#ffffff", 0.25);
  const glow = kit.ball(halo, 44);
  kit.place(glow, LAMP.x, LAMP.y, 0);
  kit.place(kit.box("#5c6784", 76, 22, 40), LAMP.x, LAMP.y - 38, 0);
  const wave = buildLightWave(kit, { x: 190, y: 150 }, { x: 420, y: 150 });
  const beam = kit.flat("#ffffff", 0.7);
  const rays = [0, 1, 2].map(() => kit.rod(beam, 4));
  kit.place(kit.box("#adb5bd", 230, 26, 70), PANEL.x, PANEL.y, 0);
  kit.label(`${robot.panel.name} panel · grip φ = ${robot.panel.workFunctionEv} eV`, 16).at(PANEL.x, PANEL.y + 36, 50);
  const electrons = kit.dots("#74c0fc", 6, 24);
  kit.rod(kit.flat("#8fa3c8"), 4).span({ x: PANEL.x + 115, y: PANEL.y }, { x: 720, y: PANEL.y }, 10);
  const body = kit.own("#868e96");
  kit.place(kit.box(body, 90, 100, 60), 765, 285, 0);
  for (const side of [-1, 1]) kit.place(kit.ball("#ffffff", 11), 765 + side * 20, 262, 34);
  kit.label(`robot: ${robot.batteryVolts} V battery, needs ${robot.needMilliamps} mA`, 16).at(765, 354, 40);
  const photon = kit.label("", 19);
  const outcome = kit.label("", 18);
  const say = kit.caption(480, 402, 68, 17);
  const sparks = kit.bits();

  return ({ current: state, time, reducedMotion }: FrameView<SolarState>) => {
    const { wavelength, watts } = state.tune.values;
    const colour = lightColour(wavelength);
    for (const skin of [bulb, halo, beam]) skin.color.set(colour);
    glow.scale.setScalar(0.6 + watts * 0.45);
    wave(wavelength, reducedMotion ? 0 : time);
    rays.forEach((ray, i) => ray.span({ x: LAMP.x + 28, y: LAMP.y + 8 }, { x: PANEL.x - 60 + i * 60, y: PANEL.y - 14 }, 0, 0, 1 + watts * 3));
    photon.set(`each photon ${calculatePhotonEnergyEv(wavelength).toFixed(2)} eV`);
    photon.at(310, 106, 30);
    const result = state.result;
    const flying = result && result.kinetic > 0 ? Math.min(24, Math.ceil(result.milliamps / 3) + 2) : 0;
    electrons.set(Array.from({ length: flying }, (_, i) => {
      const t = ((reducedMotion ? 0 : time * 0.7) + i / flying) % 1;
      return result!.kinetic >= robot.batteryVolts ? { x: PANEL.x + 40 + t * 280, y: PANEL.y - 20 - Math.sin(t * Math.PI) * 50 } : { x: PANEL.x - 90 + ((i * 37) % 200), y: PANEL.y - 18 - Math.abs(Math.sin(t * Math.PI)) * 40 };
    }), undefined, 40);
    outcome.set(!result ? "" : result.kinetic <= 0 ? "no electrons escape" : `electrons: ${result.kinetic.toFixed(2)} eV · ${result.milliamps.toFixed(1)} mA`);
    outcome.at(PANEL.x + 60, 196, 40);
    body.color.set(result?.charges ? "#51cf66" : "#868e96");
    say(solarMessage(state, level));
    sparks(state.fx, 60);
  };
}

export const createSolarView = (options: ViewOptions) => createPlaneView<SolarState>(options, { plane: "wall", theme: "evening", build: (kit, level) => buildScene(kit, level), events: (state) => state.events });
