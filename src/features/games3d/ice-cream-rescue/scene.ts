import { createPlaneView, type Kit } from "../../../game-engine/play3d/three/plane";
import type { ViewOptions } from "../../../game-engine/play3d/types";
import { mixDrink } from "./drinks";
import { BOX, GO, INSULATORS, JOURNEYS, SOFT_CELSIUS, STEPS, TILES, drinkOf, isDrink, temperatureNow, type IceCreamState } from "./rules";

const COLOURS = ["#8d99ae", "#a5d8ff", "#a0703c", "#fff3bf"] as const;
type Frame = { current: IceCreamState; time: number; reducedMotion: boolean };

function button(kit: Kit, text: string, x: number, y: number, colour = "#2bd98a") {
  const made = kit.group();
  kit.ball(colour, 38, made).scale.z = 0.3;
  kit.label(text, 19, "#1d2440", "rgb(255 255 255 / 92%)", made).sprite.position.z = kit.u(30);
  kit.place(made, x, y, 75);
  return made;
}

function buildJourney(kit: Kit, level: number) {
  const journey = JOURNEYS[level]!;
  kit.ground(450, level === 2 ? "#e8c15a" : "#6fae5a");
  kit.place(kit.box("#495057", 1100, 40, 60), 480, 480, 40);
  kit.ball(kit.flat("#ffd23f"), 18 + journey.outsideCelsius / 2).position.copy(kit.pos(90, 200, -60));
  kit.label(`outside ${journey.outsideCelsius} °C · ${journey.hours} h`, 19).at(150, 270, 20);
  // The freezer box cut open: ice cream in the middle, four walls of insulation round it.
  kit.place(kit.box("#ffc9de", BOX.inner * 2, 120, 60), BOX.x, BOX.y);
  for (const [dx, dy] of [[-30, -30], [30, -30], [0, 10]] as const) kit.place(kit.ball(dy < 0 ? "#ff8fb1" : "#fff3bf", 28), BOX.x + dx, BOX.y + dy, 30);
  const wallPaint = kit.own(COLOURS[0]);
  const walls = [0, 1, 2, 3].map(() => kit.box(wallPaint, 1, 1, 50));
  const handle = kit.ball("#e2463b", 15);
  const thickness = kit.label("", 19);
  const tiles = INSULATORS.map((material, index) => {
    const tile = TILES[index]!;
    kit.place(kit.box(COLOURS[index]!, 130, 52, 20), tile.x, tile.y);
    kit.label(`${index + 1} ${material.name.toLowerCase()}`, 18).at(tile.x, tile.y, 30);
    return tile;
  });
  const chosen = kit.box("#ffffff", 142, 8, 24);
  // The road ahead: how far the van has got.
  kit.rod("#ffffff", 6).span({ x: 100, y: 480 }, { x: 760, y: 480 }, 74);
  const van = kit.group();
  kit.box("#ff6b5a", 70, 36, 30, van).position.y = kit.u(18);
  kit.box("#74c0fc", 26, 26, 32, van).position.set(kit.u(46), kit.u(13), 0);
  for (const dx of [-22, 40]) kit.ball("#1d2440", 10, van).position.x = kit.u(dx);
  const temperature = kit.label("", 22);
  temperature.at(780, 200, 40);
  const go = button(kit, "Go! ▶", GO.x, GO.y);
  const drips = kit.dots("#ff8fb1", 7, 12);

  return ({ current: state, time }: Frame) => {
    const wide = state.setting * BOX.cm;
    wallPaint.color.set(COLOURS[state.material]!);
    const outer = BOX.inner + wide;
    const half = 60;
    const place = (index: number, x: number, y: number, w: number, h: number) => {
      walls[index]!.scale.set(w, h, 1);
      kit.place(walls[index]!, x, y, 10);
    };
    place(0, BOX.x - BOX.inner - wide / 2, BOX.y, wide, half * 2);
    place(1, BOX.x + BOX.inner + wide / 2, BOX.y, wide, half * 2);
    place(2, BOX.x, BOX.y - half - Math.min(wide, 60) / 2, outer * 2, Math.min(wide, 60));
    place(3, BOX.x, BOX.y + half + Math.min(wide, 60) / 2, outer * 2, Math.min(wide, 60));
    kit.place(handle, BOX.x + outer, BOX.y, 40);
    handle.visible = !state.running;
    thickness.set(`${state.setting} of ${journey.maxThicknessCm} cm`);
    thickness.at(BOX.x, BOX.y + 118, 60);
    kit.place(chosen, tiles[state.material]!.x, tiles[state.material]!.y + 34, 10);
    kit.place(van, 100 + 660 * state.progress, 462, 90);
    const now = temperatureNow(state);
    temperature.set(`${now.toFixed(1)} °C${now > SOFT_CELSIUS ? " melting!" : ""}`);
    go.visible = !state.running;
    drips.set(now > SOFT_CELSIUS ? Array.from({ length: 8 }, (_, i) => ({ x: BOX.x - 50 + i * 14, y: BOX.y + 60 + ((time * 60 + i * 23) % 60) })) : [], undefined, 70);
  };
}

function buildDrink(kit: Kit, level: number) {
  const drink = drinkOf(level);
  kit.ground(450, "#c98a3c");
  const glass = kit.own("#d6f3ff", 0.3);
  kit.place(kit.box(glass, 260, 260, 80), 400, 320);
  const water = kit.own("#4dabf7", 0.75);
  const body = kit.box(water, 240, 1, 60);
  const cubes = Array.from({ length: 50 }, (_, i) => {
    const cube = kit.box("#eefaff", 28, 28, 28);
    cube.rotation.z = (i % 5) * 0.2 - 0.4;
    return cube;
  });
  const kind = drink.control.kind;
  const unit = kind === "ice" ? "g" : "°C";
  for (const step of STEPS) button(kit, `${step.sign > 0 ? "+" : "−"}${step.coarse ? drink.control.coarse : drink.control.fine} ${unit}`, step.x, step.y, step.sign > 0 ? "#ffd23f" : "#a5d8ff");
  const go = button(kit, "Go! ▶", GO.x, GO.y);
  const setting = kit.label("", 22);
  setting.at(400, 140, 60);
  const result = kit.label("", 24);
  result.at(220, 500, 80);
  const target = drink.target.kind === "temperature" ? `target ${drink.target.targetCelsius} °C` : `target ${drink.target.targetGrams} g of ice left`;
  kit.label(target, 20).at(400, 80, 40);

  return ({ current: state, time, reducedMotion }: Frame) => {
    const grams = kind === "ice" ? state.setting : drink.iceGrams;
    const warmth = kind === "water" ? state.setting : drink.waterCelsius;
    const done = state.running ? state.progress : 0;
    const mixture = mixDrink(drink, state.setting);
    const showing = grams + (mixture.iceMassKilograms * 1000 - grams) * done;
    const height = Math.min(230, 90 + drink.waterKilograms * 200 + (grams - showing) * 0.2);
    body.scale.y = height;
    kit.place(body, 400, 448 - height / 2, 6);
    water.color.setRGB(0.1 + (kind === "water" && !state.running ? warmth / 160 : 0), 0.4, 0.85 - (kind === "water" && !state.running ? warmth / 160 : 0));
    const count = Math.min(cubes.length, Math.ceil(showing / 10));
    cubes.forEach((cube, i) => {
      cube.visible = i < count;
      const bob = reducedMotion ? 0 : 3 * Math.sin(time * 3 + i);
      kit.place(cube, 305 + (i % 7) * 32, 448 - height - 4 + Math.floor(i / 7) * 30 + bob, 40);
    });
    setting.set(kind === "ice" ? `${state.setting} g of ice at ${drink.iceCelsius} °C` : `water at ${state.setting} °C`);
    result.set(state.running && state.progress >= 1 ? `${mixture.finalTemperatureCelsius.toFixed(1)} °C, ${(mixture.iceMassKilograms * 1000).toFixed(0)} g ice` : `${drink.waterKilograms * 1000} g of water`);
    go.visible = !state.running;
  };
}

export const createRescueView = (options: ViewOptions) =>
  createPlaneView<IceCreamState>(options, { plane: "wall", theme: (level) => (isDrink(level) ? "evening" : level === 2 ? "desert" : "day"), build: (kit, level) => (isDrink(level) ? buildDrink(kit, level) : buildJourney(kit, level)), events: (state) => state.events });
