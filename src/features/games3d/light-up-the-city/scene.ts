import { createPlaneView, type Kit } from "../../../game-engine/play3d/three/plane";
import type { ViewOptions } from "../../../game-engine/play3d/types";
import { wireCity } from "../../../physics/electromagnetism";
import { TILE_Y, TOWNS, tileSpot, tileWidth, type CityState } from "./rules";

const WALLS = ["#e86f6f", "#6fa8e8", "#8bd66b", "#e8b86f", "#b98be8"];
const TOP = 215;
const BOTTOM = 440;
const LEFT = 110;

function build(kit: Kit, level: number) {
  const town = TOWNS[level]!;
  kit.ground(500, "#20304a");
  kit.place(kit.ball(kit.flat("#f5f1c9"), 22), 900, 70, -200);
  const width = tileWidth(town.houses);
  const tiles = Array.from({ length: town.houses }, (_, i) => {
    const at = tileSpot(town.houses, i + 1);
    const tile = kit.place(kit.box("#3b3f66", width - 6, 42, 14), at.x, at.y);
    kit.label(`${i + 1}`, 16).at(at.x, at.y, 24);
    return tile;
  });
  kit.label("Houses on one street", 18).at(480, TILE_Y + 46, 20);
  // The battery on the left feeds a rail along the top; every street hangs from it.
  kit.place(kit.box("#1d2440", 34, 60, 30), 40, TOP + 40);
  kit.label(`${town.volts} V`, 17).at(52, TOP + 90, 30);
  const rail = kit.rod("#f2b705", 4);
  const streets = Array.from({ length: town.houses }, () => kit.rod("#f2b705", 3));
  const houses = Array.from({ length: town.houses }, (_, i) => {
    const holder = kit.group();
    kit.box(WALLS[i % WALLS.length]!, 40, 30, 20, holder);
    kit.cone("#5b3a2a", 30, 18, holder).position.y = kit.u(24);
    const window = kit.own("#40455c");
    kit.box(window, 14, 14, 6, holder).position.z = kit.u(12);
    return { holder, window };
  });
  const blown = kit.label("", 30, "#ffffff", "rgb(201 42 42 / 95%)");
  blown.at(480, 300, 80);

  return ({ current: state }: { current: CityState }) => {
    tiles.forEach((tile, i) => (tile.material = kit.paint(i < state.perStreet ? "#ffd23f" : "#3b3f66")));
    const layout = state.reading ?? wireCity(town.volts, 24, town.houses, state.perStreet);
    const count = layout.streets.length;
    // The longer of "houses on a street" and "streets" runs across the wide screen, so houses stay large.
    const across = state.perStreet > count;
    const along = across ? Math.min(100, 760 / state.perStreet) : Math.min(80, (BOTTOM - TOP) / state.perStreet);
    const apart = across ? Math.min(80, (BOTTOM - TOP) / count) : Math.min(130, 820 / count);
    const scale = Math.min(1, along / 46, apart / 46);
    const lane = (c: number) => (across ? TOP : LEFT) + apart * (c + 0.5);
    // The battery's rail runs past the start of every street.
    if (across) rail.span({ x: LEFT, y: TOP - 18 }, { x: LEFT, y: lane(count - 1) });
    else rail.span({ x: 40, y: TOP - 18 }, { x: lane(count - 1), y: TOP - 18 });
    let house = 0;
    streets.forEach((wire, c) => {
      const street = layout.streets[c];
      wire.mesh.visible = street !== undefined;
      if (!street) return;
      const end = along * street.bulbs;
      if (across) wire.span({ x: LEFT, y: lane(c) }, { x: LEFT + end, y: lane(c) }, -8);
      else wire.span({ x: lane(c), y: TOP - 18 }, { x: lane(c), y: TOP + end }, -8);
      for (let n = 0; n < street.bulbs; n += 1) {
        const { holder, window } = houses[house++]!;
        const at = along * (n + 0.5);
        kit.place(holder, across ? LEFT + at : lane(c), across ? lane(c) : TOP + at, 0);
        holder.scale.setScalar(scale);
        const brightness = state.reading ? Math.min(1, street.bulbPowerWatts / 6) * state.glow : 0;
        const dead = state.result === "bulb-blown" && street.bulbPowerWatts > 12;
        window.color.set(dead ? "#111111" : brightness > 0 ? "#fff3a0" : "#40455c");
        window.emissive.setRGB(brightness, brightness * 0.85, brightness * 0.35);
      }
    });
    blown.set(state.result === "fuse-blown" ? "FUSE BLOWN" : state.result === "bulb-blown" ? "BULB BLOWN" : "");
  };
}

export const createCityView = (options: ViewOptions) => createPlaneView<CityState>(options, { plane: "wall", theme: "night", build, events: (state) => state.events });
