/**
 * Games merged into a Version 2 game (PRD §5.8, ROADMAP task 278). Stored results are never rewritten: they are
 * immutable and synced. When progress is loaded, a won or skipped level of a merged game is also read as a level of
 * the game that replaced it, and the original stays, so totals and stickers already earned stay earned.
 */
export interface MergedGame {
  readonly title: string;
  /** The game that replaced it. */
  readonly to: string;
  /** Zero-based level of the new game that stands for old level `index`; absent when the old game stored no levels. */
  readonly level?: (index: number) => number;
}

/** The first half of an old game's levels counts as one new level, the rest as another. */
const halves = (first: number, second: number, split = 5) => (index: number) => (index < split ? first : second);
const same = (index: number) => index;

export const MERGED_GAMES: Readonly<Record<string, MergedGame>> = Object.freeze({
  "parachute-designer": { title: "Parachute Designer", to: "rocket-builder" },
  "space-mission": { title: "Space Mission", to: "rocket-builder" },
  "escape-velocity": { title: "Escape Velocity", to: "rocket-builder" },
  "moon-landing": { title: "Moon Landing", to: "rocket-builder" },
  "moon-landing-live": { title: "Moon Landing Live", to: "rocket-builder" },
  "moon-landing-arcade": { title: "Moon Landing", to: "rocket-builder", level: halves(6, 9) },
  "rocket-delivery": { title: "Rocket Delivery", to: "rocket-builder", level: halves(7, 12) },
  "water-rocket-club": { title: "Water Rocket Club", to: "rocket-builder", level: halves(1, 5) },
  "electromagnetic-crane": { title: "Electromagnetic Crane", to: "magnetic-pull" },
  "magnetic-maze": { title: "Magnetic Maze", to: "magnetic-pull" },
  "magnetic-maze-live": { title: "Magnetic Maze Live", to: "magnetic-pull" },
  "magnetic-maze-arcade": { title: "Magnetic Maze", to: "magnetic-pull", level: same },
  "maglev-dash": { title: "Maglev Dash", to: "magnetic-pull", level: halves(5, 9, 4) },
  "magnet-fishing": { title: "Magnet Fishing", to: "magnetic-pull", level: halves(6, 10) },
  "asteroid-mission": { title: "Asteroid Mission", to: "space-duel" },
  "slingshot-probe": { title: "Slingshot Space Probe", to: "space-duel", level: halves(2, 3) },
});

/** Old Physics Worlds addresses of merged games, with the game that replaced each. */
export const MERGED_WORLD_LINKS: readonly (readonly [string, string])[] = Object.freeze(
  (
    [
      ["mechanics", ["parachute-designer", "space-mission"]],
      ["electromagnetism", ["electromagnetic-crane", "magnetic-maze"]],
      ["astronomy", ["escape-velocity", "moon-landing", "asteroid-mission"]],
    ] as const
  ).flatMap(([world, ids]) => ids.flatMap((id) => [id, ...(id === "moon-landing" || id === "magnetic-maze" ? [`${id}/live`] : [])].map((tail) => [`worlds/${world}/${tail}`, MERGED_GAMES[id]!.to] as const))),
);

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
