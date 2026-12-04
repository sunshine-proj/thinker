import { createPlaneView, type Kit, type StagePoint } from "../../../game-engine/play3d/three/plane";
import type { FrameView, ViewOptions } from "../../../game-engine/play3d/types";
import { addPhasors, calculatePropagationPhase, travellingDisplacement, type Phasor } from "../../../physics/waves";
import {
  CRADLE_X,
  PANEL,
  PATH_X0,
  PATH_Y,
  PX_PER_M,
  QUIET,
  WAVELENGTH,
  crestPoint,
  hushLevelOf,
  loudnessAt,
  monsterX,
  roarAtCradle,
  soundAtCradle,
  toPathX,
  totalRoar,
  upcomingRoar,
  type HushState,
} from "./rules";

/** One cycle of a wave in the tuning panel. */
function curve(wave: Phasor): StagePoint[] {
  return Array.from({ length: 81 }, (_, i) => {
    const s = i / 80;
    return { x: PANEL.x0 + s * (PANEL.x1 - PANEL.x0), y: PANEL.mid - wave.amplitude * PANEL.scale * Math.cos(2 * Math.PI * s + wave.phase) };
  });
}

function buildScene(kit: Kit, level: number) {
  const entry = hushLevelOf(level);
  const cradle = toPathX(CRADLE_X) + 40;
  // Set back, so the tuning panel below the path stands in front of it.
  kit.ground(PATH_Y + 70, "#2e6b45", 200, -20);

  // The roar along the path to the cradle.
  const path = kit.dots("#ff6b5a", 3.4, 340);
  const monsters = entry.monsters.map((spec, index) => {
    const holder = kit.group();
    const body = kit.critter(spec.colour, 28, holder);
    for (const side of [-1, 1]) {
      const horn = kit.cone("#fff2b3", 7, 22, body);
      horn.position.set(kit.u(side * 16), kit.u(28), 0);
      horn.rotation.z = -side * 0.4;
    }
    const mouth = kit.ball(kit.flat("#3a0f24"), 10, body);
    mouth.position.set(0, kit.u(-13), kit.u(25));
    const name = kit.label(spec.name, 21, "#ffffff", "rgb(20 17 43 / 85%)", holder);
    // Stacked, because monsters can stand close together.
    name.sprite.position.set(0, kit.u(56 + index * 26), 0);
    return { spec, holder, mouth };
  });

  // The cradle with the baby dragon, and the hush horn beside it.
  kit.place(kit.box("#c98a3c", 108, 30, 60), cradle, PATH_Y + 30, 0);
  const baby = kit.group();
  kit.critter("#3ed6a5", 23, baby);
  kit.place(baby, cradle, PATH_Y + 2, 18);
  const lids = [-1, 1].map((side) => {
    const lid = kit.box("#2ba884", 14, 12, 4, baby);
    lid.position.set(kit.u(side * 9), kit.u(1), kit.u(28));
    return lid;
  });
  const dream = kit.label("Zzz", 28, "#ffffff", "rgb(0 0 0 / 0%)");
  const horn = kit.cone("#5ab4ff", 24, 46);
  kit.place(horn, cradle - 86, PATH_Y + 40, 10);
  horn.rotation.z = Math.PI / 2;
  const disturbed = kit.dots("#ffd23f", 3, 60);

  // The tuning panel: one cycle of each wave at the cradle.
  kit.place(kit.box(kit.flat("#0b1030", 0.85), PANEL.x1 - PANEL.x0 + 60, 176, 4), (PANEL.x0 + PANEL.x1) / 2, PANEL.mid - 2, -12);
  kit.rod(kit.flat("#6a72a8"), 3).span({ x: PANEL.x0, y: PANEL.mid }, { x: PANEL.x1, y: PANEL.mid }, -6);
  const apart = entry.monsters.length > 1 ? entry.monsters.map((spec) => kit.dots(spec.colour, 2.4, 81)) : [];
  const roarLine = kit.dots("#ff6b5a", 3, 81);
  const heard = kit.dots("#ffffff", 2.6, 81);
  const hush = kit.dots("#5ab4ff", 3.8, 81);
  const handle = kit.group();
  kit.ball(kit.flat("#ffffff"), 16, handle);
  kit.ball(kit.flat("#2f8fe8"), 13, handle).position.z = kit.u(8);
  const key = [
    ["Red: roar", "#ff9a8c"],
    ["Blue: hush", "#8fd0ff"],
    ["White: heard", "#ffffff"],
  ] as const;
  key.forEach(([text, colour], i) => kit.label(text, 23, colour, "rgb(11 16 48 / 92%)").at(PANEL.x1 + 118, PANEL.mid - 36 + i * 36, 30));
  const sparks = kit.bits();

  return ({ current: state, time, reducedMotion }: FrameView<HushState>) => {
    const waveTime = reducedMotion ? 0 : state.time;
    const wave: StagePoint[] = [];
    for (let px = PATH_X0; px <= toPathX(CRADLE_X) - 60; px += 2.2) {
      const x = (px - PATH_X0) / PX_PER_M;
      let y = 0;
      for (const spec of entry.monsters) {
        const from = monsterX(spec, state.time);
        if (x < from) continue;
        const retarded = state.time - (x - from) / WAVELENGTH;
        y += travellingDisplacement({ amplitude: loudnessAt(spec, retarded), phase: 0 }, 1, WAVELENGTH, from, Number.NEGATIVE_INFINITY, x, waveTime);
      }
      wave.push({ x: px, y: PATH_Y + 20 - y * 30 });
    }
    path.set(wave, undefined, -10);
    for (const { spec, holder, mouth } of monsters) {
      kit.place(holder, toPathX(monsterX(spec, state.time)), PATH_Y - 62, 6);
      const roaring = loudnessAt(spec, state.time) > 0;
      const open = roaring ? 0.8 + (reducedMotion ? 0 : 0.35 * Math.abs(Math.sin(time * 6))) : 0.15;
      mouth.scale.set(1.2, open, 0.6);
    }
    const sound = soundAtCradle(state, level, state.time);
    const awake = state.sleep <= 0.4;
    for (const lid of lids) lid.visible = !awake;
    dream.set(awake ? (state.sleep <= 0 ? "WAAAH!" : "!") : "Zzz");
    dream.at(cradle + 46, PATH_Y - 38 - (reducedMotion ? 0 : (time * 12) % 14), 40);
    const rings: StagePoint[] = [];
    if (sound > QUIET) {
      for (let ring = 0; ring < 3; ring += 1) {
        const r = 36 + ring * 12 + (reducedMotion ? 0 : (time * 30) % 12);
        for (let i = 0; i <= 12; i += 1) {
          const angle = (i / 12 - 0.5) * 1.2;
          rings.push({ x: cradle + r * Math.cos(angle), y: PATH_Y + 2 + r * Math.sin(angle) });
        }
      }
    }
    disturbed.set(rings, undefined, 20);

    const roaring = entry.monsters.some((spec) => roarAtCradle(spec, state.time).amplitude > 0);
    const coming = roaring ? totalRoar(level, state.time) : upcomingRoar(level, state.time);
    // Before the show each monster is drawn on its own: adding them up is part of the guess.
    const separate = state.time === 0 && apart.length > 0;
    apart.forEach((dots, i) => {
      const spec = entry.monsters[i]!;
      dots.set(separate ? curve({ amplitude: loudnessAt(spec, 0), phase: calculatePropagationPhase(CRADLE_X - monsterX(spec, 0), WAVELENGTH) }) : [], undefined, 2);
    });
    roarLine.set(separate ? [] : curve(coming), undefined, 2);
    heard.set(separate ? [] : curve(addPhasors([coming, state.horn])), undefined, 6);
    hush.set(curve(state.horn), undefined, 10);
    const crest = crestPoint(state.horn);
    kit.place(handle, crest.x, crest.y, 16);
    sparks(state.fx, 40);
  };
}

export const createHushView = (options: ViewOptions) => createPlaneView<HushState>(options, { plane: "wall", theme: "night", build: (kit, level) => buildScene(kit, level), events: (state) => state.events });
