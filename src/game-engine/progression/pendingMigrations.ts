import type { MergedGame } from "./mergedGames";
import { MIGRATIONS, type Migrations } from "./migration";

/**
 * The rest of the migration table (ROADMAP task 278): what happens to each id of docs/GAME_INVENTORY.md that has not
 * been replaced yet. Nothing in the app imports this file, so it changes nothing and costs no download. When a
 * replacement ships, move its entries into `mergedGames.ts` (rebuilt round games: into `MIGRATIONS.rebuilt`); results,
 * sessions and old addresses then follow, and tests/game-engine/migration.test.ts says what else needs attention.
 */

/** An arcade game's ten levels become the first ten levels of the game that takes it in, in order. */
const sameLevel = (index: number) => index;

export const PENDING_MERGES: Readonly<Record<string, MergedGame>> = Object.freeze({
  // Round-based games of the Physics Worlds: whole-game results, kept as they are.
  "projectile-master": { title: "Projectile Master", to: "tank-duel", world: "mechanics", live: true },
  "balance-challenge": { title: "Balance Challenge", to: "sky-crane-stacker", world: "mechanics" },
  "bridge-builder": { title: "Bridge Builder", to: "treehouse-bridges", world: "mechanics" },
  "ice-puck-pilot": { title: "Ice Puck Pilot", to: "space-hockey", world: "mechanics" },
  "sled-slope": { title: "Sled Slope", to: "bike-downhill", world: "mechanics" },
  "cart-collider": { title: "Cart Collider", to: "snooker", world: "mechanics" },
  "power-plant": { title: "Power Plant", to: "dynamo-disco", world: "electromagnetism" },
  "microscope-builder": { title: "Microscope Builder", to: "star-spotter", world: "optics" },
  "mirror-illusions": { title: "Mirror Illusions", to: "kaleidoscope-studio", world: "optics" },
  "rainbow-creator": { title: "Rainbow Creator", to: "rainbow-painter", world: "optics" },
  "laser-maze": { title: "Laser Maze", to: "laser-heist", world: "optics", live: true },
  "solar-cooker": { title: "Solar Cooker", to: "penguin-igloo", world: "thermodynamics" },
  "ice-melting": { title: "Ice Melting Challenge", to: "ice-cream-rescue", world: "thermodynamics" },
  "temperature-control": { title: "Temperature Control", to: "ice-palace-keeper", world: "thermodynamics", live: true },
  "entropy-shuffle": { title: "Entropy Shuffle", to: "molecule-mosh-pit", world: "thermodynamics" },
  "black-hole-explorer": { title: "Black Hole Explorer", to: "black-hole-courier", world: "astronomy" },
  "planet-designer": { title: "Planet Designer", to: "planet-bakery", world: "astronomy" },
  "orbit-simulator": { title: "Orbit Simulator", to: "satellite-juggler", world: "astronomy" },
  "star-classifier": { title: "Star Classifier", to: "star-garden", world: "astronomy" },
  "echo-explorer": { title: "Echo Explorer", to: "bat-night-hunt", world: "waves" },
  "virtual-guitar": { title: "Virtual Guitar", to: "bottle-band", world: "waves" },
  "resonance-swing": { title: "Resonance Swing", to: "opera-glass-smash", world: "waves", live: true },
  "quantum-puzzle": { title: "Quantum Puzzle", to: "ghost-hide-and-seek", world: "modern-physics" },
  "wave-or-particle": { title: "Wave or Particle?", to: "double-slit-paintball", world: "modern-physics" },
  "particle-detective": { title: "Particle Detective", to: "particle-zoo", world: "modern-physics" },
  "floating-challenge": { title: "Floating Challenge", to: "pirate-cargo-ship", world: "fluids" },
  "water-pressure": { title: "Water Pressure", to: "splash-fountain-park", world: "fluids" },
  "ship-designer": { title: "Ship Designer", to: "pirate-cargo-ship", world: "fluids", live: true },
  "honey-drop-race": { title: "Honey Drop Race", to: "potion-racers", world: "fluids" },
  "isotope-explorer": { title: "Isotope Explorer", to: "isotope-puzzle", world: "nuclear" },
  "energy-detective": { title: "Energy Detective", to: "mass-magic-market", world: "nuclear" },
  "fusion-simulator": { title: "Fusion Simulator", to: "star-furnace", world: "nuclear" },
  "half-life-challenge": { title: "Half-Life Challenge", to: "fossil-detective", world: "nuclear" },
  "nuclear-puzzle": { title: "Nuclear Puzzle", to: "isotope-puzzle", world: "nuclear" },
  "amusement-park-physics": { title: "Amusement Park Physics", to: "roller-coaster", world: "everyday" },
  "smartphone-detective": { title: "Smartphone Detective", to: "sensor-spy-robot", world: "everyday" },
  "car-safety-engineer": { title: "Car Safety Engineer", to: "egg-crash-buddies", world: "everyday" },
  "bicycle-physics": { title: "Bicycle Physics", to: "bike-downhill", world: "everyday" },
  // Their real-time versions, which saved results under ids of their own.
  "projectile-master-live": { title: "Projectile Master Live", to: "tank-duel" },
  "laser-maze-live": { title: "Laser Maze Live", to: "laser-heist" },
  "temperature-control-live": { title: "Temperature Control Live", to: "ice-palace-keeper" },
  "resonance-swing-live": { title: "Resonance Swing Live", to: "opera-glass-smash" },
  "ship-designer-live": { title: "Ship Designer Live", to: "pirate-cargo-ship" },
  "atom-builder-live": { title: "Atom Builder Live", to: "atom-builder" },
  "reactor-operator-live": { title: "Reactor Operator Live", to: "reactor-operator" },
  "basketball-challenge-live": { title: "Basketball Challenge Live", to: "basketball-challenge" },
  // Arcade versions, which saved a result for every level.
  "projectile-master-arcade": { title: "Projectile Master", to: "tank-duel", level: sameLevel },
  "laser-maze-arcade": { title: "Laser Maze", to: "laser-heist", level: sameLevel },
  "temperature-control-arcade": { title: "Temperature Control", to: "ice-palace-keeper", level: sameLevel },
  "resonance-swing-arcade": { title: "Resonance Swing", to: "opera-glass-smash", level: sameLevel },
  "atom-builder-arcade": { title: "Atom Builder", to: "atom-builder", level: sameLevel },
  "ship-designer-arcade": { title: "Ship Designer", to: "pirate-cargo-ship", level: sameLevel },
  "reactor-operator-arcade": { title: "Reactor Operator", to: "reactor-operator", level: sameLevel },
  "basketball-challenge-arcade": { title: "Basketball Challenge", to: "basketball-challenge", level: sameLevel },
});

export const PENDING_REBUILDS: Migrations["rebuilt"] = Object.freeze({
  "roller-coaster": { world: "mechanics" },
  "rolling-race": { world: "mechanics" },
  "circuit-builder": { world: "electromagnetism" },
  "electric-detective": { world: "electromagnetism" },
  "material-detective": { world: "thermodynamics" },
  "solar-system-builder": { world: "astronomy" },
  "doppler-chase": { world: "waves" },
  "atom-builder": { world: "modern-physics", live: true },
  "pipe-puzzle": { world: "fluids" },
  "flight-simulator": { world: "fluids" },
  "reactor-operator": { world: "nuclear", live: true },
  "tennis-physics": { world: "everyday" },
  "basketball-challenge": { world: "everyday", live: true },
});

/** The table as it will read once the whole inventory has been applied. */
export const PLANNED_MIGRATIONS: Migrations = Object.freeze({
  ...MIGRATIONS,
  merged: Object.freeze({ ...MIGRATIONS.merged, ...PENDING_MERGES }),
  rebuilt: Object.freeze({ ...MIGRATIONS.rebuilt, ...PENDING_REBUILDS }),
});
