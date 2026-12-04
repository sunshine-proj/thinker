import { createPlaneView, type Kit } from "../../../game-engine/play3d/three/plane";
import type { FrameView, ViewOptions } from "../../../game-engine/play3d/types";
import { calculatePlanetPropertiesFromEarthUnits } from "../../../physics/astronomy";
import { JUMP_SPEED, jumpHeight, radiusRange, readings, recipeOf, type BakeryState } from "./rules";

const CENTRE_X = 380;
/** The bottom of every planet rests here, so the astronaut's side stays on screen. */
const CENTRE_Y = 290;
/** The widest planet an order allows is drawn this big (radius, stage px). */
const BIGGEST = 150;
const METRE = 22;

function buildScene(kit: Kit, level: number) {
  const recipe = recipeOf(level);
  const scale = BIGGEST / radiusRange(recipe).maximum;
  // Earth, drawn to the same scale, to compare with.
  kit.place(kit.ball("#3f7fd1", Math.max(2, scale)), 110, CENTRE_Y, 0);
  kit.label("Earth", 17).at(110, CENTRE_Y + Math.max(2, scale) + 22, 20);
  const skin = kit.own("#d9480f");
  const planet = kit.group();
  kit.ball(skin, 100, planet);
  for (const [x, y, r] of [[-0.35, 0.2, 0.2], [0.3, -0.3, 0.26], [0.15, 0.45, 0.14]] as const) {
    const spot = kit.ball(kit.flat("#000000", 0.16), r * 100, planet);
    spot.position.set(kit.u(x * 100), kit.u(y * 100), kit.u(100 * Math.sqrt(1 - x * x - y * y) - r * 40));
    spot.scale.z = 0.3;
  }
  const astronaut = kit.group();
  kit.box("#ffffff", 12, 18, 10, astronaut).position.y = kit.u(11);
  kit.ball("#ffffff", 8, astronaut).position.y = kit.u(28);
  kit.ball("#3f7fd1", 5, astronaut).position.set(0, kit.u(28), kit.u(6));
  for (const side of [-1, 1]) kit.box("#c7d6ee", 4, 8, 4, astronaut).position.set(kit.u(side * 4), kit.u(-1), 0);
  const jumpLabel = kit.label("", 18);
  const rows = [0, 1, 2, 3, 4].map(() => kit.label("", 19));
  const say = kit.caption(430, 388, 66, 18);
  const sparks = kit.bits();

  return ({ current: state, time, reducedMotion }: FrameView<BakeryState>) => {
    const properties = calculatePlanetPropertiesFromEarthUnits(state.mass, state.radius);
    const r = state.radius * scale;
    const density = properties.meanDensity;
    skin.color.set(density > 6000 ? "#868e96" : density >= 3000 ? "#d9480f" : density > 1500 ? "#74c0fc" : "#ffd8a8");
    planet.scale.setScalar(r / 100);
    planet.rotation.y = reducedMotion ? 0 : Math.sin(time * 0.4) * 0.3;
    kit.place(planet, CENTRE_X, CENTRE_Y, 0);
    // After a bake the astronaut tests it: a real parabola, h = vt − gt²/2, with the baked planet's gravity.
    const height = jumpHeight(properties);
    let up = 0;
    if (state.baked) {
      const g = calculatePlanetPropertiesFromEarthUnits(state.baked.dough.mass, state.baked.dough.radius).surfaceGravity;
      const t = (state.time - state.baked.at) % ((2 * JUMP_SPEED) / g + 0.5);
      up = Math.max(0, JUMP_SPEED * t - (g * t * t) / 2);
    }
    const top = CENTRE_Y - r;
    const drawn = Math.min(5, up) * METRE;
    kit.place(astronaut, CENTRE_X, top - 4 - drawn, 6);
    jumpLabel.set(`jumps ${height.toFixed(2)} m`);
    jumpLabel.at(CENTRE_X + 100, Math.max(70, top - 34 - drawn), 40);
    readings(state).forEach((text, index) => {
      rows[index]!.set(text);
      rows[index]!.at(740, 150 + index * 38, 60);
    });
    say(state.message);
    sparks(state.fx, 60);
  };
}

export const createBakeryView = (options: ViewOptions) => createPlaneView<BakeryState>(options, { plane: "wall", theme: "space", build: (kit, level) => buildScene(kit, level), events: (state) => state.events });
