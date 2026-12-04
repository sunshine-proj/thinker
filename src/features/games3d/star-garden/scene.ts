import { createPlaneView, type Kit, type StagePoint } from "../../../game-engine/play3d/three/plane";
import type { FrameView, ViewOptions } from "../../../game-engine/play3d/types";
import { calculatePeakWavelength, calculateStarDeathYears, calculateStarLuminosity, calculateStarRadius, starStageAt } from "../../../physics/astronomy";
import { CATEGORY_WORDS, START_LOG_YEARS, TIMELINE, categoryOf, formatYears, gardenLevelOf, plotSpot, seedSpot, telescopeOf, timelineX, type Category, type GardenState } from "./rules";
import { GIANT, PEAK_NM, formatValue, type TelescopeLevel } from "./telescope";

const COLOURS: Readonly<Record<Category, string>> = Object.freeze({
  blue: "#9fc3ff",
  white: "#f4f6ff",
  yellow: "#ffe36b",
  orange: "#ffa94d",
  red: "#ff6b4a",
  giant: "#ff7a4a",
  "white-dwarf": "#ffffff",
  "neutron-star": "#bfe9ff",
  "black-hole": "#3a3f5c",
});
const seedRadius = (mass: number) => 14 + 5 * Math.log2(1 + mass);

/** One plot: everything a star can look like, shown or hidden as it ages. */
function starModel(kit: Kit) {
  const body = kit.group();
  const skin = kit.flat("#ffffff");
  const haze = kit.flat("#ffffff", 0.22);
  const core = kit.ball(skin, 10, body);
  const glow = kit.ball(haze, 10, body);
  const cloud = kit.ring(kit.flat("#ff8fb1", 0.7), 24, 3, body);
  const beam = kit.box(kit.flat("#bfe9ff", 0.8), 56, 3, 3, body);
  const disc = kit.ring(kit.flat("#ff9a1f"), 27, 3, body);
  disc.scale.set(1, 0.34, 1);
  disc.rotation.z = 0.3;
  const rim = kit.ring(kit.flat("#ffe08a"), 13, 1.2, body);
  return { body, skin, haze, core, glow, cloud, beam, disc, rim };
}

function buildGarden(kit: Kit, level: number) {
  const entry = gardenLevelOf(level);
  // The order card.
  const rows = Object.keys(entry.want).length;
  const card = kit.label("Order", 21);
  card.at(140, 96, 40);
  const lines = (Object.entries(entry.want) as [Category, number][]).map(([category, count], index) => {
    const y = 132 + 31 * index;
    kit.place(kit.ball(kit.flat(COLOURS[category]), 9), 42, y, 30);
    return { category, count, y, text: kit.label("", 18) };
  });
  if (entry.minLight) kit.label(`Light: ${entry.minLight.toLocaleString("en-GB")}+ Suns`, 17).at(148, 132 + 31 * rows, 40);

  const plots = Array.from({ length: entry.plots }, (_, index) => {
    const spot = plotSpot(level, index);
    kit.place(kit.ring(kit.flat("#4a6aa8"), 44, 1.6), spot.x, spot.y, -14);
    const model = starModel(kit);
    kit.place(model.body, spot.x, spot.y, 0);
    const seed = kit.place(kit.ball("#c9a27a", 1), spot.x, spot.y, 4);
    const name = kit.label("", 16);
    return { spot, model, seed, name };
  });

  const tray = entry.seeds.map((mass, index) => {
    const spot = seedSpot(level, index);
    const body = kit.ball(kit.own("#c9a27a"), seedRadius(mass));
    body.scale.set(0.8, 1, 0.6);
    kit.place(body, spot.x, spot.y, 0);
    const text = kit.label(`${mass}`, 17);
    text.at(spot.x, spot.y, 40);
    return { body, text };
  });
  const trayName = kit.label("Star seeds (× the Sun's mass)", 17);
  trayName.at(600, 252, 20);
  const carried = kit.ball("#ffd23f", 1);

  // The cosmic clock (log scale) with the photo moment.
  kit.rod(kit.flat("#e9f3ff"), 4).span({ x: TIMELINE.x0, y: TIMELINE.y }, { x: TIMELINE.x1, y: TIMELINE.y }, 10);
  for (const [tick, text] of [[1e6, "1 million"], [1e7, "10 million"], [1e8, "100 million"], [1e9, "1 billion"], [1e10, "10 billion"]] as const) {
    kit.place(kit.box(kit.flat("#e9f3ff"), 3, 16, 3), timelineX(tick), TIMELINE.y, 10);
    kit.label(text, 14).at(timelineX(tick), TIMELINE.y + 24, 20);
  }
  kit.label("years", 14).at(TIMELINE.x1 + 34, TIMELINE.y, 20);
  const mark = kit.cone(kit.flat("#ffd23f"), 9, 16);
  mark.rotation.z = Math.PI;
  kit.place(mark, timelineX(entry.photoYears), TIMELINE.y - 17, 12);
  kit.label("Photo", 15).at(timelineX(entry.photoYears), TIMELINE.y - 38, 30);
  const hand = kit.ball(kit.flat("#ffd23f"), 9);
  const say = kit.caption(590, 366, 60, 17);
  const ask = kit.label(`Guess: when does a ${entry.guessMass}× Sun star run out of fuel?`, 17);
  const sparks = kit.bits();

  return ({ current: state, time, reducedMotion }: FrameView<GardenState>) => {
    const years = 10 ** state.logYears;
    const planting = state.phase === "planting";
    for (const line of lines) {
      const have = state.phase === "photo" ? state.lastPhoto?.got[line.category] ?? 0 : null;
      line.text.set(`${line.count} ${CATEGORY_WORDS[line.category][line.count === 1 ? 0 : 1]}${have === null ? "" : have === line.count ? " ✓" : ` (got ${have})`}`);
      line.text.at(156, line.y, 40);
    }
    plots.forEach((plot, index) => {
      const mass = state.plots[index] ?? null;
      plot.seed.visible = mass !== null && planting;
      if (mass !== null) plot.seed.scale.setScalar(seedRadius(mass) * 0.7);
      plot.model.body.visible = mass !== null && !planting;
      plot.name.set(mass === null ? "empty" : planting ? `${mass}× Sun` : `${mass}× Sun · ${CATEGORY_WORDS[categoryOf(starStageAt(mass, years))][0]}`);
      plot.name.at(plot.spot.x, plot.spot.y + 60, 40);
      if (mass === null || planting) return;
      const stage = starStageAt(mass, years);
      const category = categoryOf(stage);
      const { model } = plot;
      const death = Math.log10(calculateStarDeathYears(mass));
      const since = (state.logYears - death) / 0.55;
      let r: number;
      let halo: number;
      if (stage.kind === "main-sequence") {
        r = 9 + 8 * calculateStarRadius(mass) ** 0.35;
        halo = r + 6 + 4 * Math.max(0, Math.log10(calculateStarLuminosity(mass)) + 2);
      } else if (stage.kind === "giant") {
        r = (stage.supergiant ? 46 : 38) + (reducedMotion ? 0 : Math.sin(time * 3) * 2);
        halo = r + 10;
      } else {
        r = category === "black-hole" ? 12 : category === "white-dwarf" ? 5 : 4;
        halo = category === "white-dwarf" ? 12 : 0;
      }
      model.skin.color.set(category === "black-hole" ? "#02030c" : stage.kind === "giant" && stage.supergiant ? "#e2463b" : COLOURS[category]);
      model.haze.color.set(COLOURS[category]);
      model.core.scale.setScalar(r / 10);
      model.glow.visible = halo > 0;
      model.glow.scale.setScalar(Math.max(0.1, halo / 10));
      model.cloud.visible = stage.kind === "remnant" && since >= 0 && since < 3;
      if (model.cloud.visible) model.cloud.scale.setScalar(0.6 + (reducedMotion ? 0.8 : since * 0.9));
      model.beam.visible = category === "neutron-star";
      model.beam.rotation.z = reducedMotion ? 0.6 : time * 4;
      model.disc.visible = model.rim.visible = category === "black-hole";
    });
    tray.forEach((seed, index) => {
      seed.body.visible = seed.text.sprite.visible = planting;
      seed.body.material = kit.paint(index === state.selected ? "#ffd23f" : "#c9a27a");
    });
    trayName.sprite.visible = planting;
    carried.visible = state.carrying !== null;
    if (state.carrying !== null) {
      carried.scale.setScalar(seedRadius(state.carrying) * 0.7);
      const spot: StagePoint = seedSpot(level, state.selected);
      kit.place(carried, spot.x, spot.y - 34, 40);
    }
    hand.visible = !planting;
    kit.place(hand, timelineX(Math.min(1e11, Math.max(1e5, planting ? 10 ** START_LOG_YEARS : years))), TIMELINE.y, 20);
    say(state.phase === "growing" ? `${formatYears(years)}… hold (or F) to speed up` : state.message);
    ask.sprite.visible = state.time === 0;
    ask.at(380, TIMELINE.y - 58, 60);
    sparks(state.fx, 40);
  };
}

/** The colour of a black-body star at this temperature, in broad steps. */
const heat = (kelvin: number) => (kelvin >= 10_000 ? "#9fc3ff" : kelvin >= 7500 ? "#e8eeff" : kelvin >= 5200 ? "#ffe36b" : kelvin >= 3700 ? "#ffa94d" : "#ff6b4a");

function buildTelescope(kit: Kit, entry: TelescopeLevel) {
  const centre = { x: 480, y: 200 };
  const skin = kit.flat("#ffffff");
  const haze = kit.flat("#ffffff", 0.22);
  const star = kit.ball(skin, 10);
  const glow = kit.ball(haze, 10);
  kit.place(star, centre.x, centre.y, 0);
  kit.place(glow, centre.x, centre.y, 0);
  // The Sun, for size and colour.
  kit.place(kit.ball(kit.flat("#ffe36b"), entry.kind === "radius" ? 2 : 24), 120, 200, 0);
  kit.label(entry.kind === "radius" ? "Our Sun (a dot at this size)" : "Our Sun, 5772 K", 17).at(130, 250, 20);
  const subject = kit.label("", 19);
  // Which way to drag.
  const vertical = entry.kind === "luminosity";
  const way = vertical ? [{ x: 760, y: 200 }, { x: 760, y: 110 }, { x: 760, y: 290 }] : [{ x: 480, y: 392 }, { x: 600, y: 392 }, { x: 360, y: 392 }];
  for (const end of way.slice(1)) kit.arrow("#ffd23f", 5).span(way[0]!, end, 20);
  kit.label(entry.kind === "temperature" ? "cooler ← drag → hotter" : entry.kind === "radius" ? "smaller ← drag → wider" : "drag: up brighter, down fainter", 17).at(vertical ? 760 : 480, vertical ? 320 : 420, 30);
  const reading = kit.label("", 22);
  const say = kit.caption(480, 440, 70, 18);
  const sparks = kit.bits();

  return ({ current: state, time, reducedMotion }: FrameView<GardenState>) => {
    const scope = state.scope!;
    const pulse = reducedMotion ? 1 : 1 + Math.sin(time * 2.4) * 0.015;
    // Only the temperature dial changes the colour; the radius dial changes the size; the dwarf's brightness the glow.
    const kelvin = entry.kind === "temperature" ? scope.value : entry.kind === "radius" ? GIANT.temperature : 25_000;
    const r = entry.kind === "temperature" ? 70 : entry.kind === "radius" ? (scope.value / entry.range.maximum) * 140 : 18;
    const halo = entry.kind === "luminosity" ? r + 8 + 30 * Math.log10(scope.value / entry.range.minimum) : r + 22;
    skin.color.set(heat(kelvin));
    haze.color.set(heat(kelvin));
    star.scale.setScalar((r / 10) * pulse);
    glow.scale.setScalar((halo / 10) * pulse);
    subject.set(entry.kind === "temperature" ? `Blue-white star: light peaks at ${PEAK_NM} nm` : entry.kind === "radius" ? "Red supergiant, 100 000 Suns bright" : "White dwarf, 25 000 K");
    subject.at(centre.x, 78, 60);
    const peak = scope.result && entry.kind === "temperature" ? ` · peaks at ${(calculatePeakWavelength(scope.result.value) * 1e9).toFixed(0)} nm` : "";
    reading.set(`${formatValue(entry, scope.value)}${scope.value === scope.result?.value ? peak : ""}`);
    reading.at(480, 352, 60);
    say(state.message);
    sparks(state.fx, 40);
  };
}

export const createGardenView = (options: ViewOptions) =>
  createPlaneView<GardenState>(options, {
    plane: "wall",
    theme: "space",
    build: (kit, level) => {
      const telescope = telescopeOf(level);
      return telescope ? buildTelescope(kit, telescope) : buildGarden(kit, level);
    },
    events: (state) => state.events,
  });
