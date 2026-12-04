import { render, screen, waitFor, within } from "@testing-library/react";
import { RouterProvider, createMemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { router } from "../../src/app/router";
import { ARCADE_GAMES } from "../../src/data/games/arcadeCatalog";
import { ARCADE_GAPS, findArcadeGap } from "../../src/data/games/arcadeGaps";
import { findCatalogEntry } from "../../src/data/games/gameCatalog";
import { HUB_GAMES, hubGamesForTopic, topicsForFilter } from "../../src/data/games/gamesHub";
import { PHYSICS_TOPICS } from "../../src/data/topics";

async function renderRoute(path: string) {
  const memory = createMemoryRouter(router.routes, { initialEntries: [path] });
  render(<RouterProvider router={memory} />);
  await waitFor(() => expect(screen.queryByText(/Loading/)).toBeNull(), { timeout: 10_000 });
  await screen.findByRole("heading", { level: 1 }, { timeout: 10_000 });
}

describe("topics without an arcade game (ROADMAP 10.12)", () => {
  it("lists exactly the topics no arcade game teaches", () => {
    const taught = new Set(ARCADE_GAMES.flatMap((game) => game.topics));
    const untaught = PHYSICS_TOPICS.filter((topic) => !taught.has(topic.id)).map((topic) => topic.id).sort();
    expect(ARCADE_GAPS.map((gap) => gap.topicId).sort()).toEqual(untaught);
    expect(new Set(ARCADE_GAPS.map((gap) => gap.topicId)).size).toBe(ARCADE_GAPS.length);
  });

  it("names real classic or playground games that are tagged with the topic, with a reason", () => {
    for (const gap of ARCADE_GAPS) {
      expect(gap.games.length, gap.topicId).toBeGreaterThan(0);
      expect(gap.reason.length).toBeGreaterThan(20);
      for (const id of gap.games) {
        const entry = findCatalogEntry(id);
        expect(entry, `${gap.topicId}: ${id}`).toBeDefined();
        expect(entry!.kind).not.toBe("arcade");
        expect(entry!.topics, `${id} teaches ${gap.topicId}`).toContain(gap.topicId);
      }
    }
  });

  it("covers the games 10.12 names; topics now taught by moved playground games are off the list", () => {
    expect(findArcadeGap("thermal-expansion")?.games).toContain("thermal-expansion-lab");
    expect(findArcadeGap("doppler-effect")?.games).toContain("doppler-chase");
    // Moved into the arcade in task 213: Light Up the City, Solar Power Plant, Isotope Puzzle, Pirate Cargo Ship…
    for (const topic of ["ohms-law", "photoelectric-effect", "isotopes", "buoyancy", "nuclear-fusion", "relativity", "acceleration"]) expect(findArcadeGap(topic), topic).toBeUndefined();
    expect(hubGamesForTopic("acceleration").map((game) => game.id)).toContain("magnetic-pull");
    expect(hubGamesForTopic("ohms-law").map((game) => game.id)).toContain("light-up-the-city");
  });

  it("offers every topic in the hub filter: those with games and those taught elsewhere", () => {
    const options = topicsForFilter(ARCADE_GAPS.map((gap) => gap.topicId)).map((topic) => topic.id);
    expect(options).toContain("thermal-expansion");
    const taught = new Set([...HUB_GAMES.flatMap((game) => game.topics), ...ARCADE_GAPS.map((gap) => gap.topicId)]);
    expect(options.length).toBe(PHYSICS_TOPICS.filter((topic) => taught.has(topic.id)).length);
  });

  it("explains a topic without an arcade game in the hub and links to where to play it", async () => {
    await renderRoute("/games?topic=thermal-expansion");
    const note = screen.getByRole("complementary", { name: /No arcade game for thermal expansion yet/ });
    expect(within(note).getByText(/millimetres/)).toBeTruthy();
    expect(within(note).getByRole("link", { name: "Thermal Expansion" }).getAttribute("href")).toBe(findCatalogEntry("thermal-expansion-lab")!.path);
    expect(screen.getByRole("status").textContent).toBe("0 games");
  });

  it("shows no note for a topic that has arcade games", async () => {
    await renderRoute("/games?topic=buoyancy");
    expect(screen.queryByRole("complementary", { name: /No arcade game/ })).toBeNull();
    const list = screen.getByRole("heading", { name: "All games" }).parentElement as HTMLElement;
    expect(within(list).getAllByRole("link", { name: /Pirate Cargo Ship/ }).length).toBeGreaterThan(0);
  });
});
