import { describe, expect, it } from "vitest";
import { LIVE_ARCADE_SOURCES, findArcadeGame, liveArcadeId } from "../../src/data/games/arcadeCatalog";
import { runArcadeLevel } from "../../src/game-engine/arcade/arcadeModel";
import { POINTER_DOWN, POINTER_UP, type ArcadeGameDefinition } from "../../src/game-engine/arcade/arcadeTypes";
import { arcadeFromLive, leverKeys, leverKnob, leversOf, type LiveArcadeState } from "../../src/game-engine/arcade/fromLive";
import { LIVE_ARCADE_LOADERS } from "../../src/features/arcade-games/liveArcade";
import { skatePark } from "../../src/features/playground-games/skatePark";
import { waterBalloonFight } from "../../src/features/playground-games/waterBalloonFight";
import { runLiveGame } from "../../src/game-engine/live/liveModel";
import { basketballLive } from "../../src/features/live-games/basketballLive";

const idle = { pointer: null, held: new Set<string>(), pressed: new Set<string>(), guess: null };
const profile = { id: "skate-park", title: "Skate Park", host: "pip" as const, theme: "night" as const, music: "night" as const };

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
    const arcade = arcadeFromLive(skatePark, profile);
    const [lever] = leversOf(skatePark, profile, 0);
    const { minimum, maximum, step } = lever!.slider;
    let state = arcade.create(0);
    const end = leverKnob(lever!, lever!.slider, maximum);
    const start = leverKnob(lever!, lever!.slider, minimum);
    state = arcade.step(state, { ...idle, pointer: { ...start, down: true }, pressed: new Set([POINTER_DOWN]) }, 1 / 30, 0);
    state = arcade.step(state, { ...idle, pointer: { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2, down: true } }, 1 / 30, 0);
    const middle = state.values.height!;
    expect((middle - minimum) / step).toBeCloseTo(Math.round((middle - minimum) / step), 6);
    expect(middle).toBeGreaterThan(minimum);
    expect(middle).toBeLessThan(maximum);
    state = arcade.step(state, { ...idle, pointer: { ...end, down: false }, pressed: new Set([POINTER_UP]) }, 1 / 30, 0);
    expect(state.dragging).toBeNull();
    const before = state.values.height!;
    for (let i = 0; i < 30; i += 1) state = arcade.step(state, { ...idle, held: new Set(["lever-0-down"]) }, 1 / 30, 0);
    expect(state.values.height!).toBeLessThan(before);
    expect(state.values.height!).toBeGreaterThanOrEqual(minimum);
  });

  it("a drag on the scene uses the game's own drag mapping", () => {
    const options = { ...profile, id: "basketball-challenge-arcade", title: "Basketball Challenge" };
    const arcade = arcadeFromLive(basketballLive, options);
    let state = arcade.create(0);
    state = arcade.step(state, { ...idle, pointer: { x: 400, y: 300, down: true }, pressed: new Set([POINTER_DOWN]) }, 1 / 120, 0);
    expect(state.values).toMatchObject(basketballLive.onDrag!(400 / 960, 1 - 300 / 540, arcade.create(0).values, 0));
    expect(state.dragging).toBe("scene");
    // A shorter scene (kept above a row of buttons) maps the drag through its own height.
    const short = arcadeFromLive(basketballLive, { ...options, sceneHeight: 400 });
    const dragged = short.step(short.create(0), { ...idle, pointer: { x: 400, y: 300, down: true }, pressed: new Set([POINTER_DOWN]) }, 1 / 120, 0);
    expect(dragged.values).toMatchObject(basketballLive.onDrag!(400 / 960, 1 - 300 / 400, short.create(0).values, 0));
  });

  it("wins a level through the arcade wrapper exactly as the game decides", () => {
    const arcade = arcadeFromLive(skatePark, profile);
    // The loop course has one lever: hold it up to a height that gets round the loop, then drop in.
    const height = Array.from({ length: 111 }, (_, i) => 0.5 + i * 0.05).find((h) => runLiveGame(skatePark, 2, (t) => ({ values: { height: h }, press: t === 0 ? ["go"] : [] }), 10).verdict.status === "won")!;
    const result = runArcadeLevel(arcade as ArcadeGameDefinition<LiveArcadeState<unknown>>, 2, (_time, state) => ((state as LiveArcadeState<unknown>).values.height! < height - 0.01 ? { held: ["lever-0-up"] } : { press: ["go"] }), 15);
    expect(result.verdict.status, result.verdict.message).toBe("won");
    expect(result.stars).toBeGreaterThan(0);
  });

  it("all 11 games load with ten levels, match their catalog entry, and draw every level", async () => {
    expect(Object.keys(LIVE_ARCADE_LOADERS)).toHaveLength(11);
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
