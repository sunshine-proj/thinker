import { createPlaneView, type Kit } from "../../../game-engine/play3d/three/plane";
import type { ViewOptions } from "../../../game-engine/play3d/types";
import { BEAKER, BUTTONS, MATERIALS, SHELF, WATER_CELSIUS, blockName, caseOf, massOf, type DetectiveState } from "./rules";

/** Known blocks wear their material's colour; the mystery block is painted grey. */
const COLOURS = ["#8a8f99", "#6b7280", "#e5e9f0", "#d9824a", "#7d8597", "#bfe9ff", "#cdd5df"] as const;
const heightOf = (celsius: number) => 470 - ((Math.min(70, Math.max(WATER_CELSIUS, celsius)) - WATER_CELSIUS) / 50) * 200;

function buildScene(kit: Kit, level: number) {
  const round = caseOf(level);
  kit.ground(480, "#8c97b8");
  kit.place(kit.box("#8b5a2b", 930, 14, 80), 480, 205);
  const blocks = SHELF.map((spot, index) => {
    const block = kit.box(COLOURS[index]!, 64, 48, 50);
    kit.place(block, spot.x, spot.y + 10, 10);
    kit.label(index === 0 ? "? mystery" : blockName(index), 17).at(spot.x, spot.y - 44, 40);
    kit.label(index === 0 ? `${round.mysteryKg} kg` : `c ${MATERIALS[index - 1]!.specificHeat}`, 15).at(spot.x, spot.y + 66, 60);
    return block;
  });
  const marker = kit.cone("#e2463b", 14, 24);
  marker.rotation.z = Math.PI;
  kit.place(kit.box(kit.own("#d6f3ff", 0.28), 150, 170, 90), BEAKER.x, BEAKER.y);
  const water = kit.own("#4dabf7", 0.7);
  const level2 = 60 + round.waterKg * 180;
  kit.place(kit.box(water, 136, level2, 76), BEAKER.x, 473 - level2 / 2, 4);
  if (round.cup) kit.place(kit.box("#adb5bd", 166, 18, 100), BEAKER.x, 478);
  const sample = kit.box("#8a8f99", 50, 38, 40);
  const sampleMass = kit.label("", 17);
  // The thermometer in the water.
  kit.rod("#ffffff", 20).span({ x: 150, y: 260 }, { x: 150, y: 478 }, 20);
  const mercury = kit.rod("#e2463b", 11);
  const reading = kit.label("", 22);
  reading.at(150, 262, 50);
  for (const button of BUTTONS) {
    kit.place(kit.box(button.action === "name" ? "#2bd98a" : "#ffd23f", 130, 48, 20), button.x, button.y, 65);
    kit.label(button.label, 20).at(button.x, button.y, 90);
  }
  // The detective's notebook.
  kit.place(kit.box("#fff9e6", 250, 220, 6), 730, 320, -10);
  const notes = Array.from({ length: round.dunks }, (_, i) => {
    const note = kit.label("", 17);
    note.at(730, 250 + i * 36, 30);
    return note;
  });
  const selected = kit.label("", 18);
  selected.at(520, 262, 40);

  return ({ current: state, reducedMotion }: { current: DetectiveState; reducedMotion: boolean }) => {
    blocks.forEach((block, index) => block.scale.setScalar(index === state.selected ? 1.2 : 1));
    kit.place(marker, SHELF[state.selected]!.x, SHELF[state.selected]!.y + 98, 40);
    const last = state.dunks.at(-1);
    const sinking = reducedMotion ? 1 : Math.min(1, state.sinceDunk / 0.8);
    sample.visible = last !== undefined;
    sampleMass.sprite.visible = last !== undefined;
    if (last) {
      const y = 230 + 210 * sinking;
      sample.material = kit.paint(COLOURS[last.block]!);
      kit.place(sample, BEAKER.x, y, 50);
      sampleMass.set(`${blockName(last.block)} ${last.massKg} kg`);
      sampleMass.at(BEAKER.x, y - 36, 70);
    }
    const shown = last ? WATER_CELSIUS + (last.celsius - WATER_CELSIUS) * sinking : WATER_CELSIUS;
    mercury.span({ x: 150, y: 478 }, { x: 150, y: heightOf(shown) }, 30);
    reading.set(`${shown.toFixed(1)} °C`);
    notes.forEach((note, i) => {
      const dunk = state.dunks[i];
      note.set(dunk ? `${blockName(dunk.block)} ${dunk.massKg} kg → ${dunk.celsius.toFixed(1)} °C` : `drop ${i + 1}: …`);
    });
    selected.set(`${blockName(state.selected)}: ${massOf(state)} kg`);
  };
}

export const createDetectiveView = (options: ViewOptions) => createPlaneView<DetectiveState>(options, { plane: "wall", theme: "lab", build: (kit, level) => buildScene(kit, level), events: (state) => state.events });
