import type { ChallengeDefinition } from "../../game-engine/progression/challenges";

export const CHALLENGES: readonly ChallengeDefinition[] = Object.freeze([
  {
    id: "tour-of-physics",
    title: "Tour of physics",
    description: "Win every level of any game.",
    requirement: { kind: "any-game" },
    path: "/games",
  },
  {
    id: "sharpshooter",
    title: "Sharpshooter",
    description: "Hit one target with a low shot and a high one in Tank Duel (level 12).",
    // A high score in Projectile Master, which Tank Duel replaced, still counts.
    requirement: { kind: "game-level", gameId: "tank-duel", level: 12, before: { gameId: "projectile-master", minimumScore: 240 } },
    path: "/games/tank-duel",
  },
  {
    id: "perfect-balance",
    title: "Perfect balance",
    description: "Balance two blocks against one on the see-saw in Sky Crane Stacker (level 12).",
    // A high score in Balance Challenge, which Sky Crane Stacker replaced, still counts.
    requirement: { kind: "game-level", gameId: "sky-crane-stacker", level: 12, before: { gameId: "balance-challenge", minimumScore: 240 } },
    path: "/games/sky-crane-stacker",
  },
  {
    id: "safe-circuit",
    title: "Safe circuits",
    description: "Share the load without burning a resistor in Circuit Builder (level 3).",
    // A high score in the round-based version this replaced still counts.
    requirement: { kind: "game-level", gameId: "circuit-builder", level: 3, before: { gameId: "circuit-builder", minimumScore: 240 } },
    path: "/games/circuit-builder",
  },
  {
    id: "beam-engineer",
    title: "Beam engineer",
    description: "Get the squirrels over the river crossing in Treehouse Bridges (level 10).",
    // A high score in Bridge Builder, which Treehouse Bridges replaced, still counts.
    requirement: { kind: "game-level", gameId: "treehouse-bridges", level: 10, before: { gameId: "bridge-builder", minimumScore: 240 } },
    path: "/games/treehouse-bridges",
  },
  {
    id: "field-detective",
    title: "Field detective",
    description: "Solve the mystery charge case in Electric Detective (level 3).",
    // A high score in the round-based version this replaced still counts.
    requirement: { kind: "game-level", gameId: "electric-detective", level: 3, before: { gameId: "electric-detective", minimumScore: 240 } },
    path: "/games/electric-detective",
  },
  {
    id: "light-master",
    title: "Master of light",
    description: "Bend the beam through the glass maze in Laser Heist (level 13).",
    // A high score in Laser Maze, which Laser Heist took in, still counts.
    requirement: { kind: "game-level", gameId: "laser-heist", level: 13, before: { gameId: "laser-maze", minimumScore: 240 } },
    path: "/games/laser-heist",
  },
  {
    id: "lens-maker",
    title: "Lens maker",
    description: "Save a Lens Focal Length run with the sharp image 30 cm behind the lens.",
    // A score earned in Lens Designer, which this experiment replaced, still counts.
    requirement: { kind: "experiment-measurement", experimentId: "lens-focal-length", measurementId: "image", target: 30, tolerance: 1, before: { gameId: "lens-designer", minimumScore: 240 } },
    path: "/experiments/lens-focal-length",
  },
  {
    id: "slush-expert",
    title: "Calorimetry expert",
    description: "Make the perfect slush in Ice Cream Rescue (level 12).",
    requirement: { kind: "game-level", gameId: "ice-cream-rescue", level: 12, before: { gameId: "ice-melting", minimumScore: 240 } },
    path: "/games/ice-cream-rescue",
  },
  {
    id: "cabin-keeper",
    title: "Cabin keeper",
    description: "Keep the cabin comfortable through the first night in Ice Palace Keeper (level 9).",
    requirement: { kind: "game-level", gameId: "ice-palace-keeper", level: 9, before: { gameId: "temperature-control", minimumScore: 240 } },
    path: "/games/ice-palace-keeper",
  },
  {
    id: "orbit-pilot",
    title: "Orbit pilot",
    description: "Put a satellite in a circle round the real Earth in Satellite Juggler (level 11).",
    // A good launch score in the game this took over still counts.
    requirement: { kind: "game-level", gameId: "satellite-juggler", level: 11, before: { gameId: "orbit-simulator", minimumScore: 240 } },
    path: "/games/satellite-juggler",
  },
  {
    id: "soft-landing",
    title: "Soft landing",
    description: "Land on the Moon in Rocket Builder & Launcher (mission 7).",
    // A soft landing made in the game this replaced still counts.
    requirement: { kind: "game-level", gameId: "rocket-builder", level: 7, before: { gameId: "moon-landing", minimumScore: 240 } },
    path: "/games/rocket-builder",
  },
  {
    id: "lab-notes",
    title: "Lab notes",
    description: "Save two experiments in the Experiment Lab.",
    requirement: { kind: "saved-experiments", count: 2 },
    path: "/experiments",
  },
  {
    id: "electron-orbit",
    title: "Orbit radius 25 cm",
    description: "In the Electron Trajectory Lab, achieve an electron orbit radius of 25 cm (± 1 cm) and save the run.",
    requirement: {
      kind: "experiment-measurement",
      experimentId: "electron-trajectory-lab",
      measurementId: "gyroradius",
      target: 0.25,
      tolerance: 0.01,
      parameters: { particle: "electron" },
    },
    path: "/experiments/electron-trajectory",
  },
  {
    id: "perfect-pitch",
    title: "Perfect pitch",
    description: "Tune the guitar string in Bottle Band (level 11).",
    // A high score in Virtual Guitar, which Bottle Band took in, still counts.
    requirement: { kind: "game-level", gameId: "bottle-band", level: 11, before: { gameId: "virtual-guitar", minimumScore: 240 } },
    path: "/games/bottle-band",
  },
  {
    id: "photon-hunter",
    title: "Photon hunter",
    description: "Save a Photoelectric Effect run where electrons leave with 1 eV of energy.",
    requirement: { kind: "experiment-measurement", experimentId: "photoelectric-effect-lab", measurementId: "kinetic", target: 1, tolerance: 0.1, before: { gameId: "photoelectric-lab", minimumScore: 240 } },
    path: "/experiments/photoelectric",
  },
  {
    id: "cargo-captain",
    title: "Cargo captain",
    description: "Find the river barge's maximum cargo capacity: load it to its limit and keep it upright in Pirate Cargo Ship (level 20).",
    // A good score in Ship Designer, which the pirate ship took in, still counts.
    requirement: { kind: "game-level", gameId: "pirate-cargo-ship", level: 20, before: { gameId: "ship-designer", minimumScore: 240 } },
    path: "/games/pirate-cargo-ship",
  },
  {
    id: "decay-detective",
    title: "Decay detective",
    description: "Unmix the two decaying samples in Fossil Detective (level 13).",
    // A good score in Half-Life Challenge, which Fossil Detective took in, still counts.
    requirement: { kind: "game-level", gameId: "fossil-detective", level: 13, before: { gameId: "half-life-challenge", minimumScore: 240 } },
    path: "/games/fossil-detective",
  },
  {
    id: "crash-test",
    title: "Crash-test engineer",
    description: "Pass the head-on collision test in Egg Crash Buddies (level 11).",
    // A good score in Car Safety Engineer, which Egg Crash Buddies took in, still counts.
    requirement: { kind: "game-level", gameId: "egg-crash-buddies", level: 11, before: { gameId: "car-safety-engineer", minimumScore: 240 } },
    path: "/games/egg-crash-buddies",
  },
  {
    id: "deep-thinker",
    title: "Deep thinker",
    description: "Finish three thought experiments, including their harder variations.",
    requirement: { kind: "thought-experiments", count: 3 },
    path: "/thought-experiments",
  },
  {
    id: "arcade-explorer",
    title: "Arcade explorer",
    description: "Win three levels of any game in the Games arcade.",
    requirement: { kind: "arcade-levels", count: 3 },
    path: "/games",
  },
]);
