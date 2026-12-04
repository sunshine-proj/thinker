import { describe, expect, it } from "vitest";
import { GAME_3D_LOADERS } from "../../src/features/games3d/loaders";
import { NO_ORBIT, cameraShot, type CameraMode } from "../../src/game-engine/play3d/camera";
import { planToStage, stageToPlan } from "../../src/game-engine/play3d/stageRules";

/** ROADMAP task 277: arcade rules shown as 3D stages. */
const stageGames = async () => {
  const loaded = await Promise.all(Object.entries(GAME_3D_LOADERS).map(async ([id, load]) => ({ id, definition: (await load()).definition })));
  return loaded.filter(({ definition }) => definition.fixedCamera === true);
};

describe("games played on a 3D stage", () => {
  it("maps stage points into the world and back, upright and lying flat", () => {
    for (const plane of ["wall", "floor"] as const) {
      for (const point of [{ x: 0, y: 0 }, { x: 480, y: 270 }, { x: 960, y: 540 }]) {
        const back = planToStage(plane, stageToPlan(plane, point));
        expect(back.x).toBeCloseTo(point.x, 9);
        expect(back.y).toBeCloseTo(point.y, 9);
      }
    }
    // Up on an upright stage is up in the world.
    expect(stageToPlan("wall", { x: 480, y: 100 }).y).toBeGreaterThan(stageToPlan("wall", { x: 480, y: 400 }).y);
  });

  it("keeps the whole stage in the same view for every kind of shot, backing off on a tall screen", async () => {
    const games = await stageGames();
    expect(games.length).toBeGreaterThanOrEqual(5);
    for (const { id, definition } of games) {
      const state = definition.create(0);
      const shot = (mode: CameraMode, aspect: number) => cameraShot(mode, definition.focus(state, 0), definition.framing!(0), NO_ORBIT, aspect, 7);
      for (const mode of ["aim", "follow", "replay", "celebrate"] as const) expect(shot(mode, 1.8), `${id} ${mode}`).toEqual(shot("overview", 1.8));
      const far = (aspect: number) => Math.hypot(shot("aim", aspect).position.y - shot("aim", aspect).target.y, shot("aim", aspect).position.z - shot("aim", aspect).target.z);
      expect(far(0.5)).toBeGreaterThan(far(1.8));
    }
  });

  it("sends pointer presses to the rules in stage pixels", async () => {
    const { definition } = await GAME_3D_LOADERS["sling-toss"]!();
    const input = { pointer: { ground: { x: 0, y: 5 }, down: true, screen: { x: 0, y: 0 } }, held: new Set<string>(), pressed: new Set<string>(), guess: null };
    const whirling = definition.step(definition.create(0), input as never, 1 / 240, 0) as { phase: string };
    expect(whirling.phase).toBe("whirling");
  });
});
