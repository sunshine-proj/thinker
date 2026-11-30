import type { StickerDefinition } from "../../game-engine/progression/arcadeProgress";

/**
 * Games arcade entries (ROADMAP Phase 10): the `arcade` kind of catalog entry. They are
 * plain data, so the Games hub, the world pages, the Knowledge Base and the sticker album
 * can list them without downloading any game code. Each game's code is loaded only when
 * its page opens (`src/features/arcade-games/loaders.ts`).
 */

/** The four original hosts of the arcade (`src/game-engine/arcade/cast.ts`). */
export type CastId = "pip" | "nova" | "bubbles" | "ember";

/** Backdrops of the art kit (`src/game-engine/arcade/art/themes.ts`). */
export type ArcadeThemeId = "day" | "night" | "space" | "underwater";

/** Vector sprites of the art kit that can illustrate a card (`src/game-engine/arcade/art/sprites.ts`). */
export type CardSpriteId = "popcorn" | "palace" | "molecules" | "maglev" | "dynamo" | "soccer" | "aurora" | "pumpkin" | "top" | "crate" | "beanbag" | "pulley" | "kingfisher" | "fish" | "ball" | "bolt" | "flame" | "prism" | "wave" | "planet" | "atom" | "drop" | "nucleus" | "gear";

export interface AgeRange {
  readonly min: number;
  readonly max: number;
}

export interface ArcadeCatalogEntry {
  readonly id: string;
  readonly kind: "arcade";
  readonly title: string;
  readonly worldId: string;
  readonly path: string;
  /** One short, exciting line for the card. */
  readonly tagline: string;
  /** What you do and what you learn, in one or two plain sentences. */
  readonly summary: string;
  /** PRD §4.2 topic ids (src/data/topics.ts) the game teaches. */
  readonly topics: readonly string[];
  readonly ages: AgeRange;
  /** Typical minutes for a sitting (a few levels). */
  readonly minutes: number;
  readonly levelCount: number;
  readonly host: CastId;
  readonly theme: ArcadeThemeId;
  readonly sprite: CardSpriteId;
  readonly stickers: readonly StickerDefinition[];
}

export const ARCADE_GAMES: readonly ArcadeCatalogEntry[] = Object.freeze([
  {
    id: "maglev-dash",
    kind: "arcade",
    title: "Maglev Dash",
    worldId: "electromagnetism",
    path: "/games/maglev-dash",
    tagline: "Pull, push, and float a train to the station!",
    summary: "Switch the track magnets between pull and push to speed up a floating train, then stop it right at the station. Magnets attract and repel, and the force fades fast with distance.",
    topics: ["magnetic-fields", "forces"],
    ages: { min: 8, max: 12 },
    minutes: 8,
    levelCount: 8,
    host: "pip",
    theme: "night",
    sprite: "maglev",
    stickers: [
      { id: "first-stop", title: "First Stop", hint: "Win a level", rule: { kind: "levels-won", count: 1 } },
      { id: "train-driver", title: "Train Driver", hint: "Win 4 levels", rule: { kind: "levels-won", count: 4 } },
      { id: "maglev-master", title: "Maglev Master", hint: "Win every level", rule: { kind: "all-levels" } },
      { id: "smooth-stops", title: "Smooth Stops", hint: "Get all 24 stars", rule: { kind: "all-stars" } },
    ],
  },
  {
    id: "dynamo-disco",
    kind: "arcade",
    title: "Dynamo Disco",
    worldId: "electromagnetism",
    path: "/games/dynamo-disco",
    tagline: "Pedal power for a forest party!",
    summary: "Pedal a bike dynamo to light up the party. Faster spinning makes more voltage, and every appliance you switch on makes the pedals harder to push.",
    topics: ["electromagnetic-induction", "voltage", "current"],
    ages: { min: 7, max: 12 },
    minutes: 6,
    levelCount: 8,
    host: "pip",
    theme: "night",
    sprite: "dynamo",
    stickers: [
      { id: "first-glow", title: "First Glow", hint: "Win a level", rule: { kind: "levels-won", count: 1 } },
      { id: "party-starter", title: "Party Starter", hint: "Win 4 levels", rule: { kind: "levels-won", count: 4 } },
      { id: "power-pedaller", title: "Power Pedaller", hint: "Win every level", rule: { kind: "all-levels" } },
      { id: "no-flicker", title: "No Flicker", hint: "Get all 24 stars", rule: { kind: "all-stars" } },
    ],
  },
  {
    id: "spark-soccer",
    kind: "arcade",
    title: "Spark Soccer",
    worldId: "electromagnetism",
    path: "/games/spark-soccer",
    tagline: "Curve a charged ball with invisible pushes and pulls!",
    summary: "Place plus and minus charges on the pitch to bend a charged ball past the defenders and into the goal. Like charges push, unlike charges pull.",
    topics: ["electric-charge", "electric-fields"],
    ages: { min: 8, max: 12 },
    minutes: 7,
    levelCount: 8,
    host: "pip",
    theme: "day",
    sprite: "soccer",
    stickers: [
      { id: "first-goal", title: "First Goal", hint: "Win a level", rule: { kind: "levels-won", count: 1 } },
      { id: "curve-artist", title: "Curve Artist", hint: "Win 4 levels", rule: { kind: "levels-won", count: 4 } },
      { id: "cup-winner", title: "Cup Winner", hint: "Win every level", rule: { kind: "all-levels" } },
      { id: "first-time", title: "First Time Finish", hint: "Get all 24 stars", rule: { kind: "all-stars" } },
    ],
  },
  {
    id: "aurora-guardians",
    kind: "arcade",
    title: "Aurora Guardians",
    worldId: "electromagnetism",
    path: "/games/aurora-guardians",
    tagline: "Steer the solar wind into the northern lights!",
    summary: "Turn and strengthen a magnetic field so charged particles from the Sun spiral along it to the polar sky, away from the cities, and paint the aurora.",
    topics: ["lorentz-force", "magnetic-fields"],
    ages: { min: 8, max: 12 },
    minutes: 6,
    levelCount: 8,
    host: "nova",
    theme: "space",
    sprite: "aurora",
    stickers: [
      { id: "first-aurora", title: "First Aurora", hint: "Win a level", rule: { kind: "levels-won", count: 1 } },
      { id: "sky-painter", title: "Sky Painter", hint: "Win 4 levels", rule: { kind: "levels-won", count: 4 } },
      { id: "storm-guardian", title: "Storm Guardian", hint: "Win every level", rule: { kind: "all-levels" } },
      { id: "power-saver", title: "Power Saver", hint: "Get all 24 stars", rule: { kind: "all-stars" } },
    ],
  },
  {
    id: "popcorn-party",
    kind: "arcade",
    title: "Popcorn Party",
    worldId: "thermodynamics",
    path: "/games/popcorn-party",
    tagline: "Pop every kernel, burn none!",
    summary: "Heat a pan on a camp stove and shake it to pop corn for hungry animals. Heat flows from flame to pan to kernel, and steam bursts each kernel at about 176 °C.",
    topics: ["heat", "specific-heat", "temperature"],
    ages: { min: 6, max: 12 },
    minutes: 6,
    levelCount: 8,
    host: "ember",
    theme: "day",
    sprite: "popcorn",
    stickers: [
      { id: "first-pop", title: "First Pop", hint: "Win a level", rule: { kind: "levels-won", count: 1 } },
      { id: "camp-chef", title: "Camp Chef", hint: "Win 4 levels", rule: { kind: "levels-won", count: 4 } },
      { id: "popcorn-master", title: "Popcorn Master", hint: "Win every level", rule: { kind: "all-levels" } },
      { id: "never-burnt", title: "Never Burnt", hint: "Get all 24 stars", rule: { kind: "all-stars" } },
    ],
  },
  {
    id: "ice-palace-keeper",
    kind: "arcade",
    title: "Ice Palace Keeper",
    worldId: "thermodynamics",
    path: "/games/ice-palace-keeper",
    tagline: "Save the ice palace from a sunny day!",
    summary: "Place parasols, snow walls, straw mats and fans to block the heat coming in by sunshine, wind and warm ground. Every bit of heat that gets in melts some ice.",
    topics: ["heat-transfer", "thermal-equilibrium"],
    ages: { min: 7, max: 12 },
    minutes: 7,
    levelCount: 8,
    host: "ember",
    theme: "day",
    sprite: "palace",
    stickers: [
      { id: "first-sunset", title: "First Sunset", hint: "Win a level", rule: { kind: "levels-won", count: 1 } },
      { id: "frost-guard", title: "Frost Guard", hint: "Win 4 levels", rule: { kind: "levels-won", count: 4 } },
      { id: "palace-keeper", title: "Palace Keeper", hint: "Win every level", rule: { kind: "all-levels" } },
      { id: "thrifty-keeper", title: "Thrifty Keeper", hint: "Get all 24 stars", rule: { kind: "all-stars" } },
    ],
  },
  {
    id: "molecule-mosh-pit",
    kind: "arcade",
    title: "Molecule Mosh Pit",
    worldId: "thermodynamics",
    path: "/games/molecule-mosh-pit",
    tagline: "Bouncy critters lift cakes and never unmix!",
    summary: "Heat a box of bouncing gas critters to lift a cake to the shelf, watch two colours mix for good, then play Maxwell's demon and sort them by hand.",
    topics: ["temperature", "entropy", "thermodynamic-laws"],
    ages: { min: 8, max: 12 },
    minutes: 7,
    levelCount: 8,
    host: "ember",
    theme: "night",
    sprite: "molecules",
    stickers: [
      { id: "first-cake", title: "First Cake", hint: "Win a level", rule: { kind: "levels-won", count: 1 } },
      { id: "critter-wrangler", title: "Critter Wrangler", hint: "Win 4 levels", rule: { kind: "levels-won", count: 4 } },
      { id: "little-demon", title: "Little Demon", hint: "Win every level", rule: { kind: "all-levels" } },
      { id: "no-squish", title: "No Squish", hint: "Get all 24 stars", rule: { kind: "all-stars" } },
    ],
  },
  {
    id: "pumpkin-launcher",
    kind: "arcade",
    title: "Pumpkin Launcher",
    worldId: "mechanics",
    path: "/games/pumpkin-launcher",
    tagline: "Fling pumpkins with a giant trebuchet!",
    summary: "Pick a counterweight and set the release pin to knock over scarecrow forts. The falling weight's energy swings the arm, and the pumpkin flies off along the tangent.",
    topics: ["energy", "rotation", "motion"],
    ages: { min: 7, max: 12 },
    minutes: 8,
    levelCount: 10,
    host: "pip",
    theme: "day",
    sprite: "pumpkin",
    stickers: [
      { id: "first-splat", title: "First Splat", hint: "Win a level", rule: { kind: "levels-won", count: 1 } },
      { id: "siege-engineer", title: "Siege Engineer", hint: "Win 5 levels", rule: { kind: "levels-won", count: 5 } },
      { id: "pumpkin-king", title: "Pumpkin King", hint: "Win every level", rule: { kind: "all-levels" } },
      { id: "perfect-aim", title: "Perfect Aim", hint: "Get all 30 stars", rule: { kind: "all-stars" } },
    ],
  },
  {
    id: "spinning-top-arena",
    kind: "arcade",
    title: "Spinning Top Arena",
    worldId: "mechanics",
    path: "/games/spinning-top-arena",
    tagline: "Design a top that spins the longest!",
    summary: "Choose a rim and a size, pull the cord and outspin your rival. Learn how the cord's work becomes spin, and why friction finally topples every top.",
    topics: ["rotation", "momentum", "friction"],
    ages: { min: 8, max: 12 },
    minutes: 6,
    levelCount: 8,
    host: "pip",
    theme: "night",
    sprite: "top",
    stickers: [
      { id: "first-spin", title: "First Spin", hint: "Win a duel", rule: { kind: "levels-won", count: 1 } },
      { id: "top-designer", title: "Top Designer", hint: "Win 4 duels", rule: { kind: "levels-won", count: 4 } },
      { id: "arena-champion", title: "Arena Champion", hint: "Win every duel", rule: { kind: "all-levels" } },
      { id: "perfect-top", title: "Perfect Top", hint: "Get all 24 stars", rule: { kind: "all-stars" } },
    ],
  },
  {
    id: "sky-crane-stacker",
    kind: "arcade",
    title: "Sky Crane Stacker",
    worldId: "mechanics",
    path: "/games/sky-crane-stacker",
    tagline: "Drop blocks from a swinging crane. Build high!",
    summary: "Let go of each block at the right moment: it keeps moving sideways as it falls. Stack the tallest tower without letting its centre of mass slip past the edge.",
    topics: ["equilibrium", "forces", "motion"],
    ages: { min: 7, max: 12 },
    minutes: 7,
    levelCount: 10,
    host: "pip",
    theme: "day",
    sprite: "crate",
    stickers: [
      { id: "first-floor", title: "First Floor", hint: "Win a level", rule: { kind: "levels-won", count: 1 } },
      { id: "builder", title: "Builder", hint: "Win 5 levels", rule: { kind: "levels-won", count: 5 } },
      { id: "skyscraper", title: "Skyscraper", hint: "Win every level", rule: { kind: "all-levels" } },
      { id: "steady-hands", title: "Steady Hands", hint: "Get all 30 stars", rule: { kind: "all-stars" } },
    ],
  },
  {
    id: "sling-toss",
    kind: "arcade",
    title: "Sling Toss Festival",
    worldId: "mechanics",
    path: "/games/sling-toss",
    tagline: "Whirl, let go, and land it in the basket!",
    summary: "Whirl a beanbag faster and faster, then let go at just the right moment. It flies off along the tangent, because nothing pulls it round any more.",
    topics: ["circular-motion", "velocity", "newtons-laws"],
    ages: { min: 7, max: 12 },
    minutes: 6,
    levelCount: 10,
    host: "pip",
    theme: "day",
    sprite: "beanbag",
    stickers: [
      { id: "first-toss", title: "First Toss", hint: "Win a level", rule: { kind: "levels-won", count: 1 } },
      { id: "fair-favourite", title: "Fair Favourite", hint: "Win 5 levels", rule: { kind: "levels-won", count: 5 } },
      { id: "festival-star", title: "Festival Star", hint: "Win every level", rule: { kind: "all-levels" } },
      { id: "tangent-master", title: "Tangent Master", hint: "Get all 30 stars", rule: { kind: "all-stars" } },
    ],
  },
  {
    id: "pulley-pals",
    kind: "arcade",
    title: "Pulley Pals",
    worldId: "mechanics",
    path: "/games/pulley-pals",
    tagline: "Help Pip lift crates before the battery runs out!",
    summary: "Thread the rope through pulleys so Pip can lift heavy crates. More pulleys mean less force but more rope to pull, and every extra pulley wastes a little energy.",
    topics: ["work-power", "forces"],
    ages: { min: 8, max: 12 },
    minutes: 6,
    levelCount: 8,
    host: "pip",
    theme: "night",
    sprite: "pulley",
    stickers: [
      { id: "first-lift", title: "First Lift", hint: "Win a level", rule: { kind: "levels-won", count: 1 } },
      { id: "warehouse-helper", title: "Warehouse Helper", hint: "Win 4 levels", rule: { kind: "levels-won", count: 4 } },
      { id: "moving-master", title: "Moving Master", hint: "Win every level", rule: { kind: "all-levels" } },
      { id: "no-waste", title: "No Waste", hint: "Get all 24 stars", rule: { kind: "all-stars" } },
    ],
  },
  {
    id: "kingfisher-dive",
    kind: "arcade",
    title: "Kingfisher Dive",
    worldId: "optics",
    path: "/games/kingfisher-dive",
    tagline: "The fish are never quite where they look!",
    summary: "Dive for fish that look shallower than they really are. Learn to aim where the fish is, not where it seems to be: light bends as it leaves the water.",
    topics: ["refraction"],
    ages: { min: 7, max: 12 },
    minutes: 8,
    levelCount: 12,
    host: "ember",
    theme: "day",
    sprite: "kingfisher",
    stickers: [
      { id: "first-catch", title: "First Catch", hint: "Win a level", rule: { kind: "levels-won", count: 1 } },
      { id: "pond-explorer", title: "Pond Explorer", hint: "Win 6 levels", rule: { kind: "levels-won", count: 6 } },
      { id: "master-diver", title: "Master Diver", hint: "Win every level", rule: { kind: "all-levels" } },
      { id: "sharp-eye", title: "Sharp Eye", hint: "Get all 36 stars", rule: { kind: "all-stars" } },
    ],
  },
]);

export function findArcadeGame(id: string): ArcadeCatalogEntry | undefined {
  return ARCADE_GAMES.find((game) => game.id === id);
}
