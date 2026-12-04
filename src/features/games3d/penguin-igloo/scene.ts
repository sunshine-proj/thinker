import { createPlaneView, type Kit } from "../../../game-engine/play3d/three/plane";
import type { ViewOptions } from "../../../game-engine/play3d/types";
import { SUN_ELEVATION, WRAPS } from "./cooker";
import { DISH, DOME, GO, NIGHTS, NIGHT_HOURS, WRAP_SPOT, handles, iglooTemperature, isMeal, mealOf, type IglooState } from "./rules";

type Frame = { current: IglooState };

function controls(kit: Kit, state: IglooState) {
  const grips = handles(state).map((handle) => {
    const made = kit.group();
    kit.ball("#e2463b", 15, made);
    kit.label(handle.label, 17, "#1d2440", "rgb(255 255 255 / 92%)", made).sprite.position.set(0, kit.u(30), kit.u(20));
    return made;
  });
  const go = kit.group();
  kit.ball("#2bd98a", 38, go).scale.z = 0.3;
  kit.label("Start ▶", 19, "#1d2440", "rgb(255 255 255 / 92%)", go).sprite.position.z = kit.u(30);
  kit.place(go, GO.x, GO.y, 70);
  return (current: IglooState) => {
    handles(current).forEach((handle, i) => {
      kit.place(grips[i]!, handle.x, handle.y, 80);
      grips[i]!.visible = !current.running;
    });
    go.visible = !current.running;
  };
}

function buildNight(kit: Kit, level: number, state: IglooState) {
  const night = NIGHTS[level]!;
  kit.ground(DOME.ground, "#dbe9fb");
  const outer = kit.disc("#f8fbff", 100);
  const warmth = kit.flat("#5a78d8");
  const inner = kit.disc(warmth, 100);
  const penguins = Array.from({ length: night.penguins }, () => {
    const made = kit.group();
    kit.ball("#1d2440", 12, made).scale.y = 1.6;
    kit.ball("#ffffff", 8, made).position.set(0, kit.u(-3), kit.u(8));
    kit.cone("#fab005", 3, 7, made).position.set(0, kit.u(9), kit.u(13));
    return made;
  });
  const inside = kit.label("", 22);
  const outside = kit.label(`outside ${night.outsideCelsius} °C · ${night.penguins} penguins`, 19);
  outside.at(200, 140, 40);
  const clock = kit.label("", 19);
  clock.at(800, 140, 40);
  const update = controls(kit, state);

  return ({ current }: Frame) => {
    const { radius, wallCm } = current.design;
    const big = (radius + wallCm / 100) * DOME.perMetre;
    const small = radius * DOME.perMetre;
    // Behind the front of the ground, which hides the lower half of each disc and leaves a dome.
    kit.place(outer, DOME.x, DOME.ground, 42);
    outer.scale.setScalar(big / 100);
    kit.place(inner, DOME.x, DOME.ground, 44);
    inner.scale.setScalar(small / 100);
    const temperature = current.running ? iglooTemperature(level, current.design, current.progress * NIGHT_HOURS) : night.outsideCelsius;
    const share = Math.min(1, Math.max(0, (temperature - night.outsideCelsius) / -night.outsideCelsius));
    warmth.color.setRGB(0.1 + 0.85 * share, 0.2 + 0.25 * share, 0.7 - 0.6 * share);
    const gap = Math.min(30, (small * 1.7) / night.penguins);
    penguins.forEach((penguin, i) => {
      kit.place(penguin, DOME.x + (i - (night.penguins - 1) / 2) * gap, DOME.ground - 20, 80 + (i % 2) * 6);
      penguin.scale.setScalar(Math.min(1, Math.max(0.55, gap / 24)));
    });
    inside.set(`inside ${temperature.toFixed(1)} °C`);
    inside.at(200, DOME.ground + 40, 100);
    clock.set(`${(current.progress * NIGHT_HOURS).toFixed(0)} h of ${NIGHT_HOURS}`);
    update(current);
  };
}

function buildMeal(kit: Kit, level: number, state: IglooState) {
  const meal = mealOf(level);
  kit.ground(470, "#dbe9fb");
  const sunAngle = (SUN_ELEVATION * Math.PI) / 180;
  const sun = { x: DISH.x + Math.cos(sunAngle) * 380, y: DISH.y - Math.sin(sunAngle) * 380 };
  kit.place(kit.ball(kit.flat("#ffd23f"), 34), sun.x, sun.y, -20);
  for (const shift of [-50, 0, 50]) {
    kit.arrow("#ffb000", 5).span({ x: sun.x - 60 + shift * 0.5, y: sun.y + 40 + shift * 0.8 }, { x: DISH.x + 60 + shift * 0.5, y: DISH.y - 42 + shift * 0.8 }, 20);
  }
  const segments = Array.from({ length: 8 }, () => kit.rod("#c9d4e8", 12));
  const stem = kit.rod("#495057", 8);
  const pot = kit.group();
  const potPaint = kit.own("#495057");
  kit.can(potPaint, 24, 34, pot);
  kit.box("#1d2440", 56, 6, 50, pot).position.y = kit.u(20);
  const wrap = kit.group();
  const wool = kit.can("#d9a066", 30, 28, wrap);
  const wrapLabel = kit.label("", 19);
  if (meal.lagging) {
    kit.place(kit.box("#fff3bf", 120, 70, 30), WRAP_SPOT.x, WRAP_SPOT.y);
    wrapLabel.at(WRAP_SPOT.x, WRAP_SPOT.y, 40);
    pot.add(wrap);
  } else wrap.visible = false;
  const result = kit.label("", 24);
  result.at(200, 505, 90);
  kit.label(meal.kind === "bake" ? "oven target 110–130 °C" : meal.kind === "time" ? "boil in 20–40 min" : "boil within 17.2 min", 20).at(190, 140, 40);
  const update = controls(kit, state);

  return ({ current }: Frame) => {
    const { diameter, tilt, loss } = current.cooker;
    const angle = (tilt * Math.PI) / 180;
    const axis = { x: Math.cos(angle), y: -Math.sin(angle) };
    const across = { x: Math.sin(angle), y: Math.cos(angle) };
    const half = (diameter * DISH.perMetre) / 2;
    // A shallow bowl whose open side faces along the aim.
    const rim = (t: number) => ({ x: DISH.x + across.x * half * t + axis.x * (t * t - 0.5) * half * 0.5, y: DISH.y + across.y * half * t + axis.y * (t * t - 0.5) * half * 0.5 });
    segments.forEach((segment, i) => segment.span(rim(-1 + i / 4), rim(-1 + (i + 1) / 4), 20));
    const focus = { x: DISH.x + axis.x * 60, y: DISH.y + axis.y * 60 };
    stem.span({ x: DISH.x, y: 470 }, rim(0), 10);
    kit.place(pot, focus.x, focus.y, 40);
    potPaint.color.setRGB(0.07 + 0.5 * current.progress, 0.08, 0.1);
    if (meal.lagging) {
      const thick = WRAPS.indexOf(loss);
      wool.scale.set(0.8 + thick * 0.09, 0.9, 0.8 + thick * 0.09);
      wrap.visible = thick > 0;
      wrapLabel.set(`wrap ${thick + 1} ▸`);
    }
    result.set(current.running ? (current.progress < 1 ? "cooking…" : "done") : `dish ${diameter.toFixed(2)} m · aim ${tilt}° (sun ${SUN_ELEVATION}°)`);
    update(current);
  };
}

export const createIglooView = (options: ViewOptions) =>
  createPlaneView<IglooState>(options, { plane: "wall", theme: (level) => (isMeal(level) ? "snow" : "night"), build: (kit, level, state) => (isMeal(level) ? buildMeal(kit, level, state) : buildNight(kit, level, state)), events: (state) => state.events });
