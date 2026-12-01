/**
 * Titles of the Games arcade games, for lists of results (Home, Profile). Kept tiny on
 * purpose: this file is part of every first visit, while the full arcade catalog
 * (`arcadeCatalog.ts`) loads only with the pages that need it. A test checks the two agree.
 */
export const ARCADE_TITLES: Readonly<Record<string, string>> = Object.freeze({
  "pumpkin-launcher": "Pumpkin Launcher",
  "spinning-top-arena": "Spinning Top Arena",
  "sky-crane-stacker": "Sky Crane Stacker",
  "sling-toss": "Sling Toss Festival",
  "pulley-pals": "Pulley Pals",
  "kingfisher-dive": "Kingfisher Dive",
  "maglev-dash": "Maglev Dash",
  "dynamo-disco": "Dynamo Disco",
  "spark-soccer": "Spark Soccer",
  "aurora-guardians": "Aurora Guardians",
  "popcorn-party": "Popcorn Party",
  "ice-palace-keeper": "Ice Palace Keeper",
  "molecule-mosh-pit": "Molecule Mosh Pit",
  "stage-light-show": "Stage Light Show",
  "star-spotter": "Star Spotter Telescope",
  "kaleidoscope-studio": "Kaleidoscope Studio",
  "opera-glass-smash": "Opera Glass Smash",
  "monster-hush": "Monster Hush",
  "whale-post": "Whale Post",
  "pendulum-wave-show": "Pendulum Wave Show",
  "satellite-juggler": "Satellite Juggler",
  "eclipse-chaser": "Eclipse Chaser",
  "star-garden": "Star Garden",
  "black-hole-courier": "Black Hole Courier",
  "ghost-hide-and-seek": "Ghost Hide-and-Seek",
  "double-slit-paintball": "Double-Slit Paintball",
  "particle-zoo": "Particle Zoo",
});
