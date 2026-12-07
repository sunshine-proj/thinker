# Physics Playground — Coding Agent Instructions

## 1. Project Overview

You are developing Physics Playground, an interactive Progressive Web Application (PWA) that teaches physics through modern, mobile-style 3D games, challenges, theoretical experiments, and interactive simulations.

The application's core philosophy is:

> Learn physics by playing, experimenting, building, and discovering.

This is not a traditional educational website. The actual laws of physics must drive the gameplay.

Users should be able to:

- Play 3D physics games controlled by touch, mouse or keyboard.
- Conduct virtual scientific experiments.
- Set exact physical parameters in the Experiment Lab.
- Observe real-time simulation results.
- Solve scientific challenges.
- Learn theoretical concepts through experimentation.
- Track their learning progress.
- Use the application offline.

## 2. Development Principles

- Scientific accuracy comes before visual effects.
- Reusability comes before duplicated implementations.
- Every game should have a clear educational objective.
- Simulations should use mathematically correct physical models.
- UI must be responsive and mobile-first.
- Offline functionality is a core requirement.
- Keep physics calculations separate from UI components.
- Use TypeScript strictly.
- Prefer small, independently testable modules.
- Every interactive control must have a functional purpose.
- Excellent user experience is a requirement, not polish added later.
- Games never require typed physics values or physics parameter sliders; that input belongs only to experiments.

Never implement visual-only simulations that present physically incorrect behavior as scientifically accurate.

If a simulation uses simplifications, document them clearly.

## 3. Technology Stack

### Frontend

- React
- TypeScript
- Vite
- React Router
- Tailwind CSS
- PWA
- `vite-plugin-pwa`
- Workbox
- IndexedDB
- Service Workers

### Graphics and Simulations

- HTML Canvas
- SVG
- Three.js for 3D games and for simulations that need 3D
- Phaser for game-oriented 2D experiences when useful
- Matter.js for suitable rigid-body simulations

Use custom mathematical physics models when they provide better scientific control than general-purpose physics libraries.

### State Management

- Zustand

### Backend

- Supabase
- PostgreSQL
- Supabase Authentication

### Testing

- Vitest
- React Testing Library
- Playwright

Use the latest mutually compatible stable versions when initializing the project. Pin dependencies and avoid unnecessary packages.

### Stack decisions (recorded in Phase 8, task 128)

- **Styling: plain CSS, not Tailwind.** All styles live in `src/styles.css` with shared tokens on `:root`. The automated contrast, touch-target and responsive checks in `tests/quality/css.test.ts` read that one stylesheet, and the whole stylesheet is about 11 kB gzip. Adopting Tailwind would mean rewriting every component's markup for no gain in accessibility or size. Revisit only if the stylesheet becomes hard to maintain.
- **Graphics: Three.js for games, Canvas and SVG for experiments** (changed 2026-12-03, PRD 2.0, replacing the Phase 8 "not Three.js" decision). Games must be modern 3D games, so they share a Three.js engine chunk that is loaded only when a game opens and never on the first visit (budgets in PRD §5.9). Experiments and diagrams stay in 2D wherever that explains the physics better. Three.js is used through the shared 3D game shell (`src/game-engine/play3d`): rules and physics stay free of Three.js so levels play headlessly, and only `play3d/three` and each game's `scene.ts` import it (a test enforces this). The six flagship games (Mini Golf, Snooker, Tank Duel, Rocket Builder & Launcher, Magnetic Pull and Space Duel) and seventy-four rebuilt games (Atom Builder, Atom Disco, Ghost Particle Maze, Solar Power Plant, Ghost Hide-and-Seek, Double-Slit Paintball, Particle Zoo, Opera Glass Smash, Monster Hush, Whale Post, Bottle Band, Bat Night Hunt, Surf the Wave, Doppler Chase, Pumpkin Launcher, Spinning Top Arena, Sky Crane Stacker, Sling Toss Festival, Pulley Pals, Dynamo Disco, Aurora Guardians, Chain Reaction Pinball, Mass Magic Market, Pendulum Wave Show, Treehouse Bridges, Space Hockey, Domino Rally, Roller Coaster Engineer, Rolling Race, Bike Downhill Race, Spark Soccer, Light Up the City, Balloon Static Party, Electric Detective, Circuit Builder, Popcorn Party, Ice Palace Keeper, Molecule Mosh Pit, Ice Cream Rescue, Hot Air Balloon Race, Penguin Igloo Builder, Material Detective, Kingfisher Dive, Stage Light Show, Star Spotter Telescope, Kaleidoscope Studio, Laser Heist, Rainbow Painter, Shadow Puppet Theatre, Satellite Juggler, Eclipse Chaser, Star Garden, Black Hole Courier, Planet Bakery, Solar System Builder, Pirate Cargo Ship, Submarine Explorer, Paper Plane Contest, Splash Fountain Park, Kite Festival, Potion Racers, Flight Simulator, Pipe Puzzle, Isotope Puzzle, Fossil Detective, Star Furnace, Reactor Operator, Radiation Goalie, Skate Park, Water Balloon Fight, Basketball Challenge, Tennis Physics, Egg Crash Buddies and Sensor Spy Robot) are in 3D. Every game is now 3D; the old 2D frameworks run no game and stay until ROADMAP task 320 removes them. Rebuilt arcade games whose rules work on a flat stage use `play3d/stageRules.ts` and `play3d/three/plane.ts`.
- **Phaser and Matter.js are not used.** Real-time games run on the project's own `SimulationEngine` with tested physics step functions (`src/game-engine/play3d`), which gives better scientific control (AGENTS §3). The 3D renderer only draws the state those models produce.
- **Supabase without a client library.** Sync talks to Supabase's documented REST endpoints with `fetch` (`src/services/sync/supabaseAdapter.ts`), so no SDK is added to the bundle. It is active only when `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are set; the schema is in `supabase/migrations/`.
- **Linting: oxlint** (see the README), because typescript-eslint does not support TypeScript 7 yet.

## 4. Recommended Project Structure

Maintain a modular architecture:

```text
src/
  app/
    App.tsx
    router.tsx
    providers/

  components/
    common/
    layout/
    navigation/
    feedback/

  features/
    home/
    physics-worlds/
    games/
    experiments/
    challenges/
    thought-experiments/
    knowledge-base/
    achievements/
    profile/

  physics/
    core/
      Vector2.ts
      Vector3.ts
      constants.ts
      units.ts

    mechanics/
    electromagnetism/
    thermodynamics/
    optics/
    waves/
    astronomy/
    quantum/
    fluids/
    nuclear/

  simulation/
    engine/
    renderer/
    interactions/
    measurements/

  game-engine/
    core/
    scoring/
    progression/
    objectives/

  data/
    games/
    experiments/
    challenges/

  hooks/
  services/
  store/
  types/
  utils/

public/
  icons/
  images/
  sounds/

tests/
```

Keep the architecture flexible. Introduce additional folders only when justified.

## 5. Physics Engine Rules

Physics calculations must not be embedded directly into React components.

Each physics model should be independently executable and testable.

For every model:

- Define its inputs.
- Define its outputs.
- Specify units.
- Document assumptions.
- Validate numerical boundaries.
- Handle invalid inputs.
- Add unit tests.
- Document limitations.

Use SI units internally.

Avoid unexplained numerical constants. Define physical constants in a centralized location.

Important constants include:

- Speed of light.
- Gravitational acceleration.
- Electron mass.
- Electron charge.
- Proton mass.
- Boltzmann constant.
- Planck constant.
- Elementary charge.

## 6. Simulation Architecture

Every simulation should support, where appropriate:

- Start.
- Pause.
- Resume.
- Reset.
- Change parameters.
- Real-time visualization.
- Measurement.
- Results.
- Educational explanation.

Separate:

- Physics calculations.
- Simulation state.
- Rendering.
- User interaction.
- Educational content.

Use a controlled simulation time step.

Avoid tying physics calculations directly to the browser's rendering frequency.

For simulations requiring numerical integration, choose an appropriate method and validate its accuracy.

Use `requestAnimationFrame` for visual rendering.

Clean up animation frames, timers, and event listeners when components unmount.

## 7. Game Development Rules

Each game should have a consistent structure:

- Game metadata.
- Educational objectives.
- Required physics concepts.
- Initial conditions.
- Player controls.
- Game rules.
- Success conditions.
- Failure conditions.
- Scoring.
- Hints.
- Scientific explanation.
- Difficulty levels.

Games are modern 3D mobile-style games (PRD §5):

- Parameters are set by direct manipulation in the scene (drag, swipe, aim, hold, build). No number fields, typed predictions or physics parameter sliders; live values may be shown read-only.
- Outcomes come from tested models in `src/physics`; rendering, camera and effects never decide a result.
- Build scene, camera, input, audio, effects and quality levels once in a shared 3D game shell.
- Use popular games as references for genre and quality only; all names, art, sound and levels are original.
- When reworking an existing game, keep the old one until the replacement ships and preserve saved progress and links (PRD §5.8).

Create reusable game components and mechanics.

Do not create separate implementations of identical mechanics for different physics topics.

## 8. Educational Requirements

Every game must teach something measurable.

Include:

- Short introduction.
- Learning objectives.
- Relevant formulas.
- Interactive experiment.
- Results.
- Explanation.
- Optional advanced challenge.

Encourage experimentation rather than immediately revealing answers.

Where possible, ask users to predict the outcome before running a simulation. In games the prediction is optional and made visually (tap a spot, pick a picture); in experiments it may be numeric.

In games, formulas and explanations are optional to open and must not stand between the player and the action.

## 9. UI/UX Requirements

Design should feel like a modern scientific playground.

### Visual Direction

- Modern.
- Clean.
- Interactive.
- Colorful but not childish.
- Scientific.
- Visually rich.
- Responsive.

### Important UX Requirements

- Mobile-first.
- Touch-friendly controls.
- Accessible contrast.
- Keyboard accessibility.
- Clear navigation.
- Responsive simulation canvases.
- Readable formulas.
- Consistent visual language.

Avoid overcrowded interfaces.

### Game Experience

- One tap to open, one more to play; instant retry.
- Controls taught by doing, within thumb reach, with feedback within 100 ms.
- Game feel: purposeful camera, animation, sound, vibration where supported, celebrations.
- No advertisements, purchases, loot boxes or pressure timers.

The full requirements are in PRD §5.4.

## 10. PWA Requirements

The application must:

- Be installable.
- Support offline navigation.
- Cache essential assets.
- Cache available educational content.
- Store progress locally.
- Recover gracefully after connection loss.
- Synchronize progress when connectivity returns.

Do not require an internet connection to run previously downloaded games and experiments.

Use IndexedDB for persistent offline data.

## 11. Performance

Physics simulations should remain responsive on ordinary mobile devices.

Requirements:

- Avoid unnecessary React re-renders.
- Keep animation calculations outside React rendering.
- Use efficient Canvas rendering.
- Avoid unnecessarily expensive 3D effects; offer automatic and manual graphics quality levels.
- Dispose of Three.js geometries, materials, textures and renderers when a game closes.
- Keep the 3D engine out of the first-visit bundle and meet the budgets in PRD §5.9.
- Optimize large simulation datasets.
- Provide reduced-motion alternatives.
- Limit simulation complexity on low-powered devices.

## 12. Testing Requirements

Every new feature must include appropriate tests.

### Physics

- Formula validation.
- Unit validation.
- Boundary conditions.
- Numerical accuracy.

### Games

- Game state transitions.
- Objectives.
- Scoring.
- Success/failure conditions.
- Every level winnable and playable by keyboard alone.
- No typed physics input or parameter sliders.
- Frame rate, load time and download budgets.

### UI

- Component behavior.
- Accessibility.
- Responsive behavior.

### PWA

- Offline navigation.
- Local persistence.
- Data synchronization.

Never consider a feature complete merely because it renders correctly.

## 13. Development Workflow

Before implementing a feature:

1. Read this file.
2. Read `PRD.md`.
3. Read `SKILLS.md`.
4. Inspect existing architecture.
5. Identify reusable components.
6. Define implementation scope.
7. Implement the feature.
8. Add tests.
9. Run type checking.
10. Run linting.
11. Run relevant tests.
12. Update documentation.

Do not introduce architectural changes without a clear reason.

Do not silently replace existing technologies.

Do not remove working functionality while implementing unrelated features.

## 14. Definition of Done

A feature is complete when:

- It meets the acceptance criteria.
- Its physics is scientifically justified.
- Its calculations are tested.
- Its UI works on mobile and desktop.
- A game also meets the user experience and quality bar in PRD §5.4 and §5.9, checked at desktop and phone sizes. A check on a real phone is not required to complete a task (product owner, 2026-12-04); say when none was made.
- Its controls work.
- It handles errors.
- It follows the project architecture.
- It supports offline functionality where applicable.
- It has appropriate documentation.

## 15. Important Product Principle

Physics Playground should make users curious.

The ideal experience is:

> **PREDICT → EXPERIMENT → OBSERVE → UNDERSTAND → MASTER**

All development decisions should support this experience.
