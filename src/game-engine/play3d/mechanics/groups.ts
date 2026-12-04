/**
 * The inventory entries still to be reworked, grouped by the mechanic each needs (ROADMAP task 277): rebuilt games
 * under their own id, merged games under the id that brings the new levels. Mirrored in docs/GAME_INVENTORY.md; a test
 * keeps the two and the inventory in step. Nothing in the app imports this list.
 *
 * "stage" is for games whose arcade rules already work on a flat stage (`../stageRules.ts`). The other seven are the
 * modules beside this file, drawn by `../three/mechanics.ts`.
 */
export type Mechanic = "stage" | "launch" | "steer" | "build" | "circuit" | "lightPath" | "sorting" | "mystery";

export const MECHANIC_GROUPS: Readonly<Record<Mechanic, readonly string[]>> = Object.freeze({
  stage: [
    "spark-soccer", "kingfisher-dive", "stage-light-show", "star-spotter", "kaleidoscope-studio", "popcorn-party",
    "ice-palace-keeper", "molecule-mosh-pit", "satellite-juggler", "eclipse-chaser", "star-garden", "black-hole-courier",
    "opera-glass-smash", "monster-hush", "whale-post", "ghost-hide-and-seek", "double-slit-paintball", "particle-zoo",
    "splash-fountain-park", "kite-festival", "potion-racers", "radiation-goalie", "egg-crash-buddies", "sensor-spy-robot",
    "treehouse-bridges",
    "temperature-control", "temperature-control-arcade", "entropy-shuffle", "black-hole-explorer", "orbit-simulator",
    "resonance-swing", "resonance-swing-arcade", "wave-or-particle", "water-pressure", "honey-drop-race", "car-safety-engineer",
  ],
  launch: ["basketball-challenge", "basketball-challenge-arcade", "tennis-physics", "water-balloon-fight", "paper-plane-contest", "projectile-master", "projectile-master-arcade", "cart-collider"],
  steer: [
    "space-hockey", "flight-simulator", "submarine-explorer", "hot-air-balloon-race", "skate-park", "bike-downhill",
    "surf-the-wave", "doppler-chase", "bat-night-hunt", "ghost-particle-maze", "reactor-operator", "reactor-operator-arcade",
    "balloon-static-party", "ice-puck-pilot", "sled-slope", "bicycle-physics", "power-plant",
  ],
  build: [
    "roller-coaster", "rolling-race", "domino-rally", "solar-system-builder", "penguin-igloo", "ice-cream-rescue",
    "pirate-cargo-ship", "pipe-puzzle", "atom-builder", "atom-builder-arcade", "planet-bakery", "solar-power-plant",
    "star-furnace", "bottle-band", "balance-challenge", "bridge-builder", "microscope-builder", "solar-cooker",
    "ice-melting", "planet-designer", "virtual-guitar", "ship-designer", "ship-designer-arcade", "fusion-simulator",
    "nuclear-puzzle", "amusement-park-physics",
  ],
  circuit: ["circuit-builder", "light-up-the-city"],
  lightPath: ["laser-heist", "rainbow-painter", "shadow-puppets", "mirror-illusions", "rainbow-creator", "laser-maze", "laser-maze-arcade"],
  sorting: ["isotope-puzzle", "atom-disco", "star-classifier", "particle-detective", "floating-challenge", "isotope-explorer"],
  mystery: ["electric-detective", "material-detective", "fossil-detective", "echo-explorer", "quantum-puzzle", "energy-detective", "half-life-challenge", "smartphone-detective"],
});
