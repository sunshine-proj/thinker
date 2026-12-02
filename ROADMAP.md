# Physics Playground — Roadmap

Steps 1–80 (the MVP and the first 63 games and labs) are complete and listed in [README.md](./README.md#development-roadmap).
This file holds the next development phase. Task numbers continue from the README.

## Phase 8: Completion and Engagement

**Goal:** close the gaps between the code and [PRD.md](./PRD.md). Then make sure every physics topic in PRD §4.2 has at least one game, and make the games fun enough that pupils return to them on their own.

Each task follows the workflow and Definition of Done in [AGENTS.md](./AGENTS.md):

- a tested physics module in `src/physics`,
- documented assumptions and limitations,
- an entry in the catalog,
- tests for the UI and the game states,
- offline support.

A task is ticked only when typecheck, lint, tests, build and `verify:pwa` all pass.

### Status (2026-11-19)

Done except **125** (a playtest with pupils, which needs real pupils; the protocol is in [docs/PLAYTEST.md](./docs/PLAYTEST.md)) and **131** (the manual device and browser checklist in [docs/TESTING.md](./docs/TESTING.md)). Notes where the work differs from the plan:

- **98:** with honest topic tags, the existing games already covered 7 of the 16 topics listed in 8.5 (for example, Moon Landing uses F = ma and Car Safety Engineer covers momentum). All 16 planned games were still built, and the coverage test passes for all 78 topics.
- **116:** the flagship games are separate live versions at `/worlds/<world>/<game>/live`, linked from the classic game and the world map. The classic round-based games stay, as the version without animation.
- **126:** Supabase sync is implemented and tested against mocked endpoints. It needs a Supabase project (URL, anon key, the migration in `supabase/migrations`, anonymous sign-ins enabled) before it runs for real.
- **128:** decided to keep plain CSS and Canvas/SVG; the reasons are recorded in AGENTS.md under "Stack decisions".
- **129:** Projectile Master now uses the standard 60/20/20 scoring, like every other game, so its scores are not comparable with results saved before the change.
- **130:** Circuit Builder's overheated resistor also counts as a failure ("a resistor burned out"), alongside the planned crash, collapse, capsize and reactor cases.

### 8.1 Correctness and honesty fixes

These come first, because they make the app say or show something that is not true.

- [x] 81. Make the offline message in `src/components/feedback/PwaStatus.tsx` match reality. Do not promise that progress "will sync" while no remote sync is configured; say that progress is saved on this device. Update `tests/pwa.test.tsx`.
- [x] 82. Respect `prefers-reduced-motion` in canvas simulations. Add a shared `usePrefersReducedMotion` hook. With reduced motion on, `useSimulationCanvas` and every animated game show the final or stepped state instead of continuous animation. Add tests.
- [x] 83. Move physics out of React components:
  - the double-slit intensity in `WaveOrParticlePage.tsx` should use `calculateScreenIntensity` and `SLIT_SEPARATION_M`;
  - the Kepler radius in `OrbitSimulatorPage.tsx` should be a function in `src/physics/astronomy`;
  - the pot area in `KitchenScientistPage.tsx` should come from the model.
- [x] 84. Put every constant in `src/physics/core/constants.ts` on one CODATA release (2022), including ε₀, μ₀, the neutron mass and the atomic mass unit. Fix the comments that say "CODATA 2018", and re-run the physics tests.
- [x] 85. Make the g shown in hints and captions match the g used in calculations: either show 9.81 m/s² as a rounded 9.80665, or derive the text from `STANDARD_GRAVITY`.
- [x] 86. Remove the `info.txt` agent transcript from the repository root, or move anything worth keeping into `docs/`.

### 8.2 Missing MVP sections (PRD §4, §8, §14)

- [x] 87. **Thought Experiments**, following the PRD §8 flow: scenario → prediction → recorded prediction → conceptual or numerical simulation → comparison → explanation → harder variation.
  - Build the seven PRD scenarios: gravity disappears, gravity doubles, a feather in a vacuum, near the speed of light, Earth with two moons, near absolute zero, slower light.
  - Label each statement as established science, a mathematical prediction, a simplified assumption or speculation (SKILLS §10).
  - Store predictions in IndexedDB.
- [x] 88. **Knowledge Base:** one entry per PRD topic, using the SKILLS §9 structure (introduction, objectives, formulas with every variable and unit explained, examples, questions). Each entry links to the games and labs that teach its topic. It works offline.
- [x] 89. **Home page**, adding the PRD §4.1 sections that are missing:
  - continue learning (resume in-progress sessions from `useGameSession`),
  - a featured experiment,
  - recommended games (based on worlds not yet played),
  - recently completed activities.
- [x] 90. Point the Home page's "What if gravity doubled?" card to the real thought experiment.

### 8.3 Progression, achievements and challenges (PRD §9, §11)

- [x] 91. Add the missing PRD achievements: **Space Engineer** (Astronomy games) and **Wave Master** (Waves & Sound games).
- [x] 92. Add one achievement per physics world, for completing every game in that world, plus achievements for experiments and thought experiments.
- [x] 93. Add at least one challenge per world in `src/data/challenges/challengeCatalog.ts`, including the PRD examples "Achieve a specified electron orbit radius" and "Design a ship with maximum cargo capacity". Score correctness, efficiency, understanding and attempts; speed is never the main measure.
- [x] 94. Show progress by physics world on the Profile page (PRD §11).

### 8.4 Experiment Lab (PRD §6–7)

- [x] 95. Add beginner and advanced modes to the generic `LabPage`: fewer controls and guided steps in beginner mode, all variables and raw data in advanced mode.
- [x] 96. Add a prediction step to every data-driven lab before its first run, and compare the prediction with the result afterwards (SKILLS §7).
- [x] 97. Electron Trajectory Lab:
  - draw the magnetic field as dots and crosses when it is perpendicular to the view (PRD §6.5);
  - let the field point in any direction, not only ±Y;
  - add an explicitly labeled relativistic advanced mode with a separate relativistic Boris integrator and tests (PRD §6.7).

### 8.5 A game for every physics topic

Each PRD §4.2 topic should be taught by at least one game, not only by a lab. The table maps the topics that have no game yet to new games. Every other topic already has a game.

| World | Topic without a game | New game |
|---|---|---|
| Mechanics | Newton's laws | Ice Puck Pilot |
| Mechanics | Friction | Sled Slope |
| Mechanics | Momentum | Cart Collider |
| Mechanics | Work and power | Elevator Engineer |
| Mechanics | Rotation | Rolling Race |
| Thermodynamics | Thermal expansion | Railway Gap Engineer |
| Thermodynamics | Entropy | Entropy Shuffle |
| Optics & Light | Interference | Soap Bubble Colours |
| Optics & Light | Diffraction | Diffraction Detective |
| Waves & Sound | Resonance | Resonance Swing |
| Waves & Sound | Doppler effect | Doppler Chase |
| Astronomy | Stars | Star Classifier |
| Astronomy | Relativity (special) | Lightspeed Voyager |
| Modern Physics | Quantum mechanics (quantisation, tunnelling) | Quantum Tunnel |
| Fluid Mechanics | Viscosity | Honey Drop Race |
| Nuclear Physics | Nuclear fission | Reactor Operator |

- [x] 98. Add a `topics` field to `CatalogEntry` and tag every game and lab with its PRD topics. Add a test that fails when a PRD §4.2 topic has no game. This test is the acceptance check for this section.
- [x] 99. **Ice Puck Pilot** (Mechanics, Newton's laws). Push a puck on frictionless ice with short thrusts and stop it in a goal zone.
  - Physics: F = ma, the first law (constant velocity with no net force) and the third law (thrust reaction).
  - It uses `SimulationEngine` with a fixed time step.
- [x] 100. **Sled Slope** (Mechanics, friction). Choose a surface and a slope angle so a sled starts sliding and stops inside a target zone.
  - Physics: static and kinetic friction.
  - It reuses `calculateFriction`, `calculateCriticalAngle` and `calculateSlideTime`.
- [x] 101. **Cart Collider** (Mechanics, momentum). Set masses, speeds and bumpers (elastic, sticky or spring) on an air track to reach a target outcome.
  - Physics: momentum conservation, and kinetic energy conserved or lost depending on the bumper.
  - It reuses `calculateInelasticVelocity`.
- [x] 102. **Elevator Engineer** (Mechanics, work and power). Choose a motor and gearing to lift loads to given floors within a time and energy budget.
  - Physics: W = F·d, P = W/t, efficiency.
- [x] 103. **Rolling Race** (Mechanics, rotation). Predict which wins a race down a ramp: a hoop, a disc, a solid sphere or a hollow sphere. Then design a winner.
  - Physics: moment of inertia, rolling without slipping (a = g sinθ / (1 + I/mr²)), conservation of angular momentum in a bonus spinning-skater round.
- [x] 104. **Railway Gap Engineer** (Thermodynamics, thermal expansion). Size rail and bridge expansion gaps for hot and cold seasons, and set a bimetal-strip thermostat.
  - Physics: ΔL = αLΔT with tabulated α.
- [x] 105. **Entropy Shuffle** (Thermodynamics, entropy). Release gas particles between two boxes and predict how likely it is that they all return to one side.
  - Physics: microstates, S = k ln Ω, a seeded stochastic simulation.
  - Its claim that probability is why heat flows from hot to cold is labeled as the statistical interpretation.
- [x] 106. **Soap Bubble Colours** (Optics, interference). Match a soap film's thickness to the colour it reflects, and find the thickness of a dark film.
  - Physics: thin-film interference with a phase change on reflection, 2nt = (m + ½)λ.
- [x] 107. **Diffraction Detective** (Optics, diffraction). Use a laser and a grating or slit pattern to find an unknown wavelength, a CD track spacing and the width of a hair.
  - Physics: d sinθ = mλ and single-slit minima a sinθ = mλ, with a resolution limit.
- [x] 108. **Resonance Swing** (Waves, resonance). Push a swing, then a wine glass and a bridge model, at the right frequency, and avoid a resonance disaster.
  - Physics: a driven damped harmonic oscillator, with the analytic steady-state amplitude checked against a numerical integration.
- [x] 109. **Doppler Chase** (Waves, Doppler effect). Hear a passing siren and work out the source's speed and direction from the pitch shift.
  - Physics: f′ = f (v ± v_o)/(v ∓ v_s), below the speed of sound.
  - Audio uses the Web Audio API, works offline and has a visual alternative.
- [x] 110. **Star Classifier** (Astronomy, stars). Sort stars by colour, temperature, luminosity and radius, and place them on a Hertzsprung–Russell diagram.
  - Physics: Wien's law and L = 4πR²σT⁴, with blackbody assumptions documented.
- [x] 111. **Lightspeed Voyager** (Astronomy, special relativity). Plan trips near light speed: ship clocks against Earth clocks, contracted distances and the twin paradox.
  - Physics: the Lorentz factor, time dilation and length contraction.
  - It is clearly labeled as a relativistic model, separate from the classical games. It also supports thought experiment 87.
- [x] 112. **Quantum Tunnel** (Modern physics, quantum mechanics). Tune a particle's energy, a barrier's height and its width to hit a target transmission probability, then fit electrons into a quantum well.
  - Physics: the exact rectangular-barrier transmission and particle-in-a-box levels Eₙ = n²h²/(8mL²).
- [x] 113. **Honey Drop Race** (Fluids, viscosity). Drop balls through honey, oil and water to rank and measure viscosity.
  - Physics: Stokes' law and terminal velocity, with a check of the validity range (Re < 1).
- [x] 114. **Reactor Operator** (Nuclear, fission). Move control rods to keep a reactor critical (k = 1), ramp up power safely and avoid supercritical runaway.
  - Physics: a neutron multiplication model with delayed neutrons. It is simplified point kinetics, documented as such; no weapons physics.
- [x] 115. Add the new games to PRD §4.2 under their worlds and to the README architecture notes.

### 8.6 Making the games fun for pupils

Most games are slider-and-submit rounds. That works for learning, but it is not what makes a pupil come back the next day. The changes below keep physics as the rule of the game (AGENTS §1) while adding direct play.

- [x] 116. **One real-time flagship game per world.** It uses direct manipulation (drag, aim, steer or throttle) on `SimulationEngine`, with keyboard and touch controls and prediction before the run:
  - Mechanics: Projectile Master (drag to aim);
  - Electricity & Magnetism: Magnetic Maze (steer the field live);
  - Thermodynamics: Temperature Control (live thermostat);
  - Optics & Light: Laser Maze (drag and rotate mirrors);
  - Waves & Sound: Resonance Swing;
  - Astronomy: Moon Landing (live throttle);
  - Modern Physics: Atom Builder (fire photons and see spectral lines);
  - Fluid Mechanics: Ship Designer (drag cargo and watch it heel);
  - Nuclear Physics: Reactor Operator;
  - Everyday Life: Basketball Challenge (swipe to shoot).
- [x] 117. **Stars per level.** Each round earns 1–3 stars for correctness, prediction accuracy and efficiency (never speed alone). The stars are shown on the world cards and the Profile page.
- [x] 118. **World map.** Physics Worlds becomes a visual map with a suggested path through each world, beginner to advanced, with nothing locked. The next suggested game is highlighted.
- [x] 119. **Mission stories.** Each world gets a short framing narrative and characters, original to this app: a rescue mission, a space agency, a research station. The games in a world become chapters of that story.
- [x] 120. **Sound and feedback.** Add short, original sound effects and real audio in the waves games (Sound Creator, Virtual Guitar, Doppler Chase) through Web Audio. Sound comes with a mute toggle, works offline and is never the only feedback.
- [x] 121. **Hint ladder.** Replace the single hint with three levels (a nudge, the relevant formula, a worked step), so a stuck pupil keeps playing instead of quitting. Using more hints lowers the stars, not the ability to finish.
- [x] 122. **"Surprise me" and the daily challenge.** Add a random game button on Home and a gentle daily streak. A missed day resets only the streak, never progress.
- [x] 123. **Celebrations.** Show a completion screen with stars, the key physics insight in one sentence, and a "try the advanced version" call to action. It has a reduced-motion variant.
- [x] 124. **Age-appropriate language.** Add a "younger learner" option that uses simpler wording and gentler beginner rounds. The physics stays the same.
- [ ] 125. **Playtest with pupils.** Run a playtest of the flagship games with pupils aged about 11–16. Record where they get stuck, quit or replay, and turn the findings into follow-up tasks here.

### 8.7 Stack and infrastructure

- [x] 126. **Supabase sync:** a `ProgressSyncAdapter` with Supabase authentication (anonymous use remains the default), conflict handling and tests. Then update the offline message from task 81.
- [x] 127. **Playwright:** end-to-end tests for offline navigation, installation, resuming a game after a reload, and a flagship game on a phone viewport.
- [x] 128. **Stack decision for Tailwind CSS and Three.js:** either adopt them where they clearly help (Three.js for a 3D electron helix and the Solar System Builder), or record in AGENTS.md why the project uses plain CSS and Canvas or SVG.
- [x] 129. **Migrate the early games:** move Projectile Master, Balance Challenge and Circuit Builder onto the shared round framework (AGENTS §7: no duplicated mechanics).
- [x] 130. **Failure states:** where it is physically meaningful (a crash landing, a bridge collapse, a reactor runaway), use the optional FAILED lifecycle state with a clear explanation and a retry, instead of only a low score.

### 8.8 Release checks

- [ ] 131. Run the manual checklist in [docs/TESTING.md](./docs/TESTING.md) on real devices and browsers: screen readers, keyboard, zoom, phones and tablets, offline, a mid-range phone and colour vision. Record the results.
- [x] 132. Check performance budgets after the new games are added. The budget is 60 kB gzip per page chunk, and the entry script must stay within its budget.
- [x] 133. Update the README, PRD and this roadmap once the phase is complete.

## Phase 9: Playground Games for Kids

**Goal:** add colourful, quick-to-start arcade games for younger pupils, three per physics world, in which a real physics rule decides every win. Each game:

- runs on the live-game framework (`src/game-engine/live`) with a tested physics step;
- uses bright colours, but never colour alone (shapes, labels and text descriptions carry the same information);
- respects the mute switch and reduced motion;
- has three levels, stars, a "predict, try, see" loop, and keyboard and touch controls;
- is registered in the catalog with its PRD topics, and comes with a test proving every level can be won.

### 9.1 Foundations

- [x] 134. Let a live game stand on its own (no classic version required), with its own catalog entry and route `/worlds/<world>/<game>`, and optional extra panels such as sound buttons.
- [x] 135. A shared playground look for the canvas: sky gradients, bright scenery, simple burst and splash effects, and a fixed colour palette checked against the backgrounds for contrast.

### 9.2 Mechanics

- [x] 136. **Tank Duel.** Turn-based artillery against a computer tank on rolling hills, with wind and different gravity per level. Physics: projectile motion with constant gravity and wind acceleration.
- [x] 137. **Domino Rally.** Place a ball, ramps and blocks to set off a chain reaction that rings a bell. Physics: energy transfer and momentum in collisions.
- [x] 138. **Space Hockey.** Steer a puck with thruster puffs through a slalom of stars on frictionless ice. Physics: Newton's first and second laws.

### 9.3 Electricity & Magnetism

- [x] 139. **Light Up the City.** Wire bulbs into streets (series) and streets onto the battery (parallel) so every house glows without blowing a bulb or the fuse. Physics: series and parallel circuits, Ohm's law, power.
- [x] 140. **Magnet Fishing.** Lower an electromagnet into a pond and set the current to catch only the metal fish. Physics: electromagnet strength and magnetic materials.
- [x] 141. **Balloon Static Party.** Charge balloons by rubbing them, then stick them to walls or make them push each other apart. Physics: electric charge and Coulomb's law.

### 9.4 Thermodynamics

- [x] 142. **Ice Cream Rescue.** Choose the insulation for an ice-cream van so the ice cream survives a hot journey. Physics: conduction and insulation.
- [x] 143. **Hot Air Balloon Race.** Control the burner to climb and dodge obstacles. Physics: density of hot air and buoyancy.
- [x] 144. **Penguin Igloo Builder.** Keep penguins warm through the night on a heat budget. Physics: heat loss and thermal equilibrium.

### 9.5 Optics & Light

- [x] 145. **Laser Heist.** Rotate mirrors to guide a laser past the guards to a gem. Physics: the law of reflection.
- [x] 146. **Rainbow Painter.** Split white light with prisms to paint a picture colour by colour. Physics: dispersion.
- [x] 147. **Shadow Puppet Theatre.** Move the lamp so a puppet's shadow matches a target size. Physics: light travels in straight lines; similar triangles.

### 9.6 Waves & Sound

- [x] 148. **Bottle Band.** Fill jars with water to tune them, then play the tune you made. Physics: the air column as a closed pipe, f = v / 4L, and the speed of sound.
- [x] 149. **Bat Night Hunt.** Fly a bat through a dark cave, timing echoes to find moths. Physics: echoes and the speed of sound.
- [x] 150. **Surf the Wave.** Make waves so a surfer rides them to the beach. Physics: amplitude, frequency and interference.

### 9.7 Astronomy

- [x] 151. **Slingshot Space Probe.** Use the gravity of passing planets to reach a distant comet. Physics: gravity assists and orbits.
- [x] 152. **Planet Bakery.** Bake a planet by choosing its size and mass, and see whether an astronaut can jump on it. Physics: surface gravity.
- [x] 153. **Rocket Delivery.** Land pizza deliveries on the Moon, Mars and an asteroid. Physics: thrust and weight under different gravity.

### 9.8 Modern Physics

- [x] 154. **Atom Disco.** Fire coloured photons at an atom; only the right colours make the electron jump and light the dance floor. Physics: energy levels.
- [x] 155. **Ghost Particle Maze.** Set the thickness of walls so a quantum particle can sometimes pass through them. Physics: tunnelling probability.
- [x] 156. **Solar Power Plant.** Choose light colours that knock electrons out of panels to charge a robot. Physics: the photoelectric effect.

### 9.9 Fluid Mechanics

- [x] 157. **Pirate Cargo Ship.** Load chests, cannons and barrels onto a pirate ship, one at a time, without capsizing or swamping it. Physics: buoyancy and stability (metacentric height).
- [x] 158. **Submarine Explorer.** Flood and empty ballast tanks to hover beside sea creatures at set depths. Physics: pressure and buoyancy.
- [x] 159. **Paper Plane Contest.** Choose wing size and angle to glide the farthest. Physics: lift and drag.

### 9.10 Nuclear Physics

- [x] 160. **Isotope Puzzle.** Match tiles to build stable nuclei from protons and neutrons; unstable ones pop. Physics: nuclear stability.
- [x] 161. **Fossil Detective.** Date dinosaur bones and mummies with carbon clocks. Physics: half-life.
- [x] 162. **Star Furnace.** Smash hydrogen together fast enough to make the Sun shine. Physics: fusion and the Coulomb barrier.

### 9.11 Everyday Life

- [x] 163. **Skate Park.** Pick the drop-in height and kicker angle to clear gaps, land a spin and make it round a loop. Physics: energy conservation with friction, projectile motion and circular motion.
- [x] 164. **Bike Downhill Race.** Choose gears and when to brake on a twisty hill. Physics: friction and braking distance.
- [x] 165. **Water Balloon Fight.** Lob water balloons over a fence onto targets, a gentler version of Tank Duel. Physics: projectile motion.

### 9.12 Quality

- [ ] 166. Playtest the playground games with pupils aged 8–12, using [docs/PLAYTEST.md](./docs/PLAYTEST.md).
- [ ] 167. Run the manual accessibility checks on the playground games (keyboard only, screen reader, colour-blindness simulator).

## Phase 10: Games Arcade

**Goal:** give the app a real games section. The games should be beautiful and full of character, so that children aged about 7–12 pick them for fun and learn the physics as a side effect. Each game is placed in a new top-level **Games** section and also on the page of every physics topic it teaches.

### Why the Phase 9 games still feel dry

The physics in Phase 9 is right, but the games sit inside the same page as the labs (`LiveGamePage`). The canvas is surrounded by sliders, measurement grids and long text, the art is flat shapes, there are no characters, and each game has only three levels. Children can only find the games through the Physics Worlds, which are laid out like a syllabus. Phase 10 fixes the frame first (10.1) and then builds new games inside it.

### Design bar for every arcade game

- **Play first, numbers later.** The stage fills the screen. There are no sliders during play: you drag, swipe, tap, hold or tilt. A "How it works" panel shows the numbers, the formula and the graph after a level, or whenever the player opens it.
- **The physics decides.** Every win and every failure comes from a tested model in `src/physics`, with a fixed time step on `SimulationEngine`. Exaggerations needed to make something visible (time scale, sizes) are shown on screen and documented, and are never presented as real.
- **Predict, disguised as play.** Before the big moment the player places a "guess marker" (where will it land, which tower falls first). A good guess earns a bonus star.
- **Juice and character.** An original cast of characters, animated sprites, parallax backgrounds, particles, squash and stretch, small screen shakes, music and sound effects. Every effect has a reduced-motion version, and colour is never the only signal.
- **Short and replayable.** A level lasts 30–90 seconds. Each game has 10–15 levels on a small illustrated level map, with stickers to collect and an optional "hard mode" that brings in the real numbers.
- **Readable for 7-year-olds.** Short sentences, icons, a "read it to me" option (speech synthesis) and no reading needed during play.
- **Same standards as before:** offline, keyboard and touch, catalog entry with PRD topics, a test that every level can be won and that each failure state can happen, and each game in its own lazily loaded chunk within the 60 kB gzip budget, art included.

### 10.1 Foundations: the Games section and the arcade shell

**Status (2026-11-30):** 168–174 are done, along with **187 Kingfisher Dive**, built as the pilot game that tests the shell. Where the work differs from the plan:

- **168:** the hub also lists the 30 Phase 9 playground games (marked "Playground"), so it is not nearly empty before the new games exist. They still open on their current pages until task 213 moves them into the shell. Filters are kept in the address (`/games?world=optics`).
- **169:** arcade games are a separate list, `ARCADE_GAMES` in `src/data/games/arcadeCatalog.ts` (catalog kind `arcade`), not entries in `PHYSICS_WORLDS`. This keeps the world maps, "complete every game" achievements and world progress unchanged. `findCatalogEntry` finds arcade games too. The strips (`PlayGameStrip`) show both arcade and playground games.
- **170:** the HUD is drawn as accessible HTML on top of the stage, not painted into the canvas, so screen readers can read it. Games draw on a fixed 960 × 540 stage and the shell scales it. The prediction step is built in: a game can ask for a guess marker before the level, and a good guess earns a bonus star. On screens narrower than 700 px, the title, level map, results and pause panels sit below the picture instead of covering it.
- **171:** art is data (`ArtPart` lists) drawn both on canvas and as SVG, so the game cards, stickers and characters use the same art as the games. The arcade palette is new (`art/themes.ts`) instead of an extension of `scenery.ts`, and a test checks every label colour pair for contrast.
- **173:** a "Read it to me" button (speech synthesis) reads goals and results aloud. Games can send sound events from their pure step function; the shell plays each one once.
- **174:** won levels are saved as ordinary game results with the id `<game>@<level>`, and skipped levels as "abandoned". This means IndexedDB and Supabase sync needed no schema change. The store keeps them in `levelResults`, apart from `results`, so they never count as extra games. Lost tries towards "skip this level" are counted only within the current visit. The daily-challenge reward is a daily sticker for each day the daily challenge was done, plus a new "Arcade explorer" challenge (win three arcade levels).
- **Performance:** first-visit scripts are 129.4 of the 130 kB gzip budget (127.2 kB before this work). About 1 kB is new code in the catalog and store; the rest comes from the build now splitting the first-visit code into four chunks instead of two. Task 216 should deal with this before more games are added.

- [x] 168. **Games section.** Add a "Games" item to `PRIMARY_NAVIGATION` with the route `/games`. The hub has big illustrated game cards, a "Continue playing" row, a featured game of the week, and filters by world, topic, age and play time. Classic games and labs stay in Physics Worlds.
- [x] 169. **Games on topic pages.** Add an `arcade` entry type to the catalog, linked to `PHYSICS_TOPICS`. Each world page and each Knowledge Base topic page (`KnowledgeEntryPage`) shows a "Play a game about this" strip. A test checks that every arcade game appears in `/games`, on its world page and on every topic page it is tagged with.
- [x] 170. **Arcade shell (`src/game-engine/arcade`).** A full-screen, landscape-friendly stage with an in-canvas HUD (score, stars, lives, pause), a title screen, a level map, a pause menu, a results screen with a celebration, and the "How it works" panel. It runs on `SimulationEngine` with a fixed step, cleans up on unmount, and offers a fullscreen and orientation hint on phones.
- [x] 171. **Art kit (`src/game-engine/arcade/art`).** Vector sprites drawn in code (no large image files), a sprite animation and tweening helper, parallax layers, a particle system, camera pan, zoom and shake, and day, night, space and underwater themes. It extends the palette in `scenery.ts`, is checked for contrast, and includes a reduced-motion version of every effect.
- [x] 172. **Cast of characters.** Four original hosts who appear across the games and in the Games hub, each with idle, happy, surprised and "oops" animations: Pip the robot inventor, Nova the space fox, Bubbles the octopus scientist and Ember the little dragon. Each world has one host who introduces its games in one or two spoken or written lines.
- [x] 173. **Music and sound.** Short music loops and a sound-effect kit made with Web Audio, so they work offline with no audio files. Separate music and effects volumes, a global mute, and sound never as the only feedback.
- [x] 174. **Collect and come back.** A sticker album in Profile (one sticker set per game), a level map with gentle unlocking (a "skip this level" option appears after three tries), and sticker rewards in the daily challenge. Progress is stored in IndexedDB and synced like other progress.

### 10.2 Mechanics

**Status (2026-11-30):** all five games are done. Their physics has its own tested modules in `src/physics/mechanics`: `trebuchet.ts` (rigid-lever swing, RK4, energy conserved), `spinningTop.ts` (cord work → spin, exact spin-down, sleeping-top stability limit), `stacking.ts` (centre-of-mass tipping), `pulleys.ts`, `stepPendulum` (full nonlinear pendulum) and the tangent velocity and centripetal force in `circular.ts`. Tests in `tests/games/mechanicsArcade.test.ts` play every level with a sensible strategy and show that typical mistakes lose. Where the games differ from the plan:

- **175 Pumpkin Launcher:** you drag a release pin on the arc (as on a real trebuchet) instead of tapping at the right moment. The swing lasts about half a second, which would test reflexes, not physics. The pin sets the launch angle, and the game shows the tangent direction.
- **176 Spinning Top Arena:** there is no nudging and the tops don't bump into each other; the duel is decided by the design and by how far you pull the cord. Time runs 6× faster, as the stage says. Stars measure how close your design comes to the best possible one, and when the rival falls first your remaining spin is worked out exactly.
- **177 Sky Crane Stacker:** the crane climbs as the tower grows, and a dashed plumb line shows the tower's centre of mass.
- **178 Sling Toss Festival:** your hand keeps the bag on a perfect circle while it whirls. A red arrow shows the tangent, and a "hand pull" meter shows m v²/r.
- **179 Pulley Pals:** you choose the number of rope segments with More and Fewer buttons rather than by dragging rope. The battery budget is the energy needed with the fewest workable pulleys, plus 3–15 %.
- **Shell:** the HUD gained a meter (battery, spin, hand pull).
- **Performance:** the full arcade catalog no longer loads on the first visit. `findCatalogEntry` uses a small title index (`arcadeTitles.ts`, kept in step by a test). First-visit scripts went from 129.4 to 129.2 kB gzip with six games, and each game is a 4–5 kB lazy chunk.

- [x] 175. **Pumpkin Launcher.** Build a trebuchet, choose the counterweight and the release point, and fling pumpkins at a scarecrow fort. *Play:* drag the counterweight, then tap to release. *Physics:* potential energy of the counterweight becomes kinetic energy, then projectile motion (a hinged-lever model). *Topics:* `energy`, `rotation`, `motion`.
- [x] 176. **Spinning Top Arena.** Design a top (rim mass, radius) and pull the cord. The last top spinning wins the bout. *Play:* swipe to pull the cord, then tilt or drag to nudge your top. *Physics:* moment of inertia, angular momentum and friction torque. *Topics:* `rotation`, `momentum`, `friction`.
- [x] 177. **Sky Crane Stacker.** A swinging crane hook drops building blocks. Stack the tallest tower that does not topple. *Play:* tap to drop at the right moment of the swing. *Physics:* pendulum motion, centre of mass over the base, and equilibrium. *Topics:* `equilibrium`, `forces`.
- [x] 178. **Sling Toss Festival.** Whirl a sling and let go at the right moment to land beanbags in moving baskets. *Play:* circle your finger to whirl, lift it to release. *Physics:* circular motion and centripetal force; the bag flies off along the tangent. *Topics:* `circular-motion`, `velocity`.
- [x] 179. **Pulley Pals.** Help Pip lift crates onto warehouse shelves before the robot's battery runs out, by choosing pulley systems. *Play:* drag ropes onto pulleys, then hold to pull. *Physics:* work, power and mechanical advantage (pull with less force over a longer rope). *Topics:* `work-power`, `forces`.

### 10.3 Electricity & Magnetism

**Status (2026-11-30):** all four games are done. New tested physics in `src/physics/electromagnetism`: `magnetForce.ts` (facing dipoles, F ∝ 1/d⁴, with the matching energy), `dynamo.ts` (ε = kω, appliances in parallel, exact electrical braking, full energy accounting), `stepChargeInField` and `calculateElectricPotential` in `electrostatics.ts` (energy conserved), and `calculateParallelSpeed` (helix along B, checked with the existing Boris pusher). Tests in `tests/games/electromagnetismArcade.test.ts` win every level with a sensible strategy and show that typical mistakes lose. Where the games differ from the plan:

- **180 Maglev Dash:** you hold Pull or Push for all the track magnets together instead of tapping magnets one by one. Fixed magnets can't speed a train up overall (the magnetic force is conservative), so the game is about switching in time with the train: pull in, push out. Braking is the reverse, and a slow train is caught by the station magnet. Eddy-current drag sets a top speed of about 1.5 m/s, and the time limits are based on that.
- **181 Dynamo Disco:** a pedal stroke adds a fixed amount of angular momentum (taps rather than rhythm). Going above 14.5 V makes the lights flicker, and stars count flickers. That teaches not to pedal flat out with little plugged in; spinning up before switching appliances on also helps.
- **182 Spark Soccer:** a brute-force search showed that one charge can only bend the ball one way. So the matches that go round a defender, the wall and the charged keeper give two charges, and the goal is 4 m wide. Charges can't be placed within 3 m of the kick spot, where they would simply re-aim the kick. In the keeper match, a minus charge beside the keeper cancels its field (a dipole).
- **183 Aurora Guardians:** first I simulated the full planetary dipole (3D Lorentz-force orbits, Boris pusher). It showed what real physics says: the field turns the solar wind away or traps it in belts, and almost none reaches the poles. (Real aurorae are fed through the magnetotail, which a game can't model honestly.) So the game models the region near a pole, where the field is nearly uniform. There the motion is an exact helix along the field, and you turn and strengthen the field lines to lead particles to the polar sky. Field power costs ∝ B², so "maximum field" is not the answer. Electrons spiral the other way, in smaller circles. The model's limits are written out in "How it works".

- [x] 180. **Maglev Dash.** Flip electromagnets along the track between attract and repel to speed a maglev train through stations and stop it exactly at the platform. *Play:* tap magnets to flip them. *Physics:* like poles repel, unlike poles attract, and the force falls off with distance. *Topics:* `magnetic-fields`, `forces`.
- [x] 181. **Dynamo Disco.** Pedal a bike dynamo to the beat to power the lights, the speakers and a smoke machine at a forest party. *Play:* tap or press keys in rhythm. *Physics:* electromagnetic induction (faster spin gives more voltage), and more appliances take more current. *Topics:* `electromagnetic-induction`, `voltage`, `current`.
- [x] 182. **Spark Soccer.** Place plus and minus charges on the pitch to curve a charged ball into the goal past defenders. *Play:* drag charges into place, then tap to kick. *Physics:* Coulomb's law and electric field lines (shown faintly). *Topics:* `electric-charge`, `electric-fields`.
- [x] 183. **Aurora Guardians.** Solar-wind particles stream at a planet. Shape its magnetic field so they spiral to the poles and paint aurorae instead of hitting the cities. *Play:* drag to bend and strengthen the field. *Physics:* the Lorentz force makes charged particles spiral along field lines. *Topics:* `lorentz-force`, `magnetic-fields`.

### 10.4 Thermodynamics

**Status (2026-11-30):** all three games are done. New tested physics in `src/physics/thermodynamics`:
- `popcorn.ts`: a pan heated by the flame and losing heat by convection and radiation; kernels with a skin and a core; steam pressure from Clausius–Clapeyron, which bursts a 0.93 MPa hull at 176 °C.
- `meltingIce.ts`: the sunshine arc, McAdams convection h = 5.7 + 3.8 v, conduction from the ground, and melting by Q = m L.
- `hardDiskGas.ts`: a 2D hard-disk gas with a diffuse thermal floor, a piston under gravity, a partition with a door, and the mixing entropy.

Tests in `tests/games/thermodynamicsArcade.test.ts` win every level with a sensible strategy and show that typical mistakes lose. Where the games differ from the plan:

- **184 Popcorn Party:** the flame is a knob (Hotter and Cooler, or drag the slider), and time runs 5× faster. A kernel keeps its place in the pile until you shake the pan, so a full pan needs shaking. A flame left on full scorches kernels in a light pan, and a flame that is too low never pops any. The heavy cast-iron pan teaches that a bigger heat capacity heats more slowly; for a uniform pan the temperature it settles at doesn't depend on the mass, so the game doesn't claim an "overshoot".
- **185 Ice Palace Keeper:** it plays like tower defence with four slots: the roof (a parasol or shiny foil), the west and east sides (a snow wall or a fan) and the floor (a straw mat). The heat arrows show the watts coming in by each route. Stars count the coins' worth of defences standing at once, compared with a par found by checking every placement. The fan is honest: it helps only on the side of a cold ice cave (that air mixes half and half with the day's air on the way), while on the warm side it blows warm air harder and melts the palace faster. On one day the wind turns at noon, so the snow wall has to move.
- **186 Molecule Mosh Pit:** there are eight rounds of three kinds. In the cake rounds, heating the floor lifts the piston to h ≈ N k T / (M g); the critters take up room, so the piston floats a little higher than this, and with 30 to 45 critters it jiggles by about 1/√N. The cake must rest at the shelf for 2.5 s without touching the ceiling. In the mixing round, opening the door mixes the colours and they stay mixed. In two "Maxwell's demon" rounds you hold the door for the right critters, sorting them by colour or by speed (a hot side and a cold side, judged only while the door is shut). "How it works" explains why a real demon would have to pay for its memory.

- [x] 184. **Popcorn Party.** Heat pans of kernels on a camp stove for a queue of hungry animals: pop them all without burning any. *Play:* hold to turn up the flame, shake to stir. *Physics:* Q = mcΔT, heat transfer through the pan, and steam pressure inside a kernel popping it at about 180 °C. *Topics:* `heat`, `specific-heat`, `temperature`.
- [x] 185. **Ice Palace Keeper.** Keep a snow queen's ice palace from melting through a sunny day by placing shades, reflective panels, snow walls and fans. *Play:* drag defences into place, tower-defence style. *Physics:* conduction, convection and radiation, and melting needs latent heat. *Topics:* `heat-transfer`, `thermal-equilibrium`.
- [x] 186. **Molecule Mosh Pit.** Gas molecules are bouncy cartoon critters in a box. Heat them to lift a piston carrying a cake to the top shelf, then open a door and watch two colours mix, which never unmix on their own. *Play:* hold the flame, drag the door. *Physics:* kinetic theory (temperature as average kinetic energy), gas pressure, and entropy. *Topics:* `temperature`, `entropy`, `thermodynamic-laws`.

### 10.5 Optics & Light

**Status (2026-12-01):** all four games are done (187 Kingfisher Dive was built in 10.1). New tested physics in `src/physics/optics`:
- `colourVision.ts`: spectra sampled from 380 to 720 nm and three cone sensitivities (smooth bumps peaking at the real 566, 541 and 442 nm). Lights add, filters multiply, two colours match when the L, M and S signals match, and `solveLampMix` finds the red–green–blue mix with the same signals (a metamer).
- `telescope.ts`: a Keplerian telescope. The objective's image is at dᵢ from the lens equation, the focus is at L = dᵢ + f_e, the magnification is dᵢ / f_e, and the light leaving the eyepiece has vergence V = 1/f_e − 1/s. Blur = defocus × beam width, and the exit pupil sets the surface brightness.
- `kaleidoscope.ts`: images in two hinged mirrors by repeated reflection (two chains that stop behind a mirror). There are 360°/θ − 1 images; for an odd n the pattern closes only on the bisector, and angles that don't divide 360° leave a seam.

Tests in `tests/games/opticsArcade.test.ts` win every level, check that only the intended answer works, and show that typical mistakes lose; `tests/physics/arcadeOptics.test.ts` covers the models. Where the games differ from the plan:

- **188 Stage Light Show:** the dials have five notches (0–4), and a dress matches the sketch within 4 % in cone signals. A test shows that only the exact setting matches, so near misses don't count. The colours are judged by the cone model, not by screen RGB, and the screen draws each colour as its own red–green–blue metamer. Before each level the curtain is closed and you guess the colour of the rehearsal lights on a colour strip. A wrong Show gives a hint that names the lamp to change. Pure spectral colours (such as sodium yellow) are not used as targets, because five-notch dials can only come within about 12–20 % of them; "How it works" explains metamers instead. The encore uses one white light with yellow, cyan and magenta gels.
- **189 Star Spotter Telescope:** the big lens stays at the end of the tube and you slide the eyepiece; only the distance between the lenses matters. For fine focus, you drag the round view sideways (0.2 mm per pixel) or hold ← →. On a phone, In and Out buttons would have covered the tube. The guess is where the eyepiece must go. A photo can be blurry, too small (the creature must look at least 2° wide), too zoomed in (the whole planet must fit in the 50° view) or too dim (faint objects need at least 20 % of their naked-eye surface brightness). A test enumerates the lens pairs that work on each target. The view is drawn upside down, as a real telescope shows it. Two targets are nearby (15 m and 25 m), so the eyepiece must go farther out than f_o + f_e.
- **190 Kaleidoscope Studio:** the sticker sits on the bisector, so odd patterns (3, 5, 9) close too. Your drawing is reflected point by point. The mirror turns in whole degrees, by dragging its handle or holding Narrower and Wider. You guess the angle on the protractor. Ta-da! checks both the number of copies and that the pattern has no seam. Near the right angle the last two images almost overlap; the hint says "Almost… a seam" rather than telling you to open or close the mirrors. Each reflection keeps 92 % of the light, so far copies look dimmer.
- **Performance:** each game is a 4.6–6.3 kB gzip lazy chunk, and first-visit scripts are 129.4 kB of the 130 kB budget (three more titles in `arcadeTitles.ts`).

- [x] 187. **Kingfisher Dive.** Dive for fish that look shallower than they are. Aim where the fish really is, not where it appears. *Play:* drag to aim the dive. *Physics:* refraction at the water surface (Snell's law, apparent depth). *Topics:* `refraction`.
- [x] 188. **Stage Light Show.** Mix red, green and blue spotlights to match the dancers' costumes, then add filters for the encore. *Play:* drag spotlights and their brightness dials. *Physics:* additive colour mixing, colour filters, and the eye's three types of cone. *Topics:* `light-spectrum`, `human-vision`.
- [x] 189. **Star Spotter Telescope.** Slide two lenses along a tube to bring alien planets into focus and spot hidden creatures on them. *Play:* drag the lenses, pinch to compare. *Physics:* focal length, the lens equation and magnification f_objective / f_eyepiece. *Topics:* `lenses`, `optical-instruments`.
- [x] 190. **Kaleidoscope Studio.** A creative toy: set the angle between mirrors and draw. Count the reflected copies to unlock new patterns. *Play:* rotate the mirrors, draw with a finger. *Physics:* the law of reflection and multiple images (360° / angle − 1). *Topics:* `mirrors`, `reflection`.

### 10.6 Waves & Sound

**Status (2026-12-01):** all four games are done. New tested physics in `src/physics/waves`:
- `resonanceEnvelope.ts`: the slowly changing size of a lightly damped, driven oscillator (rotating-wave approximation), stepped exactly for any time step, so an 800 Hz glass can run at 60 frames a second. Tests check it against direct integration of x'' + 2ζω₀x' + ω₀²x = F cos ωt and against the exact steady-state amplification.
- `superposition.ts`: phasor addition, the cancelling wave, the phase change along a path (−2πx/λ) and a switched-on travelling wave.
- `underwaterSound.ts`: 1500 m/s in seawater and 343 m/s in air, Thorp's seawater absorption, and the central beam through a gap (sin θ = λ / a).
- `pendulumWave.ts`: string lengths for a whole number of swings per show, L = g (Γ / 2πn)², and where each ball is in its swing.

Tests in `tests/games/wavesArcade.test.ts` win every level, show that typical mistakes lose, and check that only the intended answers work; `tests/physics/arcadeWaves.test.ts` covers the models. Where the games differ from the plan:

- **191 Opera Glass Smash:** the cat's note slides from 300 to 1300 Hz. A note within a few hertz of the glass's own note breaks it, and the window comes from the damping. The glasses have damping ratios of 0.005–0.012: real crystal rings longer and breaks only within a fraction of a hertz, which nobody could find with a slider. The wobble is shown 40× slower, because a real glass reaches its biggest wobble in a blink; both are stated in "How it works". Tapping a glass makes it ring at its own note, and the waves drawn from the cat and from the glass are spaced λ = v / f apart, so matching them gets the pitch close. Breath (10 s per level) limits sweeping. In some levels Grandma's glasses must not break, so lingering on a nearby note loses. Bigger glasses are drawn with lower notes. The guess is the note on the slider.
- **192 Monster Hush:** the roar is a 110 Hz tone shown 110× slower (one cycle a second), so the waves visibly travel along the path. You drag the crest of a blue "hush wave" in a one-cycle panel: left and right set the timing, up and down the size. The baby's sleep drains with whatever sound is left above a quiet level. Monsters get louder, creep closer (which shifts their phase) or join in. In one level two monsters half a wavelength apart already cancel, until one stops. The horn sits by the cradle and switches on when a roar arrives; changes to it take effect at once, and the Doppler shift of a moving monster is left out. The guess is where the hush wave's crest should go.
- **193 Whale Post:** one delivery per level, three songs, and a log-scale pitch slider from 20 to 2000 Hz. A song can fail for four reasons: too slow (only the medium changes the speed, never the pitch), too faint (Thorp absorption above a dB budget), missing the friend behind a gap, or reaching an eavesdropper inside the beam. Two levels are sung in air, where the same note has a 4.4× shorter wave. The map is top-down and not to scale, but the gap and the drawn waves are. The guess is a working note.
- **194 Pendulum Wave Show:** each string snaps to the length for a whole number of swings (12–24) in a 30 s show, so the levels are about choosing swing counts rather than millimetres. The show runs the full pendulum equation from 8° at 4× speed and checks the pattern at the picture moments (½, ¼, ⅓, ⅙), within a quarter of a swing. After a failed show, each ball gets a hint (shorter or longer string) from the nearest working swing count. The guess is which ball swings fastest.
- **Shell:** to keep the HUD on one row on phones, these games show only a meter (breath, sleep) or lives.
- **Performance:** each game is a 4.2–5.3 kB gzip lazy chunk. First-visit scripts are 129.5 kB of the 130 kB budget, so task 216 is due before many more games are added.

- [x] 191. **Opera Glass Smash.** Help a singing cat find the exact note that makes each glass ring louder and louder until it shatters. *Play:* slide the pitch, hold to sing. *Physics:* natural frequency and resonance; a damped, driven oscillator decides whether the glass breaks. *Topics:* `resonance`, `frequency`.
- [x] 192. **Monster Hush.** Monsters roar at a sleeping baby dragon. Send "anti-waves" that cancel each roar before it reaches the cradle. *Play:* drag to set the timing and size of your wave. *Physics:* superposition and destructive interference; amplitude and phase. *Topics:* `wave-interference`, `amplitude`.
- [x] 193. **Whale Post.** Deliver whale songs across the ocean and through the air to friends. Choose the pitch so messages arrive in time and fit through gaps. *Play:* tap to sing, slide the pitch. *Physics:* wave speed in water and in air, and λ = v / f. *Topics:* `wave-propagation`, `wavelength`, `sound`.
- [x] 194. **Pendulum Wave Show.** Tune a row of pendulum lengths so the swinging balls make snakes, ripples and other patterns that match a picture. *Play:* drag each bob up or down. *Physics:* the period T = 2π√(L/g) depends on length only. *Topics:* `frequency`, `wave-propagation`.

### 10.7 Astronomy

**Status (2026-12-01):** all four games are done. New tested physics in `src/physics/astronomy`:
- `satelliteLaunch.ts`: a fixed-step two-body stepper (velocity Verlet with sub-steps, energy conserved) and `predictLaunch`, which reads a launch's fate from its orbital elements: a lasting orbit, a fall into the air, leaving radio range while still bound, or escape. When a path both dips into the air and leaves range, the direction of motion decides which comes first.
- `eclipses.ts`: the lit fraction (1 − cos E)/2 and the named phases; umbra and penumbra radii by similar triangles from the real sizes of the Sun and Moon (the Moon's umbra is about 375 000 km long, so it reaches Earth at perigee but not at apogee, where you see a ring of fire); the sky seen from any point (the overlap of the two discs); eclipse seasons from the Moon's 5.145° tilt (solar eclipses within about ±17° of a node, lunar within ±11°); the 30.7° monthly turn of the Sun line past the nodes; and the shadow's speed over the equator (about 0.55 km/s at perigee).
- `stellarLives.ts`: L ≈ M^3.5, t ≈ 10 Gyr · M^−2.5, R ≈ M^0.8 and T ≈ 5772 K · M^0.475, the colour from the spectral class, a giant phase of a tenth of the main-sequence life, and the three endings (white dwarf below 8 M☉, neutron star to 25 M☉, black hole above). The accuracy (about a factor of two from 0.3 to 40 M☉) is documented.
- `blackHoleFlight.ts`: the Paczyński–Wiita pull GM/(r − r_s)² (tests check the last stable orbit at 3 r_s and the marginally bound one at 2 r_s), RK4 flight with thrust and sub-steps that shrink near the hole, and the ship's clock rate √(1 − r_s/r) · √(1 − v²/c²).

Tests in `tests/games/astronomyArcade.test.ts` win every level (Satellite Juggler with aims searched from the physics, Black Hole Courier with an autopilot) and show that typical mistakes lose; `tests/physics/arcadeAstronomy.test.ts` covers the models. Where the games differ from the plan:

- **195 Satellite Juggler:** the station really orbits (16 s a lap), so launches happen from a moving spot; a drag can start anywhere and the arrow always runs from the station to the finger. A faint dashed arrow shows the station's own speed, which is the circle speed. Radio range ends the map: a bound satellite that leaves it is "lost" (the message says it would come back), and one faster than escape speed escapes for ever. Orders include a perfect circle (stretch at most 0.08), dipping to a low ring, climbing to a high ring, junk belts to avoid, and escapes towards a comet, which need the station at the right point of its lap. Satellites don't pull on or bump into each other. Stars count wasted launches.
- **196 Eclipse Chaser:** two kinds of level. Six sky levels: drag the Moon round Earth to show phases (within 15°), then use Next month to wait for an eclipse season; a lined-up new or full moon out of season costs no try and the side view shows the Moon passing above or below. At the Moon's average distance a central solar eclipse is annular, which the game says. Four chase levels on a flat 4000 km map with time ×180: fly Nova's plane (250 m/s) into the umbra; the sky view is computed from the true disc sizes. Storms end the flight. Shadow Race needs 9 minutes of totality, more than any spot on the ground gets, so you must fly along with the shadow.
- **197 Star Garden:** seeds come in set masses (0.3 to 40 M☉) and every star is planted at the same moment. Grow runs a stretched (logarithmic) cosmic clock from 100 000 years to the photo; hold the stage (or F) to speed it up. The photo must match the order exactly, and a test lists every garden that does. Red giants appear while the stars grow but are never ordered, because a tenth of a life is too short a window to aim for. The guess is when a named seed runs out of fuel, on the clock.
- **198 Black Hole Courier:** time runs at real speed with r_s = 40 px and c = 200 px/s, which behaves like a black hole of about 20 000 Suns. The thrust is towards the held finger, or the arrow keys' directions; the engine stops adding speed at 0.3 c, so the "come back younger" orders are won by going deep, not by flying fast. A beacon catches a coasting ship and holds it until the engines fire, so you can wait deep without fuel and watch your clock fall behind. The base is 11 r_s out, so its own clock (the deadline clock) runs at 0.95 of a far-away clock, and all clocks are compared with it. The orbiting station moves faster than the engine allows, so you wait on its path. There are 8 levels.
- **Shell and art kit:** `drawWrappedLabel` (in `backdrop.ts`) wraps long messages over several plates instead of cutting them off, and `hideSun` on the space backdrop also leaves out the decorative ringed planet, so only bodies that pull are drawn. To keep the HUD on one row on phones, Star Garden shows only the photos left and Black Hole Courier only its fuel.
- **Performance:** each game is a 5.5–7.9 kB gzip lazy chunk; first-visit scripts are still 129.5 kB of the 130 kB budget.

- [x] 195. **Satellite Juggler.** Launch satellites from Nova's space station into orbit, keep as many circling at once as you can, and avoid crashes and escapes. *Play:* drag to set the launch speed and direction. *Physics:* circular orbit speed, ellipses, and escape velocity. *Topics:* `orbital-mechanics`, `gravity`, `escape-velocity`.
- [x] 196. **Eclipse Chaser.** Move the Moon around Earth to show the phases that are asked for, then fly to the right spot on Earth to catch a total eclipse. *Play:* drag the Moon, steer the plane. *Physics:* Sun–Earth–Moon geometry, phases and shadows (umbra and penumbra). *Topics:* `planetary-motion`, `gravity`.
- [x] 197. **Star Garden.** Plant star seeds of different masses and watch them grow, change colour and end their lives as white dwarfs, supernovae or black holes. Fill a galaxy to order. *Play:* drag seeds, fast-forward time. *Physics:* mass decides colour, brightness and lifetime (lifetime roughly proportional to M^−2.5, documented as an approximation). *Topics:* `stars`, `black-holes`.
- [x] 198. **Black Hole Courier.** Deliver parcels close to a black hole and back. Clocks near it tick slower, so you must beat the clock as seen from far away. *Play:* thrust and steer. *Physics:* the event horizon, escape speed, and gravitational time dilation (Schwarzschild factor). Motion uses a documented pseudo-Newtonian potential, and the limitation is stated. *Topics:* `black-holes`, `relativity`.

### 10.8 Modern Physics

**Status (2026-12-01):** all three games are done. New tested physics in `src/physics/quantum`:
- `opticalGrid.ts`: a single particle through a grid of 50/50 beam splitters (transmit 1/√2, reflect i/√2), mirrors (i), half-wave plates (−1) and absorbers, adding complex amplitudes along every path (steady source, every square a whole number of wavelengths). Eyes are which-path detectors: `measureGrid` splits into "seen here" and "not seen" outcomes with their Born-rule weights. Tests check the balanced Mach–Zehnder (all to one door), the phase plate swapping doors, a peek restoring 50/50, Elitzur–Vaidman detection of a blocker (¼ at the dark door) and conservation of probability.
- `twoSlit.ts`: I ∝ cos²(π d sin θ/λ) · sinc²(π a sin θ/λ), stripes λL/d apart, the hump's first dark at λL/a, an inverse-CDF sampler for single hits, the detector-on pattern (no cos² term), and an overlap measure for comparing patterns. With very narrow slits it agrees with the existing two-source `calculateScreenIntensity`.
- `quarks.ts`: charges in thirds of e, the colour-neutral rule (qqq, q̄q̄q̄, qq̄), names for the lightest well-known particle of each content, pair thresholds (u, d 0.135 GeV; s 0.987; c 2.984; b 9.399) and pair chances ∝ charge². A test runs every two- and three-card group and checks that every allowed one has a whole-number charge.

Tests in `tests/games/modernArcade.test.ts` win every level and show that typical mistakes lose; for Ghost Hide-and-Seek a test lists every way to fill the slots and checks that only the intended layouts win. `tests/physics/arcadeModern.test.ts` covers the models. Where the games differ from the plan:

- **199 Ghost Hide-and-Seek:** you tap a dashed room to cycle through the pieces in hand (splitter, mirror, half-wave plate, eye, both slants) instead of dragging them; the rooms you can use are marked. Whether a level is won depends on the exact chances, and the door the ghost uses on each release is then drawn at random from them, so the first release of a right build wins even if that ghost happens to use another door. "Peek" is an eye piece rather than a tap during the flight: when the ghost passes it, the eye looks, and the state collapses. One level is the Elitzur–Vaidman "sleeping cat": build it so door B can be reached only when the cat is there. 8 levels.
- **200 Double-Slit Paintball:** drag a slit up or down for the spacing, a knob for the width and the gun's dial for the voltage (λ = h/√(2meV)); a toggle eye switches on a which-slit detector. Every dot is drawn from the exact intensity, and after 600 dots the pattern is judged by its overlap with the target (85 % over the middle two-thirds of the wall). That allows about ±5 % in spacing and ±10 % in voltage; settings snap to notches (0.05 µm, 0.02 µm, 10 V). Different settings can give the same pattern (faster electrons with closer slits), as in a real experiment. 8 levels.
- **201 Particle Zoo:** cards are kept in ten fixed stacks with counts (u, d, s, c, b and their antiquarks) instead of a hand, because low-energy smashes make mostly u ū pairs and a hand filled up with unwanted cards. Each smash makes one pair and uses its collision energy from a power budget, so smashing just above the needed threshold goes furthest. A quark combined with its own antiquark, if not ordered, turns into light and is used up (π⁰ → two photons). Groups that can't exist are explained; they cost a star, not a life. Cards stand for quarks seen in the collision; the game says that real quarks never fly out alone. 8 levels.
- **Performance:** each game is a 5.2–6.1 kB gzip lazy chunk; first-visit scripts are 129.6 kB of the 130 kB budget (three more titles).

- [x] 199. **Ghost Hide-and-Seek.** A quantum ghost can be in several boxes at once. Arrange beam splitters and mirrors so the ghost always comes out at the door you want, then peek and watch it pick one box. *Play:* drag optical pieces, tap to peek. *Physics:* superposition and measurement, using exact Mach–Zehnder amplitudes. *Topics:* `quantum-superposition`, `quantum-mechanics`.
- [x] 200. **Double-Slit Paintball.** Fire electrons one at a time through slits at a wall. Dot by dot, stripes appear. Choose slit widths and spacing to paint the target pattern. *Play:* hold to fire, drag the slits. *Physics:* each hit is drawn from the true two-slit intensity, showing wave–particle duality. *Topics:* `wave-particle-duality`, `diffraction`.
- [x] 201. **Particle Zoo.** Smash particles in a mini collider to collect quark cards, then combine quarks into protons, neutrons and other particles whose charges add up to a whole number. *Play:* card-combining puzzle. *Physics:* quark charges, conservation of charge and the structure of hadrons. *Topics:* `particle-physics`, `atomic-structure`.

### 10.9 Fluid Mechanics

**Status (2026-12-02):** all four games are done. New tested physics in `src/physics/fluids`:
- `waterRocket.ts`: pumping squeezes outside air in at constant temperature, P = P_atm (V + n V_stroke)/V; the push expands it adiabatically (γ = 1.4); Bernoulli gives the water speed u = √(2ΔP/ρ) and the thrust T = 2AΔP; the coast has quadratic drag; RK4 with fixed steps (0.2 ms while water flows). Tests check the start acceleration, the leftover water of an overfilled bottle against the adiabatic formula, a best fill near a third, and step convergence (under 0.5 %).
- `fountains.ts`: Torricelli's v = √(2gh/(1 + K)), the rise h/(1 + K) and the jet's landing point.
- `kite.ts`: a kite on a rigid line (one degree of freedom, the elevation φ) with lift and drag from the existing finite-wing formulas, a sharp stall, apparent wind from the kite's own motion, line tension, and the stable equilibrium tan φ = (L − mg)/D.
- `stokes.ts` gains the exact fall from rest with added mass, v = v_t(1 − e^(−t/τ)), and its fall time.

Tests in `tests/games/fluidsArcade.test.ts` win every level through the game's own controls and show each failure; `tests/physics/arcadeFluids.test.ts` covers the models. A draw smoke test runs every level's drawing code against a stand-in canvas. Where the games differ from the plan:

- **202 Water Rocket Club:** the swipe sets the launch angle (5° steps) and letting go launches; the water level and pump work by drag, tap or hold. A safety valve stops at 4 bar, and "Tired arms" allows only 6 strokes, which moves the best fill above a third. Changing the water after pumping lets the air out. The model leaves out the short puff of air after the water runs out, as stated in "How it works". 10 levels.
- **203 Splash Fountain Park:** tapping a fountain cycles its pipe (capped, wide, narrow) instead of dragging pipe pieces. Wide pipes count as perfect (K = 0) and a narrow one as K = 1, a documented simplification. Every fountain shares one tank, so most parks are solved by one tank height and the right pipes; "Uphill splash" has exactly one answer. 10 levels.
- **204 Kite Festival:** the player sets the bridle tilt (the kite's angle to its line), not the angle of attack directly. With the angle of attack held fixed, the model behaved like a power kite that speeds up crosswind and snapped its line in a gentle breeze. With a bridle, the angle of attack is tilt − elevation (plus the effect of the kite's own motion), so a climbing kite steadies itself and a kite tilted too far near the ground stalls, as real single-line kites do. An angle-of-attack gauge shows the stall zone. The "How it works" text explains lift as turning the airflow, not the equal-transit-time story. 8 levels.
- **205 Potion Racers:** tapping a tube pours the next potion in, instead of dragging bottles. The potions are castor oil, glycerol, honey and two silicone oils; a thin silicone oil was dropped because Stokes' law would not hold in it (Reynolds number up to 25), and a test checks Re < 1 for every marble in every potion it can meet. Race goals are an order, an hourglass window, a photo finish (within 10 %) and "both reach the bottom" (a nylon bead floats in glycerol and honey). The race is shown fast-forwarded with the true clock on screen. 8 levels.
- **Phones:** the fountain park is drawn at 22 px per metre so every fountain stays clear of the touch button, and the kite's tilt slider and gauges sit above the touch buttons.
- **Performance:** each game is a 5.2–6.6 kB gzip lazy chunk; first-visit scripts are still 129.6 kB of the 130 kB budget.

- [x] 202. **Water Rocket Club.** Choose how much water to fill and how many pump strokes to give, then launch bottle rockets to land on target pads. *Play:* drag the water level, tap to pump, swipe to launch. *Physics:* air pressure pushing water out gives thrust (Newton's third law); there is a best fill level. The model's simplifications are documented. *Topics:* `pressure`, `newtons-laws`.
- [x] 203. **Splash Fountain Park.** Design pipes and the height of the water tank so the fountains reach the right heights to splash every visitor in the water park. *Play:* drag pipes, raise or lower the tank. *Physics:* pressure grows with depth, and Torricelli's law gives v = √(2gh). *Topics:* `pressure`, `fluid-dynamics`.
- [x] 204. **Kite Festival.** Fly a kite through gusts to collect ribbons without stalling or crashing it. *Play:* drag the line to change the angle of the kite. *Physics:* lift and drag depend on the angle of attack and the wind speed. The explanation avoids the false "equal transit time" story. *Topics:* `aerodynamics`, `bernoulli`.
- [x] 205. **Potion Racers.** Drop marbles through bubbling potions of different thickness so they arrive at the cauldron floor in the right order. *Play:* drag potions into the tubes, tap to drop. *Physics:* viscosity, drag and terminal velocity (Stokes' law). *Topics:* `viscosity`, `density`.

### 10.10 Nuclear Physics

**Status (2026-12-02):** all three games are done. New tested physics in `src/physics/nuclear`:
- `chainReaction.ts`: a seeded, stochastic 2D neutron chain. A neutron that hits a fuel bumper causes fission with a fixed chance (otherwise it scatters); each fission gives 0–6 prompt neutrons with the measured U-235 probabilities (mean 2.41); rods absorb and wall gaps leak. k is measured as neutrons born ÷ neutrons lost. Tests check the mean ν, neutron bookkeeping (born − lost = change), reproducibility from the seed, and that rods turn k > 1 into k < 1.
- `shielding.ts`: Geiger's alpha range in air and Bragg–Kleeman ranges in solids, the Katz–Penfold beta range with empirical absorption, and narrow-beam gamma attenuation with NIST μ/ρ for Cs-137 and Co-60 gammas. Ranges add up across a stack of layers (two 3 mm aluminium plates stop 2.28 MeV betas, though one does not).
- `reactions.ts`: Q-values from the measured atomic masses in `nuclides.ts`, with checks that Z and A are conserved; nine reactions (D–T, D–He-3, p–Li-7, n–Li-6, triple-alpha, U-235 fission to Ba-141 + Kr-92 + 3n, and three energy-costing splits). Tests compare them with the textbook values.

Tests in `tests/games/nuclearArcade.test.ts` win every level through the game's controls (a market solver finds the recipes) and show each failure; `tests/physics/arcadeNuclear.test.ts` covers the models. Where the games differ from the plan:

- **206 Chain Reaction Pinball:** the flippers are the control rods: hold the left or right half of the core (or its button) to push that bank in, and it springs back out when released. On/off switches were too coarse to hold the power steady. Every level grows to a meltdown when left alone and goes dark with both banks held, and a test checks both. All neutrons are prompt, and the assumptions say that real reactors are controllable because of delayed neutrons. The guess is where the power meter will be after 3 s untouched; runs are seeded, so the answer is exact. 8 levels.
- **207 Radiation Goalie:** shields are dragged from a tray or placed with tap-then-tap, three slots per lane. The sources are real nuclides with their real ray energies, but they decay with a game half-life of a few seconds (stated on screen and in "How it works"). Each lane shows its real distance, and alphas from a source 10 cm away fade out in the air without a shield. Gammas are thinned at random with the exact transmission, so a few can get through even thick lead. 8 levels.
- **208 Mass Magic Market:** nuclei are tapped onto the scale rather than dragged. Products go back on the shelf and can be used again (tritium bred from lithium, neutrons from fission). Splitting carbon, helium or oxygen is offered as a trap that costs energy, and the guess asks which pan will be heavier. The scale's tilt is exaggerated, and the result waits two seconds so the tip can be seen. 8 levels.
- **Performance:** each game is a 4.9–6.0 kB gzip lazy chunk; first-visit scripts are 129.7 kB of the 130 kB budget.

- [x] 206. **Chain Reaction Pinball.** Neutrons are pinballs. Uranium bumpers split and release more balls. Use control-rod flippers to keep the glow steady and power the town without a meltdown. *Play:* flipper buttons or tap the left and right sides. *Physics:* fission, neutron multiplication and the multiplication factor k (a stochastic model, simplified geometry). *Topics:* `nuclear-fission`.
- [x] 207. **Radiation Goalie.** A tower-defence game: stop alpha, beta and gamma rays with paper, aluminium and lead shields before they reach the plants in the greenhouse. *Play:* drag shields into lanes. *Physics:* the penetrating power of each kind of radiation, and decay over time. *Topics:* `radioactive-decay`.
- [x] 208. **Mass Magic Market.** Weigh the nuclei before and after fusing or splitting them on a magic scale. The missing mass becomes energy that lights up the market. *Play:* drag nuclei onto the scale. *Physics:* mass defect and E = mc², using measured nuclear masses. *Topics:* `mass-energy`.

### 10.11 Everyday Life

**Status (2026-12-02):** all four games are done. New tested physics in `src/physics/mechanics`:
- `miniGolf.ts`: a ball rolling with a constant rolling-resistance deceleration μ_r g (green 0.065, ice 0.012, sand 0.45), speeding up downhill at (5/7) g sin θ, bouncing off straight walls with restitution e, and caught by the cup below 1.3 m/s. Tests check the stopping distance v²/(2μg), the 5/7 factor, equal angles with e = 1, the Moon rolling g/g_Moon times further, lip-outs and water.
- `crashSafety.ts`: the passenger's stopping distance with a crumple zone, seatbelt and airbag (an unbelted passenger gains nothing from the crumple zone), and from it the time 2d/v and the average force m v²/(2d); the impulse m v never changes.
- `truss.ts`: the direct stiffness method with Gaussian elimination. A singular matrix means the frame is a mechanism (it folds). Member forces come out as tension or compression; tension is limited by knot strength, compression by Euler buckling π²EI/L².
- Sensor Spy Robot uses the existing `waves/echo.ts` (t = 2d/v) and `mechanics/sensors.ts` (E = I/d², g sin θ).

Tests in `tests/games/everydayArcade.test.ts` win every level through the game's own controls and show each failure; `tests/physics/arcadeEveryday.test.ts` covers the models. Where the games differ from the plan:

- **209 Mini Golf Planet:** 10 holes. A test plays every hole within par with the aim and strength keys. The winning shots were found by a search and are replayed exactly as a player's key presses would make them. The aim arrow shows direction and strength but no predicted path, because predicting the path is the game. On the Moon only gravity changes.
- **210 Egg Crash Buddies:** parts are tapped on the car (crumple zone length, seatbelt, airbag) within a coin budget, rather than dragged. Forces are averages at a steady deceleration, which the "How it works" panel says. The last test has exactly one answer: every part at once. 8 levels.
- **211 Sensor Spy Robot:** blocks are tapped into a program with a slot limit, so the sensor blocks are needed. Pip lifts the painting only when a block ends on its tile, so an echo move that rolls past it doesn't count. "Wait till lamp goes off" waits for the start of a dark spell. Waiting only until the reading dropped below the dark threshold could release Pip just before the next flash. Lamps add up by the inverse-square law, which forced a redesign of the two-lamp museum, where both lamps lit one corridor. 8 levels.
- **212 Treehouse Bridges:** sticks are tied peg to peg on a 0.5 m grid (tap-tap, drag, or the arrow keys and Space); the pegs on the tree trunks are fixed. The squirrels stand on each deck peg in turn, and a colour and label show the most strained stick. A test checks that the mirrored diagonals (squeezed instead of stretched) buckle under the squirrel family. The guess asks whether the row furthest from the deck is squeezed or stretched. 8 levels.
- **Phones:** the mini-golf cup in Pinball alley was moved out from under the Putt button, and the robot's messages sit between the museum and the palette.
- **Performance:** each game is a 4.8–6.3 kB gzip lazy chunk; first-visit scripts are 129.8 kB of the 130 kB budget. Task 216 must deal with the budget before more titles are added.

- [x] 209. **Mini Golf Planet.** Mini golf on courses with slopes, ice, sand, bouncy walls and a low-gravity moon hole. *Play:* pull back to putt. *Physics:* friction on different surfaces, energy loss in bounces, and the angle of reflection off walls. *Topics:* `sports-physics`, `friction`, `momentum`.
- [x] 210. **Egg Crash Buddies.** Design crumple zones, seatbelts and airbags so the egg passengers survive the test crash. *Play:* drag parts onto the car, tap to crash. *Physics:* impulse, so the same momentum change spread over a longer time means a smaller force. *Topics:* `transportation`, `momentum`.
- [x] 211. **Sensor Spy Robot.** Program Pip with sensor blocks (light, distance by echo, tilt) to sneak through a museum at night and return a lost painting. *Play:* a block-coding puzzle, then watch the run. *Physics:* how everyday sensors measure light, distance (echo timing) and tilt. *Topics:* `sensors`, `engineering-applications`.
- [x] 212. **Treehouse Bridges.** Build bridges between treehouses for squirrels from a limited pile of sticks. The weakest joint shows its strain in colour and with a label. *Play:* drag sticks between joints, tap to test. *Physics:* forces in trusses, tension and compression, and why triangles are strong. *Topics:* `engineering-applications`, `forces`, `equilibrium`.

### 10.12 Topics without a new arcade game

**Status (2026-12-02):** done. The decision is now data that the app and the tests use: `ARCADE_GAPS` in `src/data/games/arcadeGaps.ts` lists every PRD topic that no arcade game teaches, with a short reason for children and the classic or playground games that teach it instead. `tests/features/arcadeGaps.test.tsx` fails if the list and the catalog disagree (a topic gains an arcade game, or loses its last one), or if a named game is missing or not tagged with the topic. The Games hub now offers these topics in its topic filter. Choosing one shows a "No arcade game for … yet" note with the reason and links to the games in Physics Worlds that aren't already in the hub. Checking the original list against the catalog found:

- **Fusion and relativity** now have arcade games (Mass Magic Market and Black Hole Courier), so they are off the list.
- **Acceleration** was missing from the list: Maglev Dash teaches it ("a heavier train speeds up more slowly"), so the game is now tagged with it.
- **Optical interference, buoyancy and household physics** were missing from the list and are added.

Not every topic gets a new game in this phase:

- **Thermal expansion.** Everyday expansions are millimetres. A fun game would need exaggerated expansion and would teach the wrong scale. Railway Gap Engineer already covers it honestly.
- **Ohm's law, resistance and circuits.** These are better as puzzles than as action. Light Up the City and Circuit Builder cover them (Electromagnetic Crane adds resistance), and Dynamo Disco adds current and voltage.
- **Doppler effect, photoelectric effect, isotopes, nuclear structure.** Doppler Chase, Solar Power Plant and Isotope Puzzle already cover these in a playful way. They move into the arcade shell in task 213 instead of getting duplicates (AGENTS §7). Fusion is now in Mass Magic Market as well as Star Furnace.
- **Buoyancy.** Pirate Cargo Ship and Submarine Explorer already cover floating and sinking and move into the arcade in task 213; Ship Designer and Floating Challenge cover it in Physics Worlds.
- **Optical interference.** Soap Bubble Colours covers thin-film colours. Double-Slit Paintball shows the same two-wave interference, but with electrons, so it is tagged with wave–particle duality and diffraction rather than optical interference.
- **Household physics.** Kitchen Scientist covers it; the new everyday games went to sport, transport, sensors and engineering.
- **Quantum mechanics beyond superposition** (wave functions, uncertainty as a formula). Only the parts that can be shown exactly (Ghost Hide-and-Seek, Double-Slit Paintball) become games. Anything more would mean inventing mechanics that are not real.
- **Special relativity at speed.** Lightspeed Voyager already covers it. Black Hole Courier adds gravitational time dilation.

### 10.13 Bring the older kid games into the arcade

**Status (2026-12-02):** done for all 40 games: the 30 playground games (task 213) and the 10 flagship live games (task 214).

- **One adapter, no physics changes.** `arcadeFromLive` (`src/game-engine/arcade/fromLive.ts`) runs a live game's own step, verdict, stars and drawing on the 960 × 540 arcade stage. Their physics modules and tests are unchanged.
  - Sliders become levers drawn on the stage: drag the knob, or hold its two keys (chosen so they never clash with the game's keys or the shell's pause keys).
  - Where a game already mapped a drag on the scene to its values (`onDrag`), dragging the scene still does that.
  - Game actions become touch buttons.
  - The host, music, level map, stickers and "How it works" come from the shell. "How it works" uses the game's physics text, model, assumptions and live readouts.
- **Sounds.** The shell gained `tones()`, so Bottle Band's "Listen" action plays each jar and then its target note. Before, those were HTML buttons beside the lab canvas.
- **Routes and ids.** The playground games keep their ids and now live at `/games/<id>`. Their world catalog entries point there, and their old world addresses forward through one `worlds/:worldId/:gameId` redirect. Flagships get `<game>-arcade` versions in `/games`, and their labs stay in Physics Worlds. Catalog entries for all 40 are made from the world catalog (`LIVE_ARCADE_SOURCES`), and titles resolve through `findCatalogEntry`, so no title is shipped twice. First-visit scripts went down to 129.6 kB, because 30 routes became one.
- **Levels.** Every game now has 10 levels (280 new). Tests win every level with the games' own physics:
  - analytic solvers for Tank Duel, Light Up the City, Planet Bakery, Isotope Puzzle and Laser Heist;
  - the existing autopilots and pilots for Space Hockey, Hot Air Balloon, Submarine, Rocket Delivery, Bike Downhill, the lander, swing, thermostat and reactor;
  - a waypoint-steering pilot for the new Magnetic Maze levels;
  - a lever-setting sweep (`tests/games/liveSweep.ts`) for one-shot games such as Domino Rally, Ice Cream Rescue, Penguin Igloo, Surf the Wave and Solar Power Plant.
- **Level-design fixes along the way:**
  - Star Furnace's hottest core reaches only about 52× the Sun's rate, so its stars stay below that.
  - The thermostat's last night was kept within what a 5 kW heater can hold.
  - A Laser Maze glass level put its target where the beam really leaves the glass, because shallow rays meet total internal reflection.
  - New Slingshot comets were placed on known launch paths.
  - Fossil Detective's clock choice became a per-case flag instead of "level 3".
- **Stage layout, checked in Chromium at 1280 × 800 and 390 × 844:**
  - The adapter paints the same light page the lab canvas uses before a game draws, so the flagships' diagrams stay readable.
  - Lever plates widen to fit long labels.
  - With four or more touch buttons, the message moves to the top.
  - Per-game fixes are in `LAYOUTS` (`src/features/arcade-games/liveArcade.ts`): the host moves off the light screens in Rainbow Painter and Shadow Puppets, and Balloon Static Party draws its scene above its button row (`sceneHeight`).
  - On phones, a row of four buttons still covers the bottom of the stage. This is the shell's fixed-size touch buttons and affects any arcade game with that many buttons.
- **What did not change:** the playground games still draw their Phase 9 scenery (with the host added on stage); they did not get new sprite art. Guess markers were not added to these 40 games.

- [x] 213. **Move the Phase 9 playground games into the arcade shell.** Replace sliders with direct controls, add art, characters, music and 10 or more levels, and list them in `/games`. Keep their physics modules and tests, and do it game by game so that nothing stops working.
- [x] 214. **Arcade mode for the flagship live games.** Give Projectile Master, Moon Landing, Laser Maze and the other task 116 games an arcade version in `/games`. The lab version stays in Physics Worlds.

### 10.14 Quality

**Status (2026-12-02):** tasks 215, 216, 217 and 219 are done. Task 218 needs a playtest with real children: the protocol is ready, but it has not been run.

- **215, tests for every game.**
  - `tests/quality/arcadeGames.test.ts` checks all 78 arcade games at once:
    - every action has a key, none uses the shell's pause keys, and no key is bound twice;
    - every lever of the 40 adapted games reaches each of its values one key press at a time;
    - under reduced motion, the same moment draws the same picture at any clock time;
    - the adapted games can be lost, unless they are among the ten open-ended puzzles that have no way to lose (each wrong try costs stars instead);
    - every physics function and constant a game imports has a physics test. The new ones are in `tests/physics/gameModels.test.ts`.
  - `npm run verify:games` reruns the game tests with every headless run recorded. It checks that every level of the 38 arcade games is won with the keyboard alone and that every game can be lost. Keyboard-only wins were added for 13 games whose winning tests used the pointer.
  - `/games` and topic-page listings were already tested for every game.
  - Fixed along the way:
    - Double-Slit Paintball, Isotope Puzzle and Resonance Swing bound P, which the arcade uses for pause. They now use W, the arrow keys, and Space or Enter.
    - Monster Hush's mouth moved under reduced motion.
    - Ghost Particle Maze's lever started between two of its steps.
    - Space Hockey's impulse physics moved into `src/physics/mechanics/liveDynamics.ts`.
    - A lever key press now always moves one step, so the keyboard reaches every value.
- **216, performance.**
  - Lower detail is automatic: `src/game-engine/arcade/frameMonitor.ts` watches real frame times while a level runs. Below about 45 fps it switches the page, for good, to one canvas pixel per CSS pixel and the art kit's low detail (`art/detail.ts`: fewer stars and clouds, no underwater rays or bubbles, coarser hills, at most 24 particles drawn as squares). Very small devices start in low detail.
  - `npm run verify:performance` now checks every game against 60 kB gzip, counting the game's chunk and its shell with everything they import beyond the first visit. The heaviest is Pendulum Wave Show at 58.4 kB.
  - The flagships used to load through one index with all ten live games (99 kB). They now load one at a time (`src/features/live-games/loaders.ts`), at 50–55 kB.
  - Sensor Spy Robot imports its physics modules directly (60.0 → 48.6 kB). Doing that for every game made the first visit 1.4 kB larger, because of longer preload lists, so it was kept to this one game.
  - Frame rates: `tools/measure-frames.mjs` played level 1 of all 78 games in headless Chromium, emulating a mid-range phone (390 × 844 at 3×, CPU slowed 4×) and pressing the main key every half second so particles fly.
    - Every game ran at a median of 60 fps.
    - Kingfisher Dive switched itself to low detail (its slowest 5 % of frames took 33 ms); the rest stayed at full detail.
    - At 20× slowdown, the monitor switched Aurora Guardians and Star Garden to low detail within a few seconds, and they went back to 60 fps.
    - Headless Chromium draws in software, so this stands in for a phone. A check on a real mid-range phone is on the manual list in `docs/TESTING.md`.
- **217, offline.** `npm run verify:pwa` now checks by name that the Games hub, both game shells and all 78 games are precached. A new Playwright test in `e2e/pwa.e2e.ts` goes offline, opens the Games hub and wins level 1 of Light Up the City with the keyboard. All 12 end-to-end tests pass in Chromium, desktop and phone.
- **218, playtest.** `docs/PLAYTEST.md` now has an arcade protocol for ages 7–12: free choice in `/games`, replays, one set game per child, guesses, and a record sheet. Which games children choose, replay and get stuck in can only come from running it.
- **219.** README, PRD (§5.10 Games Arcade, §12), `docs/TESTING.md` and this roadmap are updated.

- [x] 215. **Tests for each game:** the physics module (formulas, units, limits), every level can be won, every failure state can happen, keyboard-only play, reduced motion, and the game appears in `/games` and on its topic pages.
- [x] 216. **Performance:** steady 60 fps on a mid-range phone with particles on, a lower-detail mode chosen automatically on slow devices, and the 60 kB gzip chunk budget per game.
- [x] 217. **Offline:** precache the Games hub and every arcade game. A Playwright test plays one level offline.
- [ ] 218. **Playtest with children aged 7–12**, using [docs/PLAYTEST.md](./docs/PLAYTEST.md). Record which games they choose on their own, which they replay and where they get stuck, and add the findings as follow-up tasks.
- [x] 219. Update the README, PRD and this roadmap when the phase is complete.
