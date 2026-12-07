import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { ArcadeThemeId, CardSpriteId } from "../../src/data/games/arcadeCatalog";
import { CastPortrait, GameCardArt } from "../../src/components/art/ArtSvg";
import { MAX_PARTICLES, createRandom, emitParticles, stepParticles } from "../../src/game-engine/play3d/motion";
import { CARD_SPRITES } from "../../src/components/art/sprites";
import { ARCADE_THEMES } from "../../src/components/art/themes";
import { CAST, CAST_IDS, characterArt, worldGreeting, worldHost, type CastMood } from "../../src/components/art/cast";
import { PHYSICS_WORLDS } from "../../src/data/games/gameCatalog";
import { contrastRatio } from "../quality/contrast";

describe("seeded randomness and particles", () => {
  it("repeats the same random sequence for the same seed", () => {
    const a = createRandom(42);
    const b = createRandom(42);
    const values = Array.from({ length: 5 }, () => a());
    expect(Array.from({ length: 5 }, () => b())).toEqual(values);
    expect(values.every((value) => value >= 0 && value < 1)).toBe(true);
    expect(createRandom(43)()).not.toBe(values[0]);
  });

  it("emits a bounded number of particles that fall, fade and expire", () => {
    const random = createRandom(1);
    let particles = emitParticles([], { x: 0, y: 0, count: 500, speed: 100, life: 1, size: 4, colours: ["#fff"] }, random);
    expect(particles).toHaveLength(MAX_PARTICLES);
    const before = particles[0]!;
    particles = stepParticles(particles, 0.1, 100);
    expect(particles[0]!.vy).toBeCloseTo(before.vy + 10, 9);
    expect(particles[0]!.x).toBeCloseTo(before.x + before.vx * 0.1, 9);
    expect(stepParticles(particles, 5)).toHaveLength(0);
  });
});

describe("arcade themes, sprites and cast", () => {
  it("keeps stage label text readable on its plate in every theme (WCAG AA)", () => {
    for (const theme of Object.values(ARCADE_THEMES)) {
      expect(contrastRatio(theme.labelText, theme.labelPlate), theme.id).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("has art for every card sprite, every cast member and every mood", () => {
    for (const art of Object.values(CARD_SPRITES)) {
      expect(art.length).toBeGreaterThan(0);
    }
    const moods: CastMood[] = ["idle", "happy", "surprised", "oops"];
    for (const id of CAST_IDS) {
      const faces = moods.map((mood) => JSON.stringify(characterArt(id, mood).eyes) + JSON.stringify(characterArt(id, mood).mouth));
      expect(new Set(faces).size, id).toBe(moods.length);
      expect(CAST[id].hello.length).toBeGreaterThan(10);
    }
  });

  it("gives every world a host and a greeting", () => {
    for (const world of PHYSICS_WORLDS) {
      expect(CAST_IDS).toContain(worldHost(world.id).id);
      expect(worldGreeting(world.id)).toMatch(new RegExp(`^${worldHost(world.id).name}: `));
    }
  });

  it("draws a labelled portrait and a decorative card scene as SVG", () => {
    render(
      <>
        <CastPortrait id="ember" mood="happy" />
        <GameCardArt host="pip" sprite={"kingfisher" as CardSpriteId} theme={"day" as ArcadeThemeId} />
      </>,
    );
    expect(screen.getByRole("img", { name: /Ember the little dragon, looking happy/ })).toBeTruthy();
    expect(document.querySelectorAll("svg.game-card-art[aria-hidden='true'] path").length).toBeGreaterThan(5);
  });
});
