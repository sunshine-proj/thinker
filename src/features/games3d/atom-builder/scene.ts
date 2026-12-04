import { buildLadder, buildLightWave } from "../../../game-engine/play3d/three/hydrogen";
import { createPlaneView, type Kit } from "../../../game-engine/play3d/three/plane";
import type { FrameView, ViewOptions } from "../../../game-engine/play3d/types";
import { calculatePhotonEnergyEv, electronShells } from "../../../physics/quantum";
import { MOST, PARTS, atomName, minusSpot, pileSpot, plusSpot, verdictOnNucleus, type Part } from "./build";
import { atomMessage, buildOf, type AtomState } from "./rules";

const COLOURS: Readonly<Record<Part, string>> = { protons: "#ff6b5a", neutrons: "#c7cfe0", electrons: "#74c0fc" };

function buildLaser(kit: Kit, level: number) {
  const centre = { x: 230, y: 245 };
  const orbit = (n: number) => 26 * n;
  for (let n = 1; n <= 7; n += 1) kit.place(kit.ring(kit.flat("#4a5793"), orbit(n), 1), centre.x, centre.y, 0);
  kit.place(kit.ball(COLOURS.protons, 12), centre.x, centre.y, 0);
  const electron = kit.ball(kit.flat(COLOURS.electrons), 9);
  const ladder = buildLadder(kit, 680, 130, 400);
  const wave = buildLightWave(kit, { x: 450, y: 150 }, { x: 590, y: 150 });
  const reading = kit.label("", 19);
  const energy = kit.label("", 17);
  const photon = kit.ball(kit.flat("#fff3a3"), 7);
  const glow = kit.label("", 17);
  const say = kit.caption(485, 420, 30, 16);
  const sparks = kit.bits();

  return ({ current: state, time, reducedMotion }: FrameView<AtomState>) => {
    const laser = state.laser;
    const wavelength = laser.tune.values.wavelength;
    wave(wavelength, reducedMotion ? 0 : time);
    reading.set(`${wavelength.toFixed(1)} nm`);
    reading.at(520, 112, 30);
    energy.set(`${calculatePhotonEnergyEv(wavelength).toFixed(2)} eV`);
    energy.at(520, 192, 30);
    ladder(laser.level);
    const angle = reducedMotion ? -0.6 : time * 1.6;
    const radius = laser.level === "ionised" ? 240 : orbit(laser.level);
    kit.place(electron, centre.x + radius * Math.cos(angle), centre.y + radius * Math.sin(angle), 10);
    electron.visible = laser.level !== "ionised";
    const since = laser.lastPhoton ? state.time - laser.lastPhoton.at : 9;
    // A swallowed photon stops at the atom; any other flies straight past.
    const far = laser.lastPhoton?.absorbed ? centre.x : 20;
    photon.visible = since < 0.5;
    if (photon.visible) kit.place(photon, 450 + (far - 450) * (since / 0.5), 150 + (centre.y - 150) * Math.min(1, since / 0.5), 20);
    const last = laser.emitted[laser.emitted.length - 1];
    glow.set(last === undefined ? "" : `Gave out ${last.toFixed(0)} nm light`);
    glow.at(230, 90, 30);
    say(atomMessage(state, level));
    sparks(state.fx, 40);
  };
}

function buildAtom(kit: Kit, level: number) {
  const centre = { x: 250, y: 225 };
  const shellRadius = [74, 108, 142, 170];
  const shells = shellRadius.map((r) => {
    const ring = kit.ring(kit.flat("#4a5793"), r, 1);
    kit.place(ring, centre.x, centre.y, 0);
    return ring;
  });
  const protons = Array.from({ length: MOST.protons }, () => kit.ball(COLOURS.protons, 11));
  const neutrons = Array.from({ length: MOST.neutrons }, () => kit.ball(COLOURS.neutrons, 11));
  const electrons = Array.from({ length: MOST.electrons }, () => kit.ball(kit.flat(COLOURS.electrons), 7));
  const counts = PARTS.map((part, index) => {
    kit.place(kit.ball(COLOURS[part], part === "electrons" ? 16 : 24), pileSpot(index).x, pileSpot(index).y, 0);
    kit.label(part, 16).at(pileSpot(index).x, 252, 30);
    for (const spot of [plusSpot(index), minusSpot(index)]) kit.place(kit.box("#2f3a70", 64, 46, 12), spot.x, spot.y, -10);
    kit.label("+", 30).at(plusSpot(index).x, plusSpot(index).y, 30);
    kit.label("−", 30).at(minusSpot(index).x, minusSpot(index).y, 30);
    return kit.label("", 22);
  });
  const chosen = kit.ring(kit.flat("#ffd23f"), 34, 3);
  const name = kit.label("", 21);
  const holds = kit.label("", 17);
  const say = kit.caption(245, 418, 46, 15);
  const sparks = kit.bits();

  return ({ current: state, time, reducedMotion }: FrameView<AtomState>) => {
    const build = state.build!;
    const { atom } = build;
    // Protons and neutrons share the middle, packed outwards in a spiral, mixed together.
    const total = atom.protons + atom.neutrons;
    let p = 0;
    let n = 0;
    for (let i = 0; i < total; i += 1) {
      const isProton = n >= atom.neutrons || (p < atom.protons && p * total <= i * atom.protons);
      const ball = isProton ? protons[p++]! : neutrons[n++]!;
      const r = 9 * Math.sqrt(i);
      kit.place(ball, centre.x + r * Math.cos(i * 2.4), centre.y + r * Math.sin(i * 2.4), 14 - i * 0.4);
    }
    protons.forEach((ball, i) => (ball.visible = i < p));
    neutrons.forEach((ball, i) => (ball.visible = i < n));
    const filled = electronShells(atom.electrons);
    let used = 0;
    shells.forEach((ring, shell) => {
      ring.visible = shell < Math.max(2, filled.length);
      for (let i = 0; i < (filled[shell] ?? 0); i += 1) {
        const angle = (i / filled[shell]!) * 2 * Math.PI + (reducedMotion ? 0 : time * (0.8 - shell * 0.15));
        kit.place(electrons[used++]!, centre.x + shellRadius[shell]! * Math.cos(angle), centre.y + shellRadius[shell]! * Math.sin(angle), 16);
      }
    });
    electrons.forEach((ball, i) => (ball.visible = i < used));
    counts.forEach((label, index) => {
      label.set(`${atom[PARTS[index]!]}`);
      label.at(pileSpot(index).x, pileSpot(index).y, 50);
    });
    kit.place(chosen, pileSpot(build.chosen).x, pileSpot(build.chosen).y, 10);
    name.set(atomName(atom));
    name.at(750, 150, 30);
    holds.set(atom.protons ? `Nucleus ${verdictOnNucleus(atom)}` : "Add protons to name it");
    holds.at(750, 190, 30);
    say(atomMessage(state, level));
    sparks(state.fx, 60);
  };
}

export const createAtomView = (options: ViewOptions) => createPlaneView<AtomState>(options, { plane: "wall", theme: "space", build: (kit, level) => (buildOf(level) ? buildAtom(kit, level) : buildLaser(kit, level)), events: (state) => state.events });
