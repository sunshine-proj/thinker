import { lightColour } from "../../../game-engine/play3d/photonKnob";
import { buildLadder, buildLightWave } from "../../../game-engine/play3d/three/hydrogen";
import { createPlaneView, type Kit } from "../../../game-engine/play3d/three/plane";
import type { FrameView, ViewOptions } from "../../../game-engine/play3d/types";
import { calculatePhotonEnergyEv } from "../../../physics/quantum";
import { IONISE, discoMessage, lineFor, partyOf, type DiscoState } from "./rules";

function buildScene(kit: Kit, level: number) {
  const party = partyOf(level);
  const ladder = buildLadder(kit, 650, 130, 400);
  const wave = buildLightWave(kit, { x: 70, y: 150 }, { x: 450, y: 150 });
  const reading = kit.label("", 21);
  // The disco ball and a floor of tiles that light up with the colours already won.
  const ball = kit.ball("#c7d6ee", 30);
  kit.place(ball, 300, 235, 0);
  const tiles = party.targets.map((target, index) => {
    const skin = kit.own("#3a2a55");
    const x = 300 + (index - (party.targets.length - 1) / 2) * 92;
    kit.place(kit.box(skin, 82, 34, 20), x, 330, 0);
    kit.label(target === IONISE ? "free!" : `to step ${target}`, 15).at(x, 362, 30);
    return { skin, colour: target === IONISE ? "#e599f7" : lightColour(lineFor(party.start, target)) };
  });
  const dancer = kit.critter("#ff8fb1", 18);
  const say = kit.caption(330, 398, 56, 16);
  const sparks = kit.bits();

  return ({ current: state, time, reducedMotion }: FrameView<DiscoState>) => {
    const wavelength = state.tune.values.wavelength;
    wave(wavelength, reducedMotion ? 0 : time);
    reading.set(`${wavelength.toFixed(1)} nm · ${calculatePhotonEnergyEv(wavelength).toFixed(2)} eV`);
    reading.at(260, 108, 30);
    ladder(state.glow > 0 && state.last && state.last.result !== null ? state.last.result : party.start);
    tiles.forEach((tile, index) => tile.skin.color.set(index < state.done ? tile.colour : "#3a2a55"));
    ball.rotation.y = reducedMotion ? 0 : time;
    kit.place(dancer, 110, 262 - (reducedMotion || state.done === 0 ? 0 : Math.abs(Math.sin(time * 5)) * 20), 0);
    say(discoMessage(state, level));
    sparks(state.fx, 40);
  };
}

export const createDiscoView = (options: ViewOptions) => createPlaneView<DiscoState>(options, { plane: "wall", theme: "night", build: (kit, level) => buildScene(kit, level), events: (state) => state.events });
