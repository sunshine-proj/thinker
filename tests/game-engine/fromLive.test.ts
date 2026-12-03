import { describe, expect, it } from "vitest";
import { LIVE_ARCADE_SOURCES, findArcadeGame, liveArcadeId } from "../../src/data/games/arcadeCatalog";
import { runArcadeLevel } from "../../src/game-engine/arcade/arcadeModel";
import { POINTER_DOWN, POINTER_UP, type ArcadeGameDefinition } from "../../src/game-engine/arcade/arcadeTypes";
import { arcadeFromLive, leverKeys, leverKnob, leversOf, type LiveArcadeState } from "../../src/game-engine/arcade/fromLive";
import { LIVE_ARCADE_LOADERS } from "../../src/features/arcade-games/liveArcade";
import { bottleBand, jarFrequency } from "../../src/features/playground-games/bottleBand";
import { lightUpTheCity } from "../../src/features/playground-games/lightUpTheCity";
import { waterBalloonFight } from "../../src/features/playground-games/waterBalloonFight";
import { projectileLive } from "../../src/features/live-games/projectileLive";
import { landerLive } from "../../src/features/live-games/landerLive";

const idle = { pointer: null, held: new Set<string>(), pressed: new Set<string>(), guess: null };
const profile = { id: "light-up-the-city", title: "Light Up the City", host: "pip" as const, theme: "night" as const, music: "night" as const };

describe("live games in the arcade shell", () => {
  it("turns sliders into levers with their own keys, never the game's or the shell's", () => {
    const arcade = arcadeFromLive(waterBalloonFight, { ...profile, id: "water-balloon-fight", title: "Water Balloon Fight" });
    const keys = arcade.actions.flatMap((action) => action.keys);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).not.toContain("p");
    expect(keys).not.toContain("Escape");
    expect(leverKeys(waterBalloonFight, 2)).toHaveLength(2);
    // The game's own actions become touch buttons.
    expect(arcade.actions.find((action) => action.id === "throw")?.touchButton).toBe(true);
    expect(arcade.howToPlay).toMatch(/lever/);
  });

  it("dragging a lever's knob sets the value on its steps; holding its keys moves it", () => {
    const arcade = arcadeFromLive(lightUpTheCity, profile);
    const [lever] = leversOf(lightUpTheCity, profile, 1);
    let state = arcade.create(1);
    const end = leverKnob(lever!, lever!.slider, lever!.slider.maximum);
    const start = leverKnob(lever!, lever!.slider, lever!.slider.minimum);
    state = arcade.step(state, { ...idle, pointer: { ...start, down: true }, pressed: new Set([POINTER_DOWN]) }, 1 / 30, 1);
    state = arcade.step(state, { ...idle, pointer: { x: (start.x + end.x) / 2, y: start.y, down: true } }, 1 / 30, 1);
    const middle = state.values.perStreet!;
    expect(Number.isInteger(middle)).toBe(true);
    expect(middle).toBeGreaterThan(1);
    state = arcade.step(state, { ...idle, pointer: { x: end.x, y: end.y, down: false }, pressed: new Set([POINTER_UP]) }, 1 / 30, 1);
    expect(state.dragging).toBeNull();
    const before = state.values.perStreet!;
    for (let i = 0; i < 30; i += 1) state = arcade.step(state, { ...idle, held: new Set(["lever-0-down"]) }, 1 / 30, 1);
    expect(state.values.perStreet!).toBeLessThan(before);
    expect(state.values.perStreet!).toBeGreaterThanOrEqual(1);
  });

  it("a drag on the scene uses the game's own drag mapping", () => {
    const arcade = arcadeFromLive(projectileLive, { ...profile, id: "projectile-master-arcade", title: "Projectile Master", levers: [{ key: "angle", x: 700, y: 60, length: 200 }, { key: "speed", x: 700, y: 120, length: 200 }] });
    let state = arcade.create(0);
    state = arcade.step(state, { ...idle, pointer: { x: 400, y: 300, down: true }, pressed: new Set([POINTER_DOWN]) }, 1 / 120, 0);
    const expected = projectileLive.onDrag!(400 / 960, 1 - 300 / 540, state.values, 0);
    expect(state.values.angle).toBe(expected.angle);
    expect(state.dragging).toBe("scene");
    // A shorter scene (kept above a row of buttons) maps the drag through its own height.
    const short = arcadeFromLive(projectileLive, { ...profile, id: "projectile-master-arcade", title: "Projectile Master", sceneHeight: 400, levers: [{ key: "angle", x: 700, y: 60, length: 200 }, { key: "speed", x: 700, y: 120, length: 200 }] });
    const dragged = short.step(short.create(0), { ...idle, pointer: { x: 400, y: 300, down: true }, pressed: new Set([POINTER_DOWN]) }, 1 / 120, 0);
    expect(dragged.values.angle).toBe(projectileLive.onDrag!(400 / 960, 1 - 300 / 400, dragged.values, 0).angle);
  });

  it("wins a level through the arcade wrapper exactly as the game decides", () => {
    const arcade = arcadeFromLive(lightUpTheCity, profile);
    // Town 1 needs one house per street: hold the lever down to 1, then switch on.
    const result = runArcadeLevel(arcade as ArcadeGameDefinition<LiveArcadeState<unknown>>, 0, (time) => (time < 0.5 ? { held: ["lever-0-down"] } : { press: ["switch"] }), 5);
    expect(result.verdict.status).toBe("won");
    expect(result.stars).toBeGreaterThan(0);
    const held = runArcadeLevel(arcadeFromLive(landerLive, { ...profile, id: "moon-landing-arcade", title: "Moon Landing" }), 0, () => ({}), 200);
    expect(held.verdict.status).toBe("lost");
  });

  it("Bottle Band's Listen plays each jar and its target note through the arcade", () => {
    const arcade = arcadeFromLive(bottleBand, { ...profile, id: "bottle-band", title: "Bottle Band" });
    let state = arcade.create(1);
    state = arcade.step(state, { ...idle, pressed: new Set(["listen"]) }, 1 / 30, 1);
    state = arcade.step(state, { ...idle, pressed: new Set(["listen"]) }, 1 / 30, 1);
    const tones = arcade.tones!(state);
    expect(tones.map((tone) => tone.id)).toEqual([1, 2]);
    expect(tones[0]!.frequency).toBeCloseTo(jarFrequency(state.values.jar1!), 9);
    expect(tones[1]!.frequency).toBeCloseTo(523.25, 2);
  });

  it("all 39 games load with ten levels, match their catalog entry, and draw every level", async () => {
    expect(Object.keys(LIVE_ARCADE_LOADERS)).toHaveLength(39);
    const target: Record<string, unknown> = {};
    const context = new Proxy(target, {
      get: (object, key) => (key in object ? object[key as string] : key === "measureText" ? (text: string) => ({ width: text.length * 7 }) : key === "createLinearGradient" || key === "createRadialGradient" ? () => ({ addColorStop: () => undefined }) : () => undefined),
      set: (object, key, value) => {
        object[key as string] = value;
        return true;
      },
    }) as unknown as CanvasRenderingContext2D;
    for (const source of LIVE_ARCADE_SOURCES) {
      const id = liveArcadeId(source);
      const definition = await LIVE_ARCADE_LOADERS[id]!();
      const entry = findArcadeGame(id)!;
      expect(definition.levels.length, id).toBe(10);
      expect(entry.levelCount).toBe(10);
      expect(definition.title).toBe(entry.title);
      for (let level = 0; level < definition.levels.length; level += 1) {
        let state = definition.create(level);
        for (let i = 0; i < 5; i += 1) state = definition.step(state, idle, definition.timing.fixedTimeStepSeconds, level);
        expect(() => definition.draw(context, state, idle, { time: 0, reducedMotion: false }, level), `${id} level ${level}`).not.toThrow();
        expect(definition.describe(state, idle, level).length).toBeGreaterThan(10);
        expect(definition.science.explain(state, level).length).toBeGreaterThan(0);
      }
    }
  });
});
