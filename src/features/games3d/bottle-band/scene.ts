import { createPlaneView, type Kit, type StagePoint } from "../../../game-engine/play3d/three/plane";
import type { FrameView, ViewOptions } from "../../../game-engine/play3d/types";
import { calculateTouchedHarmonic } from "../../../physics/waves";
import { JAR, JAR_HEIGHT, SONGS, isString, jarX, songOf, waterY, type BandState } from "./rules";
import { NECK, OPEN_HARMONIC_HZ, STRING_LENGTH, STRING_ROUNDS, pegY, stringHz, touchX, type StringSetting } from "./strings";

const WATERS = ["#2f8fe8", "#2bc48a", "#ff8f3c", "#b45cf0"] as const;
const PX_PER_CM = JAR.perCm;
const RING_SECONDS = 1.6;

function buildJars(kit: Kit, level: number) {
  const song = songOf(level);
  const tall = JAR_HEIGHT * 100 * PX_PER_CM;
  kit.ground(JAR.bottom + 70, "#4f9d57");
  kit.place(kit.box("#8a5a2b", 800, 22, 150), 480, JAR.bottom + 14, -10);
  for (const x of [120, 840]) kit.place(kit.box("#6b4220", 24, 70, 90), x, JAR.bottom + 56, -10);
  const jars = song.notes.map((wanted, index) => {
    const x = jarX(level, index);
    const glass = kit.place(kit.can(kit.own("#e9f8ff", 0.28), JAR.width / 2, tall), x, JAR.bottom - tall / 2, 0);
    glass.castShadow = false;
    const rim = kit.ring(kit.flat("#ffffff"), JAR.width / 2, 3);
    rim.rotation.x = -Math.PI / 2 + 0.2;
    kit.place(rim, x, JAR.bottom - tall, 0);
    const water = kit.can(kit.own(WATERS[index]!, 0.85), JAR.width / 2 - 5, PX_PER_CM);
    const top = kit.place(kit.box(kit.flat("#ffffff"), JAR.width - 14, 4, 4), x, JAR.bottom, 48);
    const chosen = kit.place(kit.box(kit.flat("#ffd23f"), JAR.width + 18, 8, 120), x, JAR.bottom + 2, 0);
    const mark = kit.label("", 30);
    kit.label(`${wanted.name} · ${wanted.hz.toFixed(0)} Hz`, 25).at(x, JAR.bottom - tall - 30, 50);
    const depth = kit.label("", 23);
    return { x, water, top, chosen, mark, depth };
  });
  const sparks = kit.bits();

  return ({ current: state, time, reducedMotion }: FrameView<BandState>) => {
    jars.forEach((jar, index) => {
      const cm = state.water[index]!;
      const height = Math.max(0.5, cm * PX_PER_CM);
      jar.water.scale.y = height / PX_PER_CM;
      kit.place(jar.water, jar.x, JAR.bottom - height / 2, 0);
      const bob = reducedMotion || !state.dragging || state.selected !== index ? 0 : Math.sin(time * 18) * 1.5;
      kit.place(jar.top, jar.x, waterY(cm) + bob, 46);
      jar.chosen.visible = state.selected === index;
      jar.depth.set(`${cm.toFixed(1)} cm`);
      jar.depth.at(jar.x, Math.min(JAR.bottom - 24, waterY(cm) - 20), 70);
      const ok = state.tuned?.[index];
      jar.mark.set(ok === undefined ? "" : ok ? "✓ in tune" : "✗ off");
      jar.mark.at(jar.x, JAR.bottom - tall + 24, 70);
    });
    sparks(state.fx, 60);
  };
}

function buildString(kit: Kit, level: number) {
  const round = level - SONGS.length;
  const spec = STRING_ROUNDS[round]!;
  const length = NECK.x1 - NECK.x0;
  kit.ground(470, "#4f9d57");
  // The guitar: a body at one end and a long neck.
  for (const [x, r] of [[NECK.x1 - 30, 108], [NECK.x1 - 165, 78]] as const) {
    const body = kit.place(kit.disc("#c9782f", r), x, NECK.y, -50);
    body.castShadow = false;
  }
  kit.place(kit.disc("#3a2312", 38), NECK.x1 - 100, NECK.y, -46);
  kit.place(kit.box("#7a4a24", length + 80, 62, 24), (NECK.x0 + NECK.x1) / 2 - 40, NECK.y, -30);
  for (const x of [NECK.x0, NECK.x1]) kit.place(kit.box("#f5efe0", 10, 66, 34), x, NECK.y, -18);
  if (spec.kind === "fret") {
    // A metre scale along the string, every 5 cm.
    for (let cm = 0; cm <= STRING_LENGTH * 100; cm += 5) {
      const x = NECK.x0 + (cm / (STRING_LENGTH * 100)) * length;
      kit.place(kit.box(kit.flat("#e9e2d0"), 3, cm % 10 === 0 ? 62 : 40, 4), x, NECK.y, -16);
      if (cm % 10 === 0) kit.label(`${cm}`, 21).at(x, NECK.y + 54, 20);
    }
    kit.label("cm from the nut", 22).at((NECK.x0 + NECK.x1) / 2, NECK.y + 86, 20);
  }
  if (spec.kind === "harmonic") {
    for (let tenth = 0; tenth <= 10; tenth += 1) {
      const x = NECK.x0 + (tenth / 10) * length;
      kit.place(kit.box(kit.flat("#e9e2d0"), 3, 36, 4), x, NECK.y, -16);
      if (tenth % 2 === 0) kit.label(`${tenth * 10} %`, 21).at(x, NECK.y + 54, 20);
    }
  }
  const string = kit.dots("#fff2b3", 3.4, 240);
  const peg = kit.group();
  kit.can("#d7dbe8", 11, 58, peg);
  const grip = kit.box("#ffd23f", 56, 22, 18, peg);
  grip.position.y = kit.u(34);
  kit.place(peg, NECK.x0 - 44, pegY + 40, 0);
  peg.visible = spec.kind === "tune";
  const finger = kit.group();
  kit.ball("#e8b48a", 20, finger);
  kit.can("#e8b48a", 15, 62, finger).position.y = kit.u(36);
  finger.visible = spec.kind !== "tune";
  const value = kit.label("", 28);
  kit.label(`Wanted: ${spec.targetHz.toFixed(1)} Hz`, 28).at(480, 150, 40);
  const mark = kit.label("", 32);
  const sparks = kit.bits();
  let heard = 0;
  let rangAt = -10;
  let sounding: { mode: number; from: number; size: number } = { mode: 1, from: 0, size: 26 };

  const shapeOf = (setting: StringSetting, wanted: boolean) => {
    if (setting.kind !== "harmonic") return { mode: 1, from: setting.kind === "fret" ? setting.value / STRING_LENGTH : 0, size: 26 };
    const mode = wanted ? Math.round(spec.targetHz / OPEN_HARMONIC_HZ) : calculateTouchedHarmonic(setting.value);
    return { mode: mode ?? 1, from: 0, size: mode === null ? 5 : 26 };
  };

  return ({ current: state, time, reducedMotion }: FrameView<BandState>) => {
    const setting = state.string!;
    if (state.listens !== heard) {
      heard = state.listens;
      if (heard > 0) {
        rangAt = time;
        // Every second listen plays the wanted note; the string is drawn as your own setting rings it.
        sounding = shapeOf(setting, false);
      }
    }
    const age = time - rangAt;
    const ringing = age >= 0 && age < RING_SECONDS ? 1 - age / RING_SECONDS : 0;
    const points: StagePoint[] = [];
    for (let i = 0; i <= 220; i += 1) {
      const s = i / 220;
      let y = 0;
      if (ringing > 0 && s >= sounding.from) {
        const along = (s - sounding.from) / (1 - sounding.from);
        y = sounding.size * ringing * Math.sin(Math.PI * sounding.mode * along) * (reducedMotion ? 1 : Math.cos(time * 38));
      }
      points.push({ x: NECK.x0 + s * length, y: NECK.y + y });
    }
    string.set(points, undefined, 0);
    if (spec.kind === "tune") {
      peg.rotation.y = setting.value * 0.12;
      value.set(`Tension ${setting.value.toFixed(1)} N`);
      value.at(NECK.x0 + 40, pegY, 60);
    } else {
      const x = touchX(setting);
      kit.place(finger, x, NECK.y - (spec.kind === "fret" ? 16 : 22), 18);
      value.set(spec.kind === "fret" ? `${(setting.value * 100).toFixed(1)} cm` : `${(setting.value * 100).toFixed(1)} %`);
      value.at(x, NECK.y - 96, 60);
    }
    const ok = state.tuned?.[0];
    mark.set(ok === undefined ? "" : ok ? `✓ ${stringHz(round, setting).toFixed(1)} Hz` : "✗ not yet");
    mark.at(480, 420, 60);
    sparks(state.fx, 60);
  };
}

export const createBandView = (options: ViewOptions) =>
  createPlaneView<BandState>(options, { plane: "wall", theme: (level) => (isString(level) ? "evening" : "day"), build: (kit, level) => (isString(level) ? buildString(kit, level) : buildJars(kit, level)), events: (state) => state.events });
