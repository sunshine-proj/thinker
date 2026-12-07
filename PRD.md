# Physics Playground

## Product Requirements Document

| Property | Value |
|---|---|
| Version | 2.0 |
| Status | Release candidate: every game is in 3D (ROADMAP Phases 11–14). Not released: playtests and real-device checks are open (Phase 15, [docs/ACCEPTANCE.md](./docs/ACCEPTANCE.md)) |
| Updated | 2026-12-07 |

## 1. Product Vision

Physics Playground is an installable, offline-capable app where people learn physics by playing modern 3D games and by running virtual experiments.

The games should feel like good mobile games: they look three-dimensional and alive, start in seconds, are controlled by touch, and are fun before they are explained. Real physics drives everything that happens in them. The Experiment Lab is the other side of the product: the place to set exact values, measure and compare.

| | Games | Experiments |
|---|---|---|
| Purpose | Build intuition through play | Investigate a relationship quantitatively |
| Input | Direct manipulation: drag, swipe, aim, tap, build | May include typed numbers and parameter sliders, with units |
| Presentation | 3D scenes, game feel, progression | Clear diagrams, charts and measurements |
| Numbers | Optional to look at, never required to enter | Central |

### Product Slogan

> Play. Experiment. Discover.

### Core Pillars

- **Play** — 3D games, missions, duels and challenges.
- **Experiment** — Interactive physics simulations and laboratories.
- **Discover** — Thought experiments, explanations, and scientific exploration.

## 2. Target Audience

### Students

People learning physics at school or university.

### Curious Learners

People interested in understanding how the physical world works.

### Teachers

Educators looking for interactive teaching materials.

### STEM Enthusiasts

People interested in scientific experiments, engineering, and simulations.

The platform should support different knowledge levels.

## 3. Product Goals

### Primary Goals

- Make physics accessible and entertaining.
- Offer games that people choose to play, with the quality expected of popular mobile games.
- Provide an excellent user experience on a phone first.
- Teach physical concepts through interaction.
- Encourage scientific reasoning.
- Provide accurate educational simulations.
- Support independent learning.
- Encourage repeated engagement.
- Work on desktop, tablets, and smartphones.
- Support offline learning.

### Success Indicators

- Number of completed experiments.
- Number of completed games.
- Experiment replay rate.
- Game replay rate and levels played per session.
- Time from opening a game to the first meaningful action.
- Share of new players who finish a game's first level.
- Learning progression.
- Challenge completion rate.
- Returning users.
- Average learning session duration.

## 4. Application Structure

### Main Navigation

- Home
- Games
- Physics Worlds
- Experiment Lab
- Challenges
- Thought Experiments
- Knowledge Base
- Achievements
- Profile

### 4.1 Home

The home page should contain:

- Welcome section.
- Continue learning.
- Daily physics challenge.
- Featured experiment.
- Recommended games.
- Learning progress.
- Recently completed activities.

### 4.2 Physics Worlds

Organize content into thematic physics categories.

The game lists below name the current catalog and show which subjects each world must cover. Under version 2.0 each of these games goes through the rework in §5.8, so the lists are not a commitment to keep every title as a separate game.

#### World 1: Mechanics

**Topics:**

- Motion.
- Velocity.
- Acceleration.
- Newton's laws.
- Forces.
- Friction.
- Momentum.
- Energy.
- Work and power.
- Circular motion.
- Rotation.
- Equilibrium.

**Initial games:**

- Projectile Master.
- Race Simulator.
- Bridge Builder.
- Balance Challenge.
- Space Mission.
- Parachute Designer.
- Roller Coaster Engineer.
- Ice Puck Pilot (Newton's laws).
- Sled Slope (friction).
- Cart Collider (momentum).
- Elevator Engineer (work and power).
- Rolling Race (rotation).

#### World 2: Electricity & Magnetism

**Topics:**

- Electric charge.
- Electric fields.
- Voltage.
- Current.
- Resistance.
- Ohm's law.
- Electric circuits.
- Magnetic fields.
- Lorentz force.
- Electromagnetic induction.

**Initial games:**

- Circuit Builder.
- Electric Detective.
- Magnetic Maze.
- Power Plant.
- Electromagnetic Crane.
- Electron Trajectory Lab.
- Particle Accelerator Laboratory.

#### World 3: Thermodynamics

**Topics:**

- Temperature.
- Heat.
- Thermal equilibrium.
- Heat transfer.
- Specific heat capacity.
- Thermal expansion.
- Thermodynamic laws.
- Entropy.

**Initial games:**

- Ice Melting Challenge.
- Temperature Control.
- Steam Engine.
- Refrigerator Engineer.
- Material Detective.
- Solar Cooker.
- Railway Gap Engineer (thermal expansion).
- Entropy Shuffle (entropy).

#### World 4: Optics & Light

**Topics:**

- Reflection.
- Refraction.
- Lenses.
- Mirrors.
- Light spectrum.
- Optical instruments.
- Interference.
- Diffraction.

**Initial games:**

- Laser Maze.
- Rainbow Creator.
- Lens Designer.
- Vision Simulator.
- Mirror Illusions.
- Microscope Builder.
- Soap Bubble Colours (interference).
- Diffraction Detective (diffraction).

#### World 5: Waves & Sound

**Topics:**

- Wave propagation.
- Frequency.
- Amplitude.
- Wavelength.
- Sound.
- Resonance.
- Interference.
- Doppler effect.

**Initial games:**

- Sound Creator.
- Virtual Guitar.
- Wave Simulator.
- Echo Explorer.
- Frequency Detective.
- Wave Interference.
- Resonance Swing (resonance).
- Doppler Chase (Doppler effect).

#### World 6: Astronomy & Astrophysics

**Topics:**

- Gravity.
- Planetary motion.
- Orbital mechanics.
- Escape velocity.
- Stars.
- Black holes.
- Relativity.

**Initial games:**

- Planet Designer.
- Orbit Simulator.
- Solar System Builder.
- Escape Velocity.
- Asteroid Mission.
- Black Hole Explorer.
- Moon Landing.
- Star Classifier (stars).
- Lightspeed Voyager (special relativity).

#### World 7: Modern Physics & Quantum Mechanics

**Topics:**

- Atomic structure.
- Quantum mechanics.
- Wave-particle duality.
- Photoelectric effect.
- Particle physics.
- Quantum superposition.

**Initial games:**

- Atom Builder.
- Particle Detective.
- Wave or Particle?
- Quantum Puzzle.
- Radioactive Countdown.
- Photoelectric Lab.
- Quantum Tunnel (quantisation and tunnelling).

#### World 8: Fluid Mechanics

**Topics:**

- Density.
- Pressure.
- Buoyancy.
- Fluid dynamics.
- Bernoulli's principle.
- Viscosity.
- Aerodynamics.

**Initial games:**

- Ship Designer.
- Water Pressure.
- Dam Engineer.
- Flight Simulator.
- Pipe Puzzle.
- Floating Challenge.
- Honey Drop Race (viscosity).

#### World 9: Nuclear Physics

**Topics:**

- Nuclear structure.
- Isotopes.
- Radioactive decay.
- Nuclear fusion.
- Nuclear fission.
- Mass-energy equivalence.

**Initial games:**

- Nuclear Puzzle.
- Half-Life Challenge.
- Fusion Simulator.
- Energy Detective.
- Isotope Explorer.
- Reactor Operator (fission and chain-reaction control).

#### World 10: Physics in Everyday Life

**Topics:**

- Sports physics.
- Transportation.
- Household physics.
- Human vision.
- Sensors.
- Engineering applications.

**Initial games:**

- Bicycle Physics.
- Basketball Challenge.
- Tennis Physics.
- Kitchen Scientist.
- Car Safety Engineer.
- Smartphone Detective.
- Amusement Park Physics.

## 5. Games

Games are modern 3D games in the style of popular mobile physics games. This section applies to everything presented as a game, including games opened from a world, a topic page or a challenge.

### 5.1 Principles

- **Fun first, explanation close by.** A player can enjoy a game before reading anything. The physics is what makes winning possible.
- **Real physics.** Outcomes come from tested models in `src/physics`. 3D graphics only display them. Effects, camera moves and assist features must never change a result in a way that is presented as physics.
- **Learn by feel.** Players discover relationships by acting and seeing consequences.
- **Original work.** Popular games are references for genre, controls and quality. Names, art, sound, characters and level designs must be our own.

### 5.2 Controls

- Games never ask the player to type a physics value or to set one with a labeled parameter slider or number field. This kind of input exists only in the Experiment Lab (§7).
- Parameters are set through the game world: pull back to set power, drag to aim, swipe to strike, tap to fire thrusters, hold to charge, drag parts onto a rocket, place or switch a magnet.
- Controls give continuous visual feedback: aim lines, power meters, stretch, glow, sound and vibration where the device supports it.
- Aim assistance shows only part of a trajectory and shrinks as difficulty rises.
- Guessing the outcome before a level stays optional and is done in the scene (tap where it will land, or pick one of a few pictures). It never requires typing and never blocks play.
- A "science view" toggle may show live values, vectors and trails in SI units. It is read-only and off by default.
- Every game is fully playable by touch, by mouse and by keyboard alone.

### 5.3 3D Presentation

- Real-time 3D scenes with perspective, lighting, shadows or contact shading, materials and particle effects.
- A purposeful camera: it frames the aim, follows the action, replays a decisive moment, and can be orbited or zoomed where that helps play.
- One coherent visual style across games, colorful but not childish.
- Games whose physics happens in a plane (golf, snooker, orbits) use 3D presentation with a top-down or tilted camera. The model does not gain a third dimension unless the physics needs it.
- Quality levels (high, medium, low) chosen automatically from measured frame rate and changeable by the player.
- On a device that cannot run 3D graphics (no WebGL), the app says so clearly and still offers experiments and learning content.

### 5.4 User Experience

Excellent user experience is a requirement, and a game that misses these is not finished.

- **Fast start:** one tap from the game card to a title screen, one more to play. Returning players continue where they stopped.
- **Learn by doing:** the first level teaches the controls through animated hints, with no wall of text.
- **One-hand friendly:** primary controls sit within thumb reach, targets are at least 44 px, and nothing important is hidden under a finger. Safe areas and notches are respected.
- **Both orientations** are supported, or the game asks for rotation with a clear picture.
- **Responsive feel:** visible reaction to input within 100 ms; smooth animation, camera and screen transitions.
- **Instant retry:** restarting a level takes under 1 second, with no confirmation dialog.
- **Reward:** stars, level maps, unlockable cosmetic items, celebrations and a personal best. No loot boxes, advertisements, purchases or pressure mechanics such as energy timers.
- **Interruptions:** the game pauses when the app is hidden and saves progress automatically.
- **Settings:** sound, music, vibration, graphics quality and reduced motion.
- **Failure is informative:** the player sees what happened (a replay, a trail, the missed gap) and gets a hint after repeated losses, with an option to skip the level.

### 5.5 Structure and Modes

Every game has:

- A title screen, a level map with progressive difficulty, a pause menu and a results screen.
- At least 10 levels or an equivalent progression, each winnable, each with a way to fail unless it is explicitly a free-play mode.
- A learning objective tied to what the levels require the player to do.
- An optional "How it works" panel with formulas, units, and the model's simplifications.

Duel games also have a computer opponent with several skill levels and a two-player mode on one device. Online multiplayer is a future opportunity (§17).

### 5.6 Game Formats

Formats are reusable across worlds: flight and launch, aiming and precision, duels, construction (build, then test), force-field navigation, physics puzzles, simulators and missions, and mystery investigations. Open-ended parameter exploration is not a game format; it belongs to the Experiment Lab.

### 5.7 Flagship Games

These six set the quality standard and are built first.

#### 5.7.1 Rocket Builder & Launcher

- **Play:** assemble a rocket by dragging nose cones, tanks, engines, fins and stages in a 3D hangar; launch it; control throttle, steering and staging; reach altitude, orbit and landing missions; unlock parts.
- **Physics:** thrust, changing mass, the rocket equation, staging, gravity that weakens with height, drag in a thinning atmosphere, centre of mass and centre of pressure for stability, orbital motion.
- **Learning:** why mass and staging matter, what thrust-to-weight means, why orbit needs sideways speed.

#### 5.7.2 Magnetic Pull

- **Play:** guide a metal or magnetic object through 3D obstacle courses by holding to energise electromagnets, switching polarity and placing magnets; swing, sling and catch.
- **Physics:** attraction and repulsion that fall off steeply with distance, electromagnets that switch on and off, momentum, gravity and friction. The force model and its limits are documented; field lines can be shown.
- **Learning:** polarity, how force depends on distance and current, and momentum after the field is switched off.

#### 5.7.3 Mini Golf

- **Play:** drag back and release to putt on 3D courses with slopes, banks, moving obstacles, sand, ice and water; follow the ball with the camera; score against par over several holes.
- **Physics:** rolling resistance by surface, motion on slopes for a rolling ball, restitution at walls, capture by the cup.
- **Learning:** friction, energy on slopes, angles of rebound.

#### 5.7.4 Snooker

- **Play:** a 3D table with orbit and cue views; drag to aim, pull back and release to strike, choose where the cue tip hits the ball; full rules, practice drills and trick shots.
- **Physics:** ball-to-ball collisions with momentum transfer, sliding then rolling friction, spin (follow, draw and side), cushion rebounds and pockets.
- **Learning:** conservation of momentum, energy losses, friction and rotation.

#### 5.7.5 Tank Duel

- **Play:** turn-based artillery on destructible 3D terrain; drag to set direction and power; read wind from flags and smoke; several shell types; computer or two-player.
- **Physics:** projectile motion with gravity and wind, drag where stated, different gravity on other worlds, impact and blast radius.
- **Learning:** how launch angle, speed, wind and gravity shape a trajectory.

#### 5.7.6 Space Duel

- **Play:** two spacecraft fight around planets and moons in 3D; tap to thrust and rotate, fire projectiles that curve under gravity; use slingshots; computer or two-player. Damage is bloodless and suitable for children.
- **Physics:** Newtonian gravity from several bodies, inertia without drag, recoil and momentum, fuel limits, orbits.
- **Learning:** motion continues without thrust, gravity bends paths, orbits and gravity assists.

### 5.8 Rework of Existing Games

All present games are reworked and upgraded to this section. This covers the arcade games, the playground and flagship live games, and the round-based games in Physics Worlds that are driven by sliders and typed predictions.

Each existing game is given one of these outcomes, recorded in an inventory before work starts:

| Outcome | When to use it |
|---|---|
| Rebuild as a 3D game | The idea works as direct-manipulation play |
| Merge into another 3D game | It repeats a mechanic, for example as a new mode or level set |
| Convert to an experiment | Its value is in setting and comparing numbers; it moves to the Experiment Lab (§7) |
| Retire | Only with the product owner's approval |

Rules for the rework:

- Reuse the tested physics modules; extend them where 3D play needs more.
- The old version stays available until its replacement ships.
- Saved results, stars, achievements and old links carry over.
- Every PRD §4.2 topic remains taught by at least one game or experiment, and stays reachable from its topic page.

### 5.9 Quality Bar

Each game must meet all of these:

- Physics lives in a tested module in `src/physics` (formulas, units, limits).
- Every level can be won, every way of failing can happen, and the whole game can be played with the keyboard alone.
- No typed physics values or parameter sliders (§5.2).
- Decorative animation and camera motion are reduced when the player prefers reduced motion.
- Color is never the only way information is given; goals and results are also available as text.
- 60 frames per second as the target on a mid-range phone; quality drops automatically below 45, and low quality never falls below 30.
- Playable within 5 seconds of opening on a first visit over a 4G connection, and within 2 seconds once cached.
- Download budgets (gzip for code): the shared 3D engine and game shell at most 200 kB, loaded only when a game opens and cached once; each game's own code at most 60 kB; each game's models, textures and sounds at most 1.5 MB.
- The app's first visit stays at most 130 kB gzip of JavaScript and does not include the 3D engine.
- Works offline once downloaded (§12).
- Appears in Games and on the topic pages it teaches.
- Checked with real players (docs/PLAYTEST.md).

## 6. Electron Trajectory Lab

**Priority:** High  
**Category:** Electricity & Magnetism

This is an important educational simulation and should be included in the initial development roadmap.

### 6.1 Objective

Create an interactive simulation that calculates and visualizes the trajectory of an electron moving through a magnetic field.

Users should understand how magnetic fields influence charged particle motion.

### 6.2 Basic Simulation

An electron enters a uniform magnetic field.

The player can manipulate:

- Initial velocity.
- Magnetic field strength.
- Magnetic field direction.
- Initial position.
- Initial velocity direction.

The simulation displays:

- Electron position.
- Electron trajectory.
- Velocity vector.
- Magnetic force vector.
- Magnetic field visualization.
- Orbit radius.
- Particle speed.
- Simulation time.

### 6.3 Physics Model

The magnetic Lorentz force is:

```text
F = q(v × B)
```

For an electron:

```text
q = -e
```

When velocity is perpendicular to a uniform magnetic field:

```text
r = mv / (eB)
```

Cyclotron angular frequency:

```text
ω = eB / m
```

Cyclotron period:

```text
T = 2πm / (eB)
```

Where:

- `m` = electron mass.
- `e` = elementary charge magnitude.
- `v` = electron velocity.
- `B` = magnetic field strength.

Use the negative electron charge when calculating force direction.

The magnetic field changes the direction of velocity but does not change particle kinetic energy when no electric field is present.

The initial implementation uses a fixed-step Boris integrator with a 20 ns physics timestep for uniform, time-independent fields. It is a classical model limited to speeds below 0.1 times the speed of light and does not model radiation or collisions. The displayed playback is slowed independently of simulation time so the particle's motion can be observed.

### 6.4 Simulation Modes

#### Mode A: Perpendicular Entry

Electron velocity is perpendicular to the magnetic field.

**Expected result:** Circular trajectory.

#### Mode B: Angled Entry

Electron velocity has parallel and perpendicular components relative to the magnetic field.

**Expected result:** Helical trajectory.

#### Mode C: Crossed Electric and Magnetic Fields

Introduce electric and magnetic fields simultaneously.

Calculate:

```text
F = q(E + v × B)
```

Allow users to investigate the conditions under which electric and magnetic forces balance.

#### Mode D: Particle Comparison

Compare electrons and protons.

Show how mass and charge influence trajectories.

#### Mode E: Target Challenge

Users adjust field strength and initial velocity to guide the particle through a target.

### 6.5 Visual Design

Display:

- Magnetic field as dots and crosses.
- Electron as a clearly visible particle.
- Trajectory as a continuous line.
- Force and velocity vectors.
- Measurement indicators.
- Adjustable parameter controls.

Provide 2D and optional 3D visualization.

### 6.6 Educational Questions

Examples:

- What happens when magnetic field strength increases?
- What happens when electron velocity doubles?
- Why does an electron move in the opposite direction to a positive charge?
- Why does magnetic force not increase the electron's kinetic energy?
- What changes when the particle enters at an angle?

### 6.7 Acceptance Criteria

- Correct electron charge sign.
- Correct Lorentz force direction.
- Correct circular trajectory in perpendicular mode.
- Correct helical trajectory in angled mode.
- Correct calculated orbit radius.
- Correct behavior when magnetic field is zero.
- Adjustable parameters.
- Start, pause, and reset.
- Visible scientific measurements.
- Automated physics tests.

Use a suitable numerical integration method, such as Boris integration for charged-particle motion, where appropriate. Validate numerical accuracy against analytical solutions.

Relativistic corrections should be introduced only in an explicitly labeled advanced mode.

## 7. Experiment Lab

The Experiment Lab provides access to open-ended scientific experiments.

It is the only part of the app where users enter or adjust theoretical values of physics parameters (number fields and parameter sliders, in SI units). Simulations that depend on such input belong here, not in Games.

Users can:

- Select a physical system.
- Change parameters.
- Run simulations.
- Pause and reset.
- Measure results.
- Compare multiple experiments.
- Save experiments.

Example experiments:

- Gravity comparison between Earth and Mars.
- Friction on different surfaces.
- Projectile motion.
- Magnetic field strength.
- Electron trajectory.
- Heat transfer.
- Lens focal length.
- Wave interference.
- Orbital motion.

Provide beginner and advanced modes.

## 8. Thought Experiments

This section teaches scientific reasoning through hypothetical situations.

Examples:

- What if Earth's gravity disappeared?
- What if gravity doubled?
- What if a feather fell in a vacuum?
- What would happen near the speed of light?
- What if Earth had two moons?
- What happens near absolute zero?
- What if light traveled slower?

### Gameplay Flow

1. Present a hypothetical scenario.
2. Ask the user to predict the outcome.
3. Record the prediction.
4. Run a conceptual or numerical simulation.
5. Compare the prediction with the result.
6. Explain the physics.
7. Present a more difficult variation.

Clearly distinguish real physical predictions from hypothetical assumptions.

## 9. Challenges

Challenges provide structured objectives. A challenge played in a game uses that game's controls (§5.2); only a challenge set in the Experiment Lab may ask for parameter values.

Examples:

- Hit a target with a projectile.
- Build a bridge that supports a specified weight.
- Build a working electrical circuit.
- Achieve a specified electron orbit radius.
- Land a spacecraft safely.
- Focus a laser using mirrors.
- Design a ship with maximum cargo capacity.

Scoring should consider:

- Correctness.
- Efficiency.
- Scientific understanding.
- Number of attempts.
- Optional time bonus.

Avoid making speed the primary measure of learning.

## 10. Learning System

Every game and experiment should provide:

- A short introduction.
- Learning objectives.
- Relevant concepts.
- Interactive controls.
- Results.
- A scientific explanation with formula explanations.
- Additional challenges.

In games this content is brief, visual and optional to open (the introduction is part of the first level, formulas live in "How it works"). In experiments it is shown alongside the controls and measurements.

Use progressive difficulty:

### Beginner

Simple interactions and guided instructions.

### Intermediate

Multiple variables and independent problem solving.

### Advanced

More complex systems; mathematical reasoning in experiments, and demanding skill and planning in games.

## 11. Progression & Achievements

### Player Levels

- Physics Explorer.
- Experimenter.
- Junior Scientist.
- Physics Engineer.
- Master Physicist.
- Research Scientist.

### Achievements

- Gravity Master.
- Circuit Genius.
- Space Engineer.
- Wave Master.
- Particle Explorer.
- Scientific Mind.

Include:

- Completed games.
- Completed experiments.
- Earned badges.
- Learning statistics.
- Progress by physics world.

## 12. Offline Functionality

PWA requirements:

- Installable application.
- Offline navigation.
- Cached game assets.
- Cached educational content.
- Offline simulations.
- Local progress storage.
- Synchronization when online.

The core learning experience must not depend on an active internet connection. The app shell, the Games hub, the 3D engine and the six flagship games (§5.7) are available offline after installation. Because 3D assets are larger, other games are cached when first opened, and a "Download all games" option caches the rest. The Games hub shows which games are ready offline.

## 13. Technical Architecture

### Stack

- React.
- TypeScript.
- Vite.
- React Router.
- Zustand.
- Three.js for 3D games, loaded only when a game opens.
- Canvas and SVG for experiments, diagrams and interface art.
- Web Audio.
- Plain CSS.
- Supabase.
- IndexedDB.
- `vite-plugin-pwa`.

Games use the project's own tested physics models. A general-purpose physics library is added only if a game needs something those models cannot reasonably provide, and the reason is recorded in AGENTS.md.

### Architecture Layers

- Presentation.
- Game engine (shared 3D shell: scene, camera, input, audio, effects, quality levels).
- Simulation engine.
- Physics calculations.
- Educational content.
- Persistence.

Keep physics models independent from the UI and from the 3D renderer.

## 14. Release Scope: 3D Games

The version 1 MVP (core sections, initial games, Experiment Lab, offline support) is built. Version 2 is delivered in steps, not all at once.

The first version 2 release contains:

- The shared 3D game shell.
- The six flagship games (§5.7).
- The existing-game inventory with an outcome for every game (§5.8).
- A redesigned Games hub with large visual cards, "Continue playing" and offline status.
- Removal of typed physics input from every reworked game.

## 15. Development Phases

Version 1 phases (foundation, physics core, first games, experiment system, MVP games, gamification, quality) are complete. Version 2 phases:

1. **3D foundation:** engine chunk, game shell, input, camera, audio, quality levels, budgets and tests. Prove it with Mini Golf.
2. **Aiming and collision games:** Snooker and Tank Duel.
3. **Space and force games:** Rocket Builder & Launcher, Magnetic Pull and Space Duel.
4. **Rework of the remaining games**, world by world, following the inventory.
5. **Quality:** playtests, real-device testing, performance, accessibility and offline checks.

## 16. Global Acceptance Criteria

Version 2 is ready when:

- Users can navigate all primary sections.
- Every game is a 3D game that meets §5.1–§5.5 and §5.9.
- No game asks for a typed physics value or offers a physics parameter slider.
- The Experiment Lab still provides full numeric parameter control.
- Physics calculations pass automated tests.
- Existing progress is preserved, and users can save and resume.
- Core functionality works offline.
- The application is installable.
- Layouts and controls work on phones, tablets and desktops.
- Playtests show that new players can start and finish a first level without help.
- No major interaction or calculation errors remain.

## 17. Future Opportunities

Potential future features:

- Teacher accounts.
- Classroom challenges.
- Shared experiments.
- User-created experiments.
- Online multiplayer for duels and snooker.
- Advanced 3D experiments.
- Scientific experiment reports.
- AI-assisted explanations.
- Personalized learning paths.
- Additional physics worlds.

These are future opportunities, not requirements of the current release.

## 18. Product Success Principle

The application must not become a collection of unrelated mini-games.

All activities should connect to a coherent educational experience.

The desired learning cycle is:

> **PREDICT → EXPERIMENT → OBSERVE → UNDERSTAND → APPLY**
