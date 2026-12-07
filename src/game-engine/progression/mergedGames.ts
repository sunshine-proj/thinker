/**
 * The ids of games that have been replaced (PRD §5.8, ROADMAP task 278): the shipped half of the migration table. The
 * rules that apply it are in `migration.ts`; entries still waiting for their replacement are in `pendingMigrations.ts`,
 * which the app does not import. This file is part of the first visit, so it holds data only.
 */
export interface MergedGame {
  readonly title: string;
  /** The game that replaced it. */
  readonly to: string;
  /** Zero-based level of the new game that stands for old level `index`; absent when the old game stored no levels. */
  readonly level?: (index: number) => number;
  /** The Physics World that listed the old game, when its old addresses there must forward. */
  readonly world?: string;
  /** The old game also had a real-time page at `<address>/live`. */
  readonly live?: true;
}

/** Games replaced by a rebuilt version with the same first levels: old id → new id. */
export const REPLACED_GAMES: Readonly<Record<string, string>> = Object.freeze({ "mini-golf-planet": "mini-golf" });

/** The first half of an old game's levels counts as one new level, the rest as another. */
const halves = (first: number, second: number, split = 5) => (index: number) => (index < split ? first : second);
const same = (index: number) => index;

/** An arcade game's ten levels become the first ten levels of the game that takes it in, in order. */
const sameLevel = (index: number) => index;

export const MERGED_GAMES: Readonly<Record<string, MergedGame>> = Object.freeze({
  "parachute-designer": { title: "Parachute Designer", to: "rocket-builder", world: "mechanics" },
  "space-mission": { title: "Space Mission", to: "rocket-builder", world: "mechanics" },
  "escape-velocity": { title: "Escape Velocity", to: "rocket-builder", world: "astronomy" },
  "moon-landing": { title: "Moon Landing", to: "rocket-builder", world: "astronomy", live: true },
  "moon-landing-live": { title: "Moon Landing Live", to: "rocket-builder" },
  "moon-landing-arcade": { title: "Moon Landing", to: "rocket-builder", level: halves(6, 9) },
  "rocket-delivery": { title: "Rocket Delivery", to: "rocket-builder", level: halves(7, 12) },
  "water-rocket-club": { title: "Water Rocket Club", to: "rocket-builder", level: halves(1, 5) },
  "electromagnetic-crane": { title: "Electromagnetic Crane", to: "magnetic-pull", world: "electromagnetism" },
  "magnetic-maze": { title: "Magnetic Maze", to: "magnetic-pull", world: "electromagnetism", live: true },
  "magnetic-maze-live": { title: "Magnetic Maze Live", to: "magnetic-pull" },
  "magnetic-maze-arcade": { title: "Magnetic Maze", to: "magnetic-pull", level: same },
  "maglev-dash": { title: "Maglev Dash", to: "magnetic-pull", level: halves(5, 9, 4) },
  "magnet-fishing": { title: "Magnet Fishing", to: "magnetic-pull", level: halves(6, 10) },
  "black-hole-explorer": { title: "Black Hole Explorer", to: "black-hole-courier", world: "astronomy" },
  "planet-designer": { title: "Planet Designer", to: "planet-bakery", world: "astronomy" },
  "orbit-simulator": { title: "Orbit Simulator", to: "satellite-juggler", world: "astronomy" },
  "star-classifier": { title: "Star Classifier", to: "star-garden", world: "astronomy" },
  "asteroid-mission": { title: "Asteroid Mission", to: "space-duel", world: "astronomy" },
  "cart-collider": { title: "Cart Collider", to: "snooker", world: "mechanics" },
  "projectile-master": { title: "Projectile Master", to: "tank-duel", world: "mechanics", live: true },
  "projectile-master-live": { title: "Projectile Master Live", to: "tank-duel" },
  "projectile-master-arcade": { title: "Projectile Master", to: "tank-duel", level: same },
  "balance-challenge": { title: "Balance Challenge", to: "sky-crane-stacker", world: "mechanics" },
  "bridge-builder": { title: "Bridge Builder", to: "treehouse-bridges", world: "mechanics" },
  "ice-puck-pilot": { title: "Ice Puck Pilot", to: "space-hockey", world: "mechanics" },
  "sled-slope": { title: "Sled Slope", to: "bike-downhill", world: "mechanics" },
  "power-plant": { title: "Power Plant", to: "dynamo-disco", world: "electromagnetism" },
  "solar-cooker": { title: "Solar Cooker", to: "penguin-igloo", world: "thermodynamics" },
  "ice-melting": { title: "Ice Melting Challenge", to: "ice-cream-rescue", world: "thermodynamics" },
  "temperature-control": { title: "Temperature Control", to: "ice-palace-keeper", world: "thermodynamics", live: true },
  "temperature-control-live": { title: "Temperature Control Live", to: "ice-palace-keeper" },
  // Its ten nights follow the palace's eight days.
  "temperature-control-arcade": { title: "Temperature Control", to: "ice-palace-keeper", level: (index) => 8 + index },
  "entropy-shuffle": { title: "Entropy Shuffle", to: "molecule-mosh-pit", world: "thermodynamics" },
  "echo-explorer": { title: "Echo Explorer", to: "bat-night-hunt", world: "waves" },
  "virtual-guitar": { title: "Virtual Guitar", to: "bottle-band", world: "waves" },
  "resonance-swing": { title: "Resonance Swing", to: "opera-glass-smash", world: "waves", live: true },
  "resonance-swing-live": { title: "Resonance Swing Live", to: "opera-glass-smash" },
  // Its ten swings follow the opera's ten glasses.
  "resonance-swing-arcade": { title: "Resonance Swing", to: "opera-glass-smash", level: (index) => 10 + index },
  "slingshot-probe": { title: "Slingshot Space Probe", to: "space-duel", level: halves(2, 3) },
  "microscope-builder": { title: "Microscope Builder", to: "star-spotter", world: "optics" },
  "mirror-illusions": { title: "Mirror Illusions", to: "kaleidoscope-studio", world: "optics" },
  "rainbow-creator": { title: "Rainbow Creator", to: "rainbow-painter", world: "optics" },
  "laser-maze": { title: "Laser Maze", to: "laser-heist", world: "optics", live: true },
  "laser-maze-live": { title: "Laser Maze Live", to: "laser-heist" },
  // Its ten mazes follow the heist's ten vaults.
  "laser-maze-arcade": { title: "Laser Maze", to: "laser-heist", level: (index) => 10 + index },
  // Modern Physics (ROADMAP tasks 304–306).
  "quantum-puzzle": { title: "Quantum Puzzle", to: "ghost-hide-and-seek", world: "modern-physics" },
  "wave-or-particle": { title: "Wave or Particle?", to: "double-slit-paintball", world: "modern-physics" },
  "particle-detective": { title: "Particle Detective", to: "particle-zoo", world: "modern-physics" },
  "atom-builder-live": { title: "Atom Builder Live", to: "atom-builder" },
  "atom-builder-arcade": { title: "Atom Builder", to: "atom-builder", level: same },
  // Fluid Mechanics (ROADMAP tasks 308–310).
  "floating-challenge": { title: "Floating Challenge", to: "pirate-cargo-ship", world: "fluids" },
  "water-pressure": { title: "Water Pressure", to: "splash-fountain-park", world: "fluids" },
  "honey-drop-race": { title: "Honey Drop Race", to: "potion-racers", world: "fluids" },
  "ship-designer": { title: "Ship Designer", to: "pirate-cargo-ship", world: "fluids", live: true },
  "ship-designer-live": { title: "Ship Designer Live", to: "pirate-cargo-ship" },
  // Its ten barge loads follow the pirate ship's ten voyages.
  "ship-designer-arcade": { title: "Ship Designer", to: "pirate-cargo-ship", level: (index) => 10 + index },
  // Nuclear Physics (ROADMAP Phase 14.10).
  "isotope-explorer": { title: "Isotope Explorer", to: "isotope-puzzle", world: "nuclear" },
  "energy-detective": { title: "Energy Detective", to: "mass-magic-market", world: "nuclear" },
  "fusion-simulator": { title: "Fusion Simulator", to: "star-furnace", world: "nuclear" },
  "half-life-challenge": { title: "Half-Life Challenge", to: "fossil-detective", world: "nuclear" },
  "nuclear-puzzle": { title: "Nuclear Puzzle", to: "isotope-puzzle", world: "nuclear" },
  "reactor-operator-live": { title: "Reactor Operator Live", to: "reactor-operator" },
  "reactor-operator-arcade": { title: "Reactor Operator", to: "reactor-operator", level: sameLevel },
  "amusement-park-physics": { title: "Amusement Park Physics", to: "roller-coaster", world: "everyday" },
  "smartphone-detective": { title: "Smartphone Detective", to: "sensor-spy-robot", world: "everyday" },
  "car-safety-engineer": { title: "Car Safety Engineer", to: "egg-crash-buddies", world: "everyday" },
  "bicycle-physics": { title: "Bicycle Physics", to: "bike-downhill", world: "everyday" },
  "basketball-challenge-live": { title: "Basketball Challenge Live", to: "basketball-challenge" },
  "basketball-challenge-arcade": { title: "Basketball Challenge", to: "basketball-challenge", level: sameLevel },
});

/**
 * Calculation-centred games that became Experiment Lab experiments (ROADMAP task 279), where precise numbers are
 * the point. Their stored results are kept; old names and addresses lead to the experiment.
 */
export const CONVERTED_GAMES: Readonly<Record<string, { readonly title: string; readonly world: string; readonly lab: string }>> = Object.freeze({
  "race-simulator": { title: "Race Simulator", world: "mechanics", lab: "motion-graphs" },
  "elevator-engineer": { title: "Elevator Engineer", world: "mechanics", lab: "work-power" },
  "particle-accelerator": { title: "Particle Accelerator Laboratory", world: "electromagnetism", lab: "particle-accelerator" },
  "vision-simulator": { title: "Vision Simulator", world: "optics", lab: "vision" },
  "soap-bubble-colours": { title: "Soap Bubble Colours", world: "optics", lab: "thin-film" },
  "diffraction-detective": { title: "Diffraction Detective", world: "optics", lab: "diffraction" },
  "refrigerator-engineer": { title: "Refrigerator Engineer", world: "thermodynamics", lab: "heat-pump" },
  "steam-engine": { title: "Steam Engine", world: "thermodynamics", lab: "heat-engine" },
  "railway-gap-engineer": { title: "Railway Gap Engineer", world: "thermodynamics", lab: "thermal-expansion" },
  "lightspeed-voyager": { title: "Lightspeed Voyager", world: "astronomy", lab: "relativity" },
  "sound-creator": { title: "Sound Creator", world: "waves", lab: "sound-synthesis" },
  "wave-simulator": { title: "Wave Simulator", world: "waves", lab: "string-wave" },
  "frequency-detective": { title: "Frequency Detective", world: "waves", lab: "spectrum" },
  "photoelectric-lab": { title: "Photoelectric Lab", world: "modern-physics", lab: "photoelectric" },
  "radioactive-countdown": { title: "Radioactive Countdown", world: "modern-physics", lab: "half-life" },
  "quantum-tunnel": { title: "Quantum Tunnel", world: "modern-physics", lab: "tunnelling" },
  "dam-engineer": { title: "Dam Engineer", world: "fluids", lab: "dam" },
  "kitchen-scientist": { title: "Kitchen Scientist", world: "everyday", lab: "kitchen-heat" },
  "lens-designer": { title: "Lens Designer", world: "optics", lab: "lens-focal-length" },
  "wave-interference": { title: "Wave Interference", world: "waves", lab: "wave-interference" },
});
