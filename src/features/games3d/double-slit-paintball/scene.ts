import { createPlaneView, type Kit } from "../../../game-engine/play3d/three/plane";
import type { FrameView, ViewOptions } from "../../../game-engine/play3d/types";
import { calculateElectronWavelengthFromVoltage, calculateTwoSlitIntensity } from "../../../physics/quantum";
import { beamText, beamWavelength, targetWavelength, type BeamCase } from "./beam";
import { BARRIER, EYE, GUN, HALF_WALL, WALL, beamOf, paintLevelOf, setupFor, slitY, wallY, type PaintState } from "./rules";

const SLIT_PX = 60;
const TOP = 50;
const BOTTOM = 490;

function buildPaint(kit: Kit, level: number) {
  const entry = paintLevelOf(level);
  const can = (knob: "d" | "a" | "v" | "detector") => entry.knobs.includes(knob);
  kit.place(kit.box("#8fa3c8", 90, 54, 44), GUN.x, GUN.y, 0);
  kit.place(kit.box("#3f7fd1", 30, 18, 18), GUN.x + 56, GUN.y, 0);
  if (can("v")) kit.label("← drag: speed →", 14).at(GUN.x + 10, GUN.y - 50, 30);
  const volts = kit.label("", 17);
  const wave = kit.label("", 15);
  const walls = [0, 1, 2].map(() => kit.box("#c9d1e0", 16, 100, 40));
  const marks = [0, 1].map(() => kit.ring(kit.flat("#ffd23f"), 17, 2.5));
  const slitsText = kit.label("", 15);
  if (can("d") || can("a")) kit.label(can("a") ? (can("d") ? "drag slits: up apart · across width" : "drag slits across: width") : "drag slits up or down", 16).at(BARRIER.x - 20, 108, 40);
  const showEye = () => can("detector") || entry.start.detector;
  const eye = kit.flat("#ffffff");
  const pupil = kit.flat("#3f7fd1");
  const watching = kit.label("", 14);
  if (showEye()) {
    kit.place(kit.ball(eye, 17), EYE.x, EYE.y, 0).scale.set(1.4, 0.8, 0.6);
    kit.place(kit.ball(pupil, 8), EYE.x, EYE.y, 14);
  }
  kit.place(kit.box("#151638", 44, 2 * WALL.half, 10), WALL.x, WALL.mid, -14);
  const dots = kit.dots("#ffd23f", 1.7, 2000);
  const target = setupFor(entry.target);
  kit.dots("#3ed6a5", 2, 221).set(Array.from({ length: 221 }, (_, i) => {
    const y = -HALF_WALL + (2 * HALF_WALL * i) / 220;
    return { x: WALL.x + 34 + 90 * calculateTwoSlitIntensity(target, y), y: wallY(y) };
  }), undefined, 0);
  kit.label("Target", 17).at(WALL.x + 90, 505, 20);
  const newest = kit.dots("#ffd23f", 2.4, 24);
  const say = kit.caption(836, 160, 27, 15);
  const sparks = kit.bits();

  return ({ current: state }: FrameView<PaintState>) => {
    const s = state.settings;
    volts.set(`${s.v} V`);
    volts.at(GUN.x, GUN.y + 48, 40);
    wave.set(`λ = ${(calculateElectronWavelengthFromVoltage(s.v) * 1e12).toFixed(0)} pm`);
    wave.at(GUN.x, GUN.y + 76, 40);
    const slits = slitY(s.d);
    const half = (s.a * SLIT_PX) / 2;
    const parts = [[TOP, slits.upper - half], [slits.upper + half, slits.lower - half], [slits.lower + half, BOTTOM - 40]] as const;
    walls.forEach((wall, i) => {
      const [from, to] = parts[i]!;
      wall.visible = to - from > 1;
      wall.scale.y = Math.max(0.01, (to - from) / 100);
      kit.place(wall, BARRIER.x, (from + to) / 2, 0);
    });
    marks.forEach((mark, i) => {
      mark.visible = can("d") || can("a");
      kit.place(mark, BARRIER.x, i ? slits.lower : slits.upper, 24);
    });
    slitsText.set(`${s.d.toFixed(2)} µm apart, ${s.a.toFixed(2)} µm wide`);
    slitsText.at(BARRIER.x - 30, 82, 40);
    if (showEye()) {
      eye.color.set(s.detector ? "#ffffff" : "#6b7196");
      watching.set(s.detector ? "watching: ON" : "watching: off");
      watching.at(EYE.x - 82, EYE.y, 30);
    }
    dots.set(state.dots.map((dot) => ({ x: WALL.x - 20 + dot.jitter * 38, y: wallY(dot.y) })), undefined, 0);
    // The path of the newest electron, drawn through the middle of the barrier.
    const last = state.dots[state.dots.length - 1];
    newest.set(last && state.fx.length ? Array.from({ length: 24 }, (_, i) => (i < 12 ? { x: GUN.x + 70 + ((BARRIER.x - GUN.x - 70) * i) / 12, y: WALL.mid } : { x: BARRIER.x + ((WALL.x - BARRIER.x) * (i - 12)) / 12, y: WALL.mid + ((wallY(last.y) - WALL.mid) * (i - 12)) / 12 })) : [], () => 0.6, 6);
    say(state.message);
    sparks(state.fx, 30);
  };
}

/** The wanted wavelength is drawn this long (stage px), whatever it is. */
const WANTED = 90;

function buildBeam(kit: Kit, entry: BeamCase) {
  const neutron = entry.id === "match-the-neutron";
  const wanted = entry.id === "tune-the-electron" ? "atoms 0.1 nm apart" : entry.id === "space-the-fringes" ? "stripes wanted 0.2 mm apart" : "electron wave at 100 V";
  kit.label(wanted, 18).at(480, 105, 30);
  const sine = (y: number, length: number, phase: number) => Array.from({ length: 150 }, (_, i) => ({ x: 190 + i * 4, y: y + 22 * Math.sin(((i * 4) / length - phase) * 2 * Math.PI) }));
  const reference = kit.dots("#3ed6a5", 3, 150);
  if (entry.id === "tune-the-electron") for (let i = 0; i <= 6; i += 1) kit.place(kit.ball("#8fa3c8", 18), 190 + i * WANTED, 160, 0);
  else if (entry.id === "space-the-fringes") for (let i = 0; i <= 6; i += 1) kit.place(kit.box("#3ed6a5", 22, 60, 12), 190 + i * WANTED, 160, 0);
  kit.place(kit.box("#8fa3c8", 90, 54, 44), 90, 285, 0);
  const setting = kit.label("", 21);
  const mine = kit.label("", 17);
  const wave = kit.dots(neutron ? "#ff8fb1" : "#ffd23f", 3.4, 150);
  const stripes = entry.id === "space-the-fringes" ? kit.dots("#ffd23f", 6, 40) : null;
  const say = kit.caption(480, 398, 66, 17);
  const sparks = kit.bits();

  return ({ current: state, time, reducedMotion }: FrameView<PaintState>) => {
    const value = state.beam!.tune.values.beam;
    const wavelength = beamWavelength(entry, value);
    const length = (wavelength / targetWavelength(entry)) * WANTED;
    const phase = reducedMotion ? 0 : time;
    reference.set(neutron ? sine(165, WANTED, phase) : [], undefined, 20);
    wave.set(sine(285, length, phase), undefined, 20);
    stripes?.set(Array.from({ length: Math.min(40, Math.floor(540 / Math.max(14, length)) + 1) }, (_, i) => ({ x: 190 + i * length, y: 220 })), undefined, 10);
    setting.set(beamText(entry, value));
    setting.at(90, 232, 40);
    mine.set(`${neutron ? "neutron" : "electron"} wavelength ${(wavelength * 1e9).toFixed(4)} nm${stripes ? " · its stripes ↑" : ""}`);
    mine.at(480, 340, 30);
    say(state.message);
    sparks(state.fx, 30);
  };
}

export const createPaintView = (options: ViewOptions) => createPlaneView<PaintState>(options, { plane: "wall", theme: "night", build: (kit, level) => { const found = beamOf(level); return found ? buildBeam(kit, found) : buildPaint(kit, level); }, events: (state) => state.events });
