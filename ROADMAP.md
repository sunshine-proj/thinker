# Physics Playground — Roadmap

Version 2 of [PRD.md](./PRD.md): modern, mobile-style 3D games. Steps 1–80 are listed in [README.md](./README.md#development-roadmap); steps 81–219 (Phases 8–10) are complete except the playtests and manual device checks, which are carried into Phase 15. Task numbers continue from 219.

Each task follows the workflow and Definition of Done in [AGENTS.md](./AGENTS.md). A task is ticked only when typecheck, lint, tests, build, `verify:pwa`, `verify:performance` and `verify:games` all pass. A game task also requires the quality bar in PRD §5.9; a check on a real phone is not required (product owner, 2026-12-04).

## Overview

| Phase | Goal | Tasks | Depends on |
|---|---|---|---|
| 11. 3D foundation | Shared 3D game shell, proven with Mini Golf | 220–240 | — |
| 12. Aiming and collision games | Snooker and Tank Duel | 241–256 | 11 |
| 13. Space and force games | Rocket Builder & Launcher, Magnetic Pull, Space Duel | 257–276 | 11, 12 |
| 14. Rework of the existing games | Every other game rebuilt, merged, converted or retired | 277–321 | 12, 13 |
| 15. Quality and release | Real players, real devices, version 2 release | 322–331 | 14 |

## Phase 11: 3D Foundation

**Goal:** build everything the 3D games share once, and prove it with one complete game.

### Status (2026-12-03)

Built: 220–234, 236 and 239. Open:

- **235:** [docs/GAME_INVENTORY.md](./docs/GAME_INVENTORY.md) is proposed and waits for the product owner.
- **237, 238:** Mini Golf and its polish are built, tested and checked in headless Chromium (desktop and a phone-sized screen), but stay unticked until the quality bar of PRD §5.9 is confirmed on a real mid-range phone and with players.
- **240:** the playtest needs real players and phones; the protocol is in [docs/PLAYTEST.md](./docs/PLAYTEST.md).

Notes where the work differs from the plan:

- **221:** first-visit scripts went from 129.6 to 128.7 kB, mainly because the Supabase adapter now loads with the first sync. The 3D engine with the game shell is 183.4 of 200 kB; Mini Golf adds 12 kB.
- **226:** the style guide is [docs/ART_STYLE.md](./docs/ART_STYLE.md). The asset loader and formats exist, but all Mini Golf art is generated in code, so no game downloads files yet.
- **232:** every game's code is still precached, which now includes the engine. Runtime caching and "Download all games" apply to 3D game files, of which there are none yet.
- **236:** slopes are now a continuous height field with moving obstacles, replacing the flat slope rectangles of Mini Golf Planet.
- **237:** the score against par over several holes covers the current visit; saved progress keeps stars per hole.
- **239:** old results are read under the new id when loaded; stored records are not rewritten. Holes 1–10 keep their order and names but not their exact layouts, and the stickers already earned stay earned.
- **Measured:** on an emulated 4G phone (9 Mbit/s, 150 ms, CPU 4× slower) the title screen of a first visit was playable in 1.5–1.7 s. Frame rate on a real phone is not measured.

### 11.1 Engine and shell

- [x] 220. **Three.js chunk.** Add Three.js, pinned, in a lazily loaded engine chunk. Nothing from it may enter the first visit.
- [x] 221. **Budgets.** Extend `verify:performance` to the PRD §5.9 budgets: first visit 130 kB, engine and shell 200 kB, game code 60 kB, game assets 1.5 MB. First recover headroom in the first visit, which was at 129.6 kB after Phase 10.
- [x] 222. **3D game shell.** Title screen, level map, HUD, pause menu, results and "How it works" around a 3D scene, reusing the arcade shell's progression, stars and stickers. It disposes of all GPU resources on exit.
- [x] 223. **Fixed-step loop.** Drive games from `SimulationEngine`; the renderer interpolates and only reads state. Pause automatically when the app is hidden.
- [x] 224. **Input.** Drag-to-aim, pull-back power, swipe, tap and hold gestures, with mouse and keyboard equivalents. Primary controls within thumb reach, safe areas respected.
- [x] 225. **Camera.** Aim, follow, orbit, zoom and replay cameras, with a reduced-motion version of each.
- [x] 226. **Art and assets.** A visual style guide, materials, lighting, shadows, particles and a compressed asset format with a loader and progress screen.
- [x] 227. **Audio and haptics.** Extend the Web Audio kit with positional effects; add vibration where supported, with settings for sound, music and vibration.
- [x] 228. **Quality levels.** High, medium and low, chosen from measured frame rate and changeable by the player. Show a clear screen with links to experiments when WebGL is unavailable, and recover from a lost graphics context.
- [x] 229. **Guidance and aids.** Animated first-level control hints, optional in-scene guess, shrinking aim line, read-only "science view", hints after repeated losses and level skipping.
- [x] 230. **Accessibility.** Keyboard play, text alternatives for goals and results, screen-reader announcements and color-independent cues, built into the shell.
- [x] 231. **Test harness.** Headless runs of a game's model and input without WebGL, so every level can be won and lost in tests. Extend `tests/quality` to fail on number fields or physics parameter sliders in 3D games.
- [x] 232. **Offline assets.** Precache the shell and engine; cache each game's assets on first play; add "Download all games" and an offline-ready badge. Update `verify:pwa` to match PRD §12.

### 11.2 Games hub

- [x] 233. **Redesigned hub.** Large visual cards, "Continue playing", featured game, filters and offline status. One tap from a card to the title screen.

### 11.3 Inventory

- [x] 234. **Existing-game inventory.** Write `docs/GAME_INVENTORY.md`: every current game with its outcome (rebuild, merge, convert to experiment, retire), target game, topics, saved-result ids and old links.
- [ ] 235. **Inventory approval.** The product owner approves the inventory, including every retirement.

### 11.4 Mini Golf

- [x] 236. **Mini Golf physics.** Extend `miniGolf.ts` for 3D courses: slopes, banks, moving obstacles, surfaces and cup capture, with tests and documented limits.
- [ ] 237. **Mini Golf game.** Drag-back putting, follow camera, par scoring and at least 18 holes across themed courses.
- [ ] 238. **Mini Golf polish.** Art, sound, celebrations, replay of a hole in one, cosmetic unlocks.
- [x] 239. **Migration from Mini Golf Planet.** Carry over results, stars and stickers, redirect the old link and remove the old version.
- [ ] 240. **Foundation playtest.** Test Mini Golf with real players on real phones and fix shell problems before Phase 12.

**Done when:** Mini Golf meets PRD §5.9 on a real mid-range phone, offline included.

## Phase 12: Aiming and Collision Games

**Goal:** deliver Snooker and Tank Duel, and the shared duel features.

### Status (2026-12-03)

Built: both games and the shared duel features. Started at the product owner's request while 235 and 240 were still open. Open:

- **245, 248, 250, 251:** ticked 2026-12-04 on tests, build checks and headless Chromium views (desktop and a phone-sized screen); the product owner decided that a real-phone check is not required. No real phone was used, so frame rate and touch feel there are unknown.
- **256:** needs real players; the protocol is in [docs/PLAYTEST.md](./docs/PLAYTEST.md).

Notes where the work differs from the plan:

- **241:** duels are matches beside the levels. An unfinished match is saved at each turn and offered as "Resume match" on the title screen. Matches add no level progress; wins and losses against the computer are kept on the device.
- **242:** the computer tries shots with the game's own physics, then aims with a seeded error set by its skill. In Tank Duel its first shots are also wilder.
- **243, 244:** limits are listed in `billiards.ts`: no friction between balls, no swerve from side spin, level cue, simplified cushions and pocket jaws.
- **246:** "full rules" leaves out the foul-and-a-miss, touching-ball and push-shot rules; the colour or free ball hit first counts as nominated.
- **247:** 5 drills and 10 trick shots, plus short (6 reds) and full (15 reds) frames. There is no touch button for the coarse 5° swing; touch players tap the table to aim.
- **249–251:** the battle is in one upright plane shown in 3D. Four shell types. Wind acts only through air, so it does nothing on the Moon.
- **254:** Tank Duel keeps its id, ten level names and sticker ids, so saved results carry over without a mapping. The battlefields themselves are new.
- **255:** all 15 snooker and 10 tank levels are won by keyboard-only play. Each tank level is also lost in play; snooker is lost in play on one level and by running out of shots on all.
- **Measured:** 3D engine and shell 186.2 of 200 kB; Snooker adds 15 kB and Tank Duel 11 kB. First visits on an emulated 4G phone were playable in 1.5–1.8 s. The computer's snooker search takes at most about 8 ms per fixed step on a desktop. Frame rate on a real phone is not measured.

### 12.1 Shared duel features

- [x] 241. **Turns and two players.** Turn management, same-device two-player mode, match results and resume.
- [x] 242. **Computer opponent.** A reusable opponent framework with several skill levels that plays by the same physics as the player.

### 12.2 Snooker

- [x] 243. **Ball physics.** Ball-to-ball collisions, sliding then rolling friction and spin (follow, draw, side), tested against analytical cases.
- [x] 244. **Cushions and pockets.** Cushion rebound with energy loss and spin, pocket capture, stable fast multi-ball contact.
- [x] 245. **Table and cue.** 3D table, orbit and cue views, drag to aim, pull back to strike, tip placement, shrinking aim line.
- [x] 246. **Rules.** Full snooker rules: scoring, fouls, free ball, colour re-spotting and frame end.
- [x] 247. **Modes.** Practice drills, at least 10 trick-shot levels, computer opponent and two-player.
- [x] 248. **Polish.** Sound of contact by impact speed, replays, cosmetic cues and cloths.

### 12.3 Tank Duel

- [x] 249. **Artillery physics.** Projectile motion with gravity, wind and stated drag, blast radius and several worlds.
- [x] 250. **Destructible terrain.** 3D terrain that craters and settles, within the frame-rate budget.
- [x] 251. **Controls and feedback.** Drag for direction and power, wind shown by flags and smoke, shell-follow camera.
- [x] 252. **Shells and levels.** Several shell types and at least 10 levels.
- [x] 253. **Opponents.** Computer opponent with skill levels and two-player.
- [x] 254. **Migration from Tank Duel.** Carry over results and links, then remove the old version.

### 12.4 Phase checks

- [x] 255. **Level and failure tests.** Every level winnable by keyboard, every failure reachable.
- [ ] 256. **Playtest.** Real players on both games; fix repeated problems.

**Done when:** both games meet PRD §5.7 and §5.9 and are listed on their topic pages.

## Phase 13: Space and Force Games

**Goal:** deliver the remaining three flagship games.

### Status (2026-12-04)

Everything that can be built and checked on a development machine is done. The product owner decided on 2026-12-04 that a real-phone check is not required. Open, because each needs people or a release decision:

- **275:** needs real players; the protocol is in [docs/PLAYTEST.md](./docs/PLAYTEST.md).
- **276:** prepared as 2.0.0-rc.1 with [release notes](./docs/RELEASE_NOTES.md) and updated descriptions. Nothing is tagged or deployed; the repository has no hosting configuration.

Notes where the work differs from the plan:

- **258, 259, 261, 264, 266, 269, 272, 274:** ticked on tests, build checks, `node tools/measure-3d.mjs` (download, load time, offline) and headless Chromium views at desktop and phone sizes. No real phone was used: frame rate on a mid-range phone and touch feel are not measured. The device checklist in [docs/TESTING.md](./docs/TESTING.md) stays for task 324.
- **257:** flight is flat (two dimensions) around worlds much smaller than the real ones, so that orbit takes minutes. Limits are listed in `launch.ts` and the game's "How it works".
- **259:** a launch camera watches from beside the pad, a follow camera takes over above 60 m, and an orbit camera (V) shows the whole world with the path flown and the orbit ahead. High up, a small orbit map also appears beside the craft.
- **260:** 15 missions (launch, water rocket, parachute drop and landing).
- **263, 264:** the force model uses two softened dipoles with much stronger magnets than real ones, and only one coil is on at a time. The course is one upright plane shown in 3D.
- **266:** field arrows show whenever a magnet is on. Field lines can be switched on (V); they sketch direction and polarity with each facing pole as a point pole, and do not follow the force law used for motion.
- **268:** the multi-body model is in `spaceCombat.ts` rather than an extension of `nBody.ts`. Planets stand still and moons follow fixed orbits.
- **262, 267 and the Space Duel migration:** old results are read under the new game when loaded and stored records are not rewritten; old links forward, and stickers already earned stay in the album.
- **273:** every mission, course and arena is won by keyboard-only play in tests, and each can be lost.
- **Measured:** 3D engine and shell 187.1 of 200 kB; Rocket Builder adds 19 kB, Magnetic Pull and Space Duel 11 kB each. On an emulated phone (CPU 4× slower) all six 3D games were playable in 1.4–1.7 s on a first visit over 4G, in 0.4–0.6 s cached, and played with the server stopped.

### 13.1 Rocket Builder & Launcher

- [x] 257. **Flight physics.** Thrust, changing mass, staging, altitude-dependent gravity and atmosphere, drag, stability from centre of mass and centre of pressure, and orbit.
- [x] 258. **Hangar.** Drag-and-drop 3D assembly with visual cues for balance and thrust, no number entry.
- [x] 259. **Flight.** Throttle, steering and staging controls, launch, follow and orbit cameras.
- [x] 260. **Missions.** At least 10 missions (altitude, orbit, landing), part unlocks, informative failures with replay.
- [x] 261. **Polish.** Exhaust, smoke, atmosphere-to-space transition and sound.
- [x] 262. **Migration.** Move the games the inventory assigns here (candidates: Space Mission, Rocket Delivery).

### 13.2 Magnetic Pull

- [x] 263. **Magnetic physics.** Attraction and repulsion with distance, switchable electromagnets, momentum, gravity and friction, with documented limits.
- [x] 264. **Controls.** Hold to energise, tap to switch polarity, drag to place magnets.
- [x] 265. **Courses.** At least 20 3D obstacle levels with swing, sling and catch mechanics.
- [x] 266. **Field view and polish.** Optional field lines, effects, sound and cosmetic unlocks.
- [x] 267. **Migration.** Move the games the inventory assigns here (candidates: Magnetic Maze, Magnet Fishing, Maglev Dash).

### 13.3 Space Duel

- [x] 268. **Gravity physics.** Ships and projectiles under several bodies, inertia, recoil and fuel, extending `nBody.ts`, with conservation tests.
- [x] 269. **Controls and camera.** Thrust, rotate and fire on touch and keyboard; camera that keeps both ships in view; fading predicted path.
- [x] 270. **Arenas.** At least 10 levels with planets, moons and slingshots, bloodless damage.
- [x] 271. **Opponents.** Computer opponent with skill levels, using the Phase 12 duel features, and two-player.
- [x] 272. **Polish.** Effects, sound, ship cosmetics.

### 13.4 Phase checks

- [x] 273. **Level and failure tests.** Every level of all three games winnable by keyboard, every failure reachable.
- [x] 274. **Performance.** All six flagship games meet the frame-rate, load-time and download budgets and work offline.
- [ ] 275. **Playtest.** Real players on all three games; fix repeated problems.
- [ ] 276. **First version 2 release.** Release the six flagship games (PRD §14) with updated app description in `index.html`, the manifest and the README.

**Done when:** the six flagship games are released.

## Phase 14: Rework of the Existing Games

**Goal:** apply the approved inventory (task 235) so that every game meets PRD §5 and no game asks for typed physics values.

### Status (2026-12-07)

Every game is rebuilt, merged or converted, the old frameworks are removed and the app's content leads to the new games (277–321). Player, real-device and release checks are Phase 15. The shared work (14.1), Mechanics (14.2), Electricity & Magnetism (14.3), Thermodynamics (14.4), Optics & Light (14.5), Waves & Sound (14.6), Astronomy (14.7), Modern Physics (14.8), Fluid Mechanics (14.9) Nuclear Physics (14.10) and Everyday Life (14.11) are done. The request to implement this phase was taken as approval to apply the proposed inventory, which retires nothing; the formal approval (235) stays open. Applied so far:

- **Convert (all 20 entries, 279):** each is now an Experiment Lab experiment (18 new definitions in `src/features/experiments/labs/converted`; Lens Designer and Wave Interference lead to the existing labs). Old names and Physics Worlds links lead to the experiment, stored results are kept, and the two challenges set in converted games can be met in the experiments.
- **Merge (all 60 entries):** those whose target is Rocket Builder & Launcher, Magnetic Pull or Space Duel (done with Phase 13), the seven Mechanics entries, Power Plant, the five Thermodynamics entries, the five Optics & Light entries the four Waves & Sound entries, the four Astronomy entries, the four Modern Physics entries, the five Fluid Mechanics entries, the six Nuclear Physics entries and the five Everyday Life entries, listed below.

- **Rebuild (all 74 entries, 2026-12-07):** six Mechanics, five Electricity & Magnetism, seven Thermodynamics, seven Optics & Light, seven Waves & Sound, six Astronomy, seven Modern Physics, eight Fluid Mechanics, five Nuclear Physics and six Everyday Life entries (below) and ten arcade games: Pumpkin Launcher, Spinning Top Arena, Sky Crane Stacker, Sling Toss Festival, Pulley Pals, Dynamo Disco, Aurora Guardians, Chain Reaction Pinball, Mass Magic Market and Pendulum Wave Show are now 3D scenes (`src/features/games3d/<id>`). Their rules, physics, level order, ids and saved progress are unchanged; the rules still work on a flat stage, which `stageRules.ts` and `three/plane.ts` show as an upright or flat 3D scene with a fixed camera. Spinning Top Arena, Pulley Pals, Dynamo Disco, Aurora Guardians, Chain Reaction Pinball and Mass Magic Market gained two levels each, at the end, to reach ten. All ten levels of each are won headlessly by keyboard; load time and offline play are checked with `tools/measure-3d.mjs`, and the scenes were looked at in headless Chromium at desktop and phone sizes. Not checked: a real phone or real players. On an upright phone the wide stage is drawn small, as the 2D stage was, so these scenes need layout work before they meet PRD §5.4.

- **Mechanics (280–283, 2026-12-04):**
  - *Rebuilt in 3D:* Roller Coaster Engineer, Rolling Race, Domino Rally, Space Hockey, Treehouse Bridges and Bike Downhill Race (the last two early, because Mechanics games merge into them; Bike Downhill Race belongs to Everyday Life, so its Bicycle Physics merge waits for 14.11). Each has at least ten levels, set by dragging or tapping in the scene.
  - *Merged:* Projectile Master (round, live and arcade) into Tank Duel as two target-practice fields; Balance Challenge into Sky Crane Stacker as two see-saw sites; Bridge Builder into Treehouse Bridges as two new sites; Ice Puck Pilot into Space Hockey as two sled rinks; Sled Slope into Bike Downhill Race as two snow slopes; Cart Collider into Snooker as three momentum drills. Old links forward, stored results are kept and the old pages are removed. Achievements and challenges that named an old game can be earned in its replacement; "gravity-master" and "balanced-mind" now ask for every level of the new game, which is more than before (results already stored still count).
  - *Done earlier:* Race Simulator and Elevator Engineer (experiments), Parachute Designer and Space Mission (Rocket Builder), and the five arcade games of 282.
  - *Checked:* every level of the rebuilt games and every added level is won headlessly by keyboard; type check, lint, tests, build, size budgets, PWA and end-to-end checks pass; load time and offline play of the changed games were measured with `tools/measure-3d.mjs`; selected levels were looked at in headless Chromium at desktop and phone sizes. Every topic of the replaced Mechanics games is still on a game or experiment.
  - *Not checked:* a real phone (not required, by the product owner's decision) or real players. On an upright phone the games on a flat stage are drawn small. In Snooker's momentum drills the target ring can be outside the first desktop camera view until "Whole table" is used.
- **Electricity & Magnetism (284–287, 2026-12-04):**
  - *Rebuilt in 3D:* Circuit Builder, Electric Detective, Light Up the City, Balloon Static Party and Spark Soccer, each with ten levels (the first three of Circuit Builder and Electric Detective are the old rounds; Spark Soccer gained two matches). Charges, wiring and answers are set by tapping or dragging in the scene.
  - *Merged:* Power Plant into Dynamo Disco as three power stations (levels 11–13), where a coil is picked and a dial turned before the turbine runs. The old link forwards and stored results are kept.
  - *Done earlier:* Particle Accelerator (experiment); Magnetic Maze, Electromagnetic Crane, Maglev Dash and Magnet Fishing (Magnetic Pull); Dynamo Disco and Aurora Guardians (3D).
  - *Progress:* the "safe circuits" and "field detective" challenges now ask for level 3 of the new game, and a high enough score in the old version still counts. "Circuit genius" asks to win every level of Circuit Builder; results already stored still count. Winning every level of Dynamo Disco now needs the three stations too.
  - *Sign-off:* the Physics Worlds page lists the same topics as before, each on a game or experiment.
  - *Checked:* every level is won headlessly by keyboard; type check, lint, tests, build, size budgets, PWA and end-to-end checks pass; load time and offline play were measured with `tools/measure-3d.mjs`; selected levels were looked at in headless Chromium at desktop and phone sizes. Measured: 3D engine and shell 189.4 of 200 kB, first visit 127.6 of 130 kB, each of these games 12–15 kB.
  - *Not checked:* a real phone (not required) or real players. On an upright phone these flat-stage games are drawn small, with small labels, and need layout work to meet PRD §5.4 well.

- **Thermodynamics (288–291, 2026-12-04):**
  - *Rebuilt in 3D:* Popcorn Party (10 levels), Ice Palace Keeper (18), Molecule Mosh Pit (10), Ice Cream Rescue (13), Hot Air Balloon Race (10), Penguin Igloo Builder (13) and Material Detective (10). Heat, walls, dishes and blocks are set by tapping, dragging or holding in the scene. Material Detective is a new design: dunk the mystery block and known metals in water and compare, with a limited number of drops.
  - *Merged:* Solar Cooker into Penguin Igloo Builder as three cooking levels; Ice Melting Challenge into Ice Cream Rescue as three drink levels; Temperature Control (round-based, live and arcade) into Ice Palace Keeper as the ten thermostat nights of the live game; Entropy Shuffle into Molecule Mosh Pit as two particle levels. The round-based heater and insulation rounds of Temperature Control and one of Entropy Shuffle's three rounds have no level of their own. Old links forward, stored results are kept and the old pages are removed.
  - *Done earlier:* Steam Engine, Refrigerator Engineer and Railway Gap Engineer (experiments).
  - *Progress:* the "slush expert" and "cabin keeper" challenges now ask for a level of the new game, and a high enough score in the old version still counts.
  - *Sign-off:* every Thermodynamics topic is still on a game or experiment.
  - *Checked:* every level is won headlessly by keyboard; type check, lint, tests, build, size budgets, game audit, PWA and end-to-end checks pass; load time and offline play were measured with `tools/measure-3d.mjs`; selected levels were looked at in headless Chromium at desktop and phone sizes, which found and led to fixes for hidden controls and invisible walls and water. Measured: 3D engine and shell 189.7 of 200 kB, first visit 127.4 of 130 kB, each of these games 13.8–18.1 kB.
  - *Not checked:* a real phone (not required) or real players. On an upright phone these flat-stage games are drawn small, with small labels, and need layout work to meet PRD §5.4 well.

- **Optics & Light (292–295, 2026-12-04):**
  - *Rebuilt in 3D:* Kingfisher Dive (12 levels), Stage Light Show (10), Star Spotter Telescope (13), Kaleidoscope Studio (13), Laser Heist (20), Rainbow Painter (13) and Shadow Puppet Theatre (10). Mirrors, lenses, prisms, puppets and lamps are dragged or stepped by key in the scene.
  - *Merged:* Microscope Builder into Star Spotter Telescope as three microscope benches; Mirror Illusions into Kaleidoscope Studio as three mirror rooms; Rainbow Creator into Rainbow Painter as three raindrop levels; Laser Maze (round-based, live and arcade) into Laser Heist as the ten mazes of the live game (levels 11–20). The round-based rounds of the replaced games have no one-to-one level. Old links forward, stored results are kept and the old pages are removed.
  - *Done earlier:* Lens Designer, Vision Simulator, Soap Bubble Colours and Diffraction Detective (experiments).
  - *Changed:* Shadow Puppet Theatre can now be lost: the lights come on at most six times a show. The "light master" challenge asks for level 13 of Laser Heist, and a high enough score in the old Laser Maze still counts. The 3D shell now shows the tries a game has left, which games in earlier worlds reported but the screen did not show.
  - *Sign-off:* every Optics & Light topic is still on a game or experiment.
  - *Checked:* every level is won headlessly by keyboard; type check, lint, tests, build, size budgets, game audit, PWA and end-to-end checks pass; load time and offline play were measured with `tools/measure-3d.mjs`; selected levels were looked at in headless Chromium at desktop and phone sizes, which led to fixes for tiny or overlapping labels and a mirror hidden behind a button. Measured: 3D engine and shell 189.9 of 200 kB, first visit 127.1 of 130 kB.
  - *Not checked:* a real phone (not required) or real players. On an upright phone these flat-stage games are drawn small, with small labels, and need layout work to meet PRD §5.4 well.

- **Waves & Sound (296–299, 2026-12-04):**
  - *Rebuilt in 3D:* Doppler Chase (12 levels), Opera Glass Smash (20), Monster Hush (10), Whale Post (10), Bottle Band (13), Bat Night Hunt (13) and Surf the Wave (10). Notes, water, strings, markers, waves and speeds are set by dragging, tapping or holding in the scene.
  - *Merged:* Echo Explorer into Bat Night Hunt as three echo puzzles (levels 11–13); Virtual Guitar into Bottle Band as three strings (levels 11–13); Resonance Swing (round-based, live and arcade) into Opera Glass Smash as ten playground swing levels (11–20). The rounds of the round-based Resonance Swing have no level of their own. Old links forward, stored results are kept and the old pages are removed.
  - *Done earlier:* Sound Creator, Wave Simulator, Frequency Detective and Wave Interference (experiments); Pendulum Wave Show (3D).
  - *Progress:* the "perfect pitch" challenge asks for level 11 of Bottle Band, and a high enough score in Virtual Guitar still counts.
  - *Sign-off:* every Waves & Sound topic is still on a game or experiment.
  - *Checked:* every level is won headlessly by keyboard; type check, lint, tests, build, size budgets, game audit and PWA checks pass; load time and offline play were measured with `tools/measure-3d.mjs`; selected levels were looked at in headless Chromium, which found and led to fixes for the hidden tuning panel of Monster Hush and the hidden wave gauges of Surf the Wave. Measured: 3D engine and shell 191.2 of 200 kB, first visit 126.2 of 130 kB, each of these games 14.1–17.5 kB. The end-to-end tests passed 11 of 12 on the first run; the one failure (a thought-experiment prediction after reload, phone profile) passed 10 of 10 repeats, so it is intermittent.
  - *Not checked:* a real phone (not required) or real players. On an upright phone these flat-stage games are drawn small, with small labels, and need layout work to meet PRD §5.4 well. In the last Whale Post delivery the shark sits partly behind the top bar.

- **Astronomy (300–303, 2026-12-04):**
  - *Rebuilt in 3D:* Satellite Juggler (13 levels), Eclipse Chaser (10), Star Garden (13), Black Hole Courier (11), Planet Bakery (13) and Solar System Builder (10). Satellites, the Moon, star seeds, planets and orbits are set by dragging, tapping or holding in the scene.
  - *Merged:* Orbit Simulator into Satellite Juggler as three real-Earth orbit levels (11–13); Star Classifier into Star Garden as three telescope levels (11–13); Black Hole Explorer into Black Hole Courier as three observatory levels (9–11); Planet Designer into Planet Bakery as three more orders (11–13). The rounds of the replaced games have no one-to-one level. Old links forward, stored results are kept and the old pages are removed.
  - *Done earlier:* Moon Landing (round-based, live and arcade), Escape Velocity and Rocket Delivery (Rocket Builder), Asteroid Mission and Slingshot Space Probe (Space Duel), Lightspeed Voyager (experiment).
  - *Changed:* Planet Bakery can now be lost: each order allows six bakes. Its tenth recipe accepts a wider density (4.8–5.8 g/cm³) so it can be hit by dragging.
  - *Progress:* the "orbit pilot" challenge asks for level 11 of Satellite Juggler, and a high enough score in Orbit Simulator still counts; the "space engineer" achievement accepts Satellite Juggler or the old combination.
  - *Sign-off:* every Astronomy topic is still on a game or experiment.
  - *Checked:* every level is won headlessly by keyboard and every game can be lost; type check, lint, tests, build, size budgets, game audit, PWA and end-to-end checks (12 of 12) pass; load time and offline play were measured with `tools/measure-3d.mjs` (Solar System Builder draws at about 41 fps with the development machine's renderer, the other five at 59–60); selected levels were looked at in headless Chromium, which led to fixes for cut-off and covered goal texts. Measured: 3D engine and shell 191.7 of 200 kB, first visit 126.0 of 130 kB, each of these games 15.7–20.1 kB.
  - *Not checked:* a real phone (not required) or real players. On an upright phone these flat-stage games are drawn small, and their in-scene texts, including the level goal, are too small to read comfortably; they need layout work to meet PRD §5.4.

- **Modern Physics (304–307, 2026-12-04):**
  - *Rebuilt in 3D:* Atom Builder (14 levels), Atom Disco (10), Ghost Particle Maze (10), Solar Power Plant (10), Ghost Hide-and-Seek (11), Double-Slit Paintball (11) and Particle Zoo (11). Light colours, walls, lamps, slits, beams, tilts and particle masses are set by dragging or tapping in the scene.
  - *Merged:* Quantum Puzzle into Ghost Hide-and-Seek as three dial levels (9–11); Wave or Particle? into Double-Slit Paintball as three matter-wave levels (9–11); Particle Detective into Particle Zoo as three track levels (9–11); the arcade Atom Builder into Atom Builder, whose first ten levels are its laser levels in the same order, followed by four atom-building levels (11–14). The rounds of the round-based games have no one-to-one level. Old links forward, stored results are kept and the old pages are removed.
  - *Done earlier:* Radioactive Countdown, Photoelectric Lab and Quantum Tunnel (experiments).
  - *Changed:* Ghost Particle Maze and Solar Power Plant can now be lost: six tries each. Double-Slit Paintball's knobs and dial are replaced by dragging on the slits and the gun, and Particle Zoo's energy is set by dragging on the collider; some keys changed with them.
  - *Sign-off:* every Modern Physics topic is still on a game or experiment. Particle physics and quantum superposition are now taught only by arcade games and their Knowledge Base pages, so the topic test counts arcade games too.
  - *Checked:* every level is won headlessly by keyboard and every game can be lost; type check, lint, tests, build, size budgets, game audit and PWA checks pass; load time and offline play were measured with `tools/measure-3d.mjs` (all seven at 59–60 fps with the development machine's renderer); selected levels were looked at in headless Chromium, which led to larger quark-card labels and moved texts. The end-to-end test that keeps a thought-experiment prediction across a reload failed in the first two full runs, then passed 10 of 10 repeats and three more full runs (12 of 12), so it is intermittent. Measured: 3D engine and shell 192.0 of 200 kB, first visit 125.8 of 130 kB.
  - *Not checked:* a real phone (not required) or real players. On an upright phone these flat-stage games are drawn very small: the in-scene texts cannot be read and Particle Zoo's cards are small to tap; they need layout work to meet PRD §5.4.

- **Fluid Mechanics (308–311, 2026-12-07):**
  - *Rebuilt in 3D:* Pirate Cargo Ship (23 levels), Submarine Explorer (10), Paper Plane Contest (10), Splash Fountain Park (13), Kite Festival (10), Potion Racers (11), Flight Simulator (10) and Pipe Puzzle (10). Cargo, ballast, wings, tanks, kite angle, potions, nose, engine and pipe pieces are set by dragging, tapping or holding in the scene. Flight Simulator and Pipe Puzzle are new designs: flying through rings and landing, and fitting pipe pieces and opening the valve.
  - *Merged:* Floating Challenge into Pirate Cargo Ship as three floating levels (21–23); Ship Designer (round-based, live and arcade) into Pirate Cargo Ship as the ten barge levels of the live game (11–20); Water Pressure into Splash Fountain Park as three pressure levels (11–13); Honey Drop Race into Potion Racers as three lab levels (9–11). The rounds of the replaced games have no one-to-one level. Old links forward, stored results are kept and the old pages are removed.
  - *Done earlier:* Dam Engineer (experiment); Water Rocket Club (Rocket Builder).
  - *Changed:* Paper Plane Contest can now be lost: six throws each. Kite Festival's slider is replaced by dragging up or down and gained two days. In Splash Fountain Park and Potion Racers the key that cycles a pipe or potion is now F, not C (C moves the camera).
  - *Progress:* the "cargo captain" challenge asks for level 20 of Pirate Cargo Ship, and a high enough score in Ship Designer still counts.
  - *Sign-off:* every Fluid Mechanics topic is still on a game or experiment.
  - *Checked:* every level is won headlessly by keyboard and every game can be lost; type check, lint, tests, build, size budgets, game audit, PWA and end-to-end checks (12 of 12) pass; load time and offline play were measured with `tools/measure-3d.mjs` (51–60 fps with the development machine's renderer); selected levels were looked at in headless Chromium, which led to fixes for texts hidden behind the top bar and buttons and for scenery showing through water. Measured: 3D engine and shell 192.7 of 200 kB, first visit 125.4 of 130 kB, each of these games 14.4–18.4 kB.
  - *Not checked:* a real phone (not required) or real players. On an upright phone these flat-stage games are drawn very small and their in-scene texts cannot be read comfortably; they need layout work to meet PRD §5.4.

- **Nuclear Physics (312–315, 2026-12-07):**
  - *Rebuilt in 3D:* Isotope Puzzle (15 levels), Fossil Detective (13), Star Furnace (13), Reactor Operator (10) and Radiation Goalie (10, two new). Particles, decays, the dating marker, core temperature, control rods and shields are set by tapping or dragging in the scene. Reactor Operator is a control room built from the live game's ten levels.
  - *Merged:* Isotope Explorer and Nuclear Puzzle into Isotope Puzzle as five chart levels (11–15); Half-Life Challenge into Fossil Detective (11–13); Fusion Simulator into Star Furnace (11–13); Energy Detective into Mass Magic Market (11–13); the live and arcade versions of Reactor Operator into the rebuilt game. The rounds of the replaced games have no one-to-one level. Old links forward, stored results are kept and the old pages are removed.
  - *Done earlier:* Chain Reaction Pinball and Mass Magic Market (3D scenes).
  - *Changed:* Fossil Detective can now be lost (four spare datings a dig). Reactor Operator is lost if the target is not held within 240 reactor seconds. The "decay detective" challenge asks for level 13 of Fossil Detective, and a high enough score in Half-Life Challenge still counts. The helium binding-energy and fission-energy questions of Nuclear Puzzle are now answered by finding the peak of the curve and the most energetic split.
  - *Sign-off:* every Nuclear Physics topic is still on a game or experiment.
  - *Checked:* every level is won headlessly by keyboard and every game can be lost; type check, lint, 2,055 tests, build, size budgets, game audit and PWA checks pass; load time and offline play were measured with `tools/measure-3d.mjs` (58–60 fps with the development machine's renderer); selected levels were looked at in headless Chromium at desktop and phone sizes, which led to a plain sky behind Radiation Goalie's lanes and moved labels. The end-to-end test that keeps a thought-experiment prediction across a reload failed once, then passed 10 of 10 repeats and a full run (12 of 12), so it is still intermittent. Measured: 3D engine and shell 193.0 of 200 kB, first visit 124.9 of 130 kB, each of these games 15.3–18.6 kB.
  - *Not checked:* a real phone (not required) or real players. On an upright phone these flat-stage games are drawn very small and their in-scene texts cannot be read comfortably; they need layout work to meet PRD §5.4.

- **Everyday Life (316–319, 2026-12-07):**
  - *Rebuilt in 3D:* Tennis Physics (12 levels), Basketball Challenge (12), Skate Park (10), Water Balloon Fight (10), Egg Crash Buddies (11) and Sensor Spy Robot (11). Ramps, throws, strokes, safety parts and robot programs are set by dragging or tapping in the scene.
  - *Merged:* Amusement Park Physics into Roller Coaster Engineer (rides, levels 11–13); Bicycle Physics into Bike Downhill Race (gears and resistance, 13–15); Car Safety Engineer into Egg Crash Buddies and Smartphone Detective into Sensor Spy Robot (three levels each, 9–11); the arcade Basketball Challenge into the rebuilt game. The rounds of the replaced games have no one-to-one level. Old links forward, stored results are kept and the old pages are removed.
  - *Done earlier:* Kitchen Scientist (experiment, 279), Treehouse Bridges and Bike Downhill Race (3D scenes, 14.2).
  - *Changed:* in the four games that grew, the last two stickers still ask for the old number of levels and stars, so earned stickers stay. The "crash test" challenge asks for level 11 of Egg Crash Buddies, and a high enough score in Car Safety Engineer still counts. Level games save no half-played session, so the end-to-end resume test now checks that a won level survives a reload (duel matches are still saved and resumed). The Treehouse Bridges tests were deleted by mistake with the old everyday tests; they were restored in 14.12.
  - *Sign-off:* every Everyday Life topic is still on a game or experiment.
  - *Checked:* every level is won headlessly by keyboard and every game can be lost; type check, lint, 2,004 tests, build, size budgets, game audit, PWA checks and the 12 end-to-end tests pass; load time and offline play were measured with `tools/measure-3d.mjs` (46–60 fps with the development machine's renderer); selected levels were looked at in headless Chromium at desktop and phone sizes. Measured: 3D engine and shell 187.7 of 200 kB, first visit 125.5 of 130 kB, each of these games 16.6–21.0 kB.
  - *Not checked:* a real phone (not required) or real players. On an upright phone these flat-stage games are drawn very small and their in-scene texts cannot be read comfortably; they need layout work to meet PRD §5.4.

- **Clean-up (320–321, 2026-12-07):**
  - *Removed:* the 2D arcade, live and round frameworks with their canvas art, shared game components, scoring, objectives, session hook, tests, fixtures, about 200 unused style rules and `tools/measure-frames.mjs`. What 3D games still used moved: rule types, the headless runner, level map, particles and frame monitor to `src/game-engine/play3d`; hosts and card art to `src/components/art`; sound settings to `src/components/common`.
  - *Removed with them:* the "Younger learner mode" switch in Profile. It changed only the round pages, so it had done nothing since the last of them was replaced.
  - *Connected:* all 80 games are chapters of a world story (23 were only in the Games section), with six stories reworded; "Surprise me", Home's recommendations and the world and "every game" achievements now cover them, so those achievements ask for more games than before (unlocked ones stay). Home leads with "Play a game" and offers partly won games under "Continue learning". A daily sticker earned in a game that a challenge has since moved away from counts again.
  - *Checked:* type check, lint, 1,974 tests, build, size budgets, game audit (now fails if any game has no recorded run), PWA checks and the 12 end-to-end tests pass. Computed styles of 92 page states at desktop and phone widths are the same with the old and new stylesheet. `tools/measure-3d.mjs` was run on four games. Measured: first visit 126.0 of 130 kB, 3D engine and shell 181.0 of 200 kB, stylesheet 10.5 of 20 kB.
  - *Not checked:* a real phone or real players.

- **277:** the grouping is in [docs/GAME_INVENTORY.md](./docs/GAME_INVENTORY.md). Games whose rules work on a flat stage use the existing stage route; launch, steer, build, circuit, light path, sorting and mystery are modules in `src/game-engine/play3d/mechanics`, with their pictures in `play3d/three/mechanics.ts` and the circuit board model in `src/physics/electromagnetism/circuitBoard.ts`. Tests drive each one by keyboard or pointer, and the pictures were looked at once in headless Chromium. Circuit Builder is the first game built on one (circuit); the others are not used by a game yet, so expect the modules to be adjusted then.
- **278:** `src/game-engine/progression/migration.ts` reads old results, stars, sessions and links; sync is unchanged because stored records are never rewritten. Shipped entries are in `mergedGames.ts`; the rest of the inventory is ready in `pendingMigrations.ts` and takes effect when an entry is moved across. Achievement and sticker ids do not change. When applying a pending entry: add the sticker page of a merged arcade game to `retiredStickers.ts`, give achievements and challenges that name the old game a new way to be earned (tests fail until then), and check that the new game's first levels match the old order. Converted games' results are kept but add no progress to the experiments.
- Fixed on the way: a merged arcade level counted twice in "win levels in the arcade" challenges, and Home offered to continue saved games of replaced games.

### 14.1 Shared work

- [x] 277. **Reusable mechanics.** Group inventory entries by mechanic (launch, steer, build, circuit, light path, sorting, mystery) and build each as a shared 3D module before the games that use it.
- [x] 278. **Progress migration.** One tested mapping from old result, session, star, achievement and sticker ids to new ones, covering local storage and sync, with redirects for old links.
- [x] 279. **Experiment conversion.** A path for converted games to become Experiment Lab definitions (`src/features/experiments/labs`) with numeric controls, predictions and saved runs.

### 14.2 Mechanics

- [x] 280. **Mechanics: round-based and flagship live games.** Apply the inventory outcome to Projectile Master, Balance Challenge, Bridge Builder, Race Simulator, Space Mission, Parachute Designer, Roller Coaster Engineer, Ice Puck Pilot, Sled Slope, Cart Collider, Elevator Engineer, Rolling Race.
- [x] 281. **Mechanics: playground games.** Apply the inventory outcome to Domino Rally, Space Hockey.
- [x] 282. **Mechanics: arcade games.** Apply the inventory outcome to Pumpkin Launcher, Spinning Top Arena, Sky Crane Stacker, Sling Toss Festival, Pulley Pals.
- [x] 283. **Mechanics: world sign-off.** Every topic still taught and reachable, progress and links preserved, tests and budgets pass, old versions removed.

### 14.3 Electricity & Magnetism

- [x] 284. **Electricity & Magnetism: round-based and flagship live games.** Apply the inventory outcome to Circuit Builder, Electric Detective, Magnetic Maze, Power Plant, Electromagnetic Crane, Particle Accelerator Laboratory.
- [x] 285. **Electricity & Magnetism: playground games.** Apply the inventory outcome to Light Up the City, Magnet Fishing, Balloon Static Party.
- [x] 286. **Electricity & Magnetism: arcade games.** Apply the inventory outcome to Maglev Dash, Dynamo Disco, Spark Soccer, Aurora Guardians.
- [x] 287. **Electricity & Magnetism: world sign-off.** Every topic still taught and reachable, progress and links preserved, tests and budgets pass, old versions removed.

### 14.4 Thermodynamics

- [x] 288. **Thermodynamics: round-based and flagship live games.** Apply the inventory outcome to Ice Melting Challenge, Temperature Control, Steam Engine, Refrigerator Engineer, Material Detective, Solar Cooker, Railway Gap Engineer, Entropy Shuffle.
- [x] 289. **Thermodynamics: playground games.** Apply the inventory outcome to Ice Cream Rescue, Hot Air Balloon Race, Penguin Igloo Builder.
- [x] 290. **Thermodynamics: arcade games.** Apply the inventory outcome to Popcorn Party, Ice Palace Keeper, Molecule Mosh Pit.
- [x] 291. **Thermodynamics: world sign-off.** Every topic still taught and reachable, progress and links preserved, tests and budgets pass, old versions removed.

### 14.5 Optics & Light

- [x] 292. **Optics & Light: round-based and flagship live games.** Apply the inventory outcome to Laser Maze, Lens Designer, Rainbow Creator, Vision Simulator, Mirror Illusions, Microscope Builder, Soap Bubble Colours, Diffraction Detective.
- [x] 293. **Optics & Light: playground games.** Apply the inventory outcome to Laser Heist, Rainbow Painter, Shadow Puppet Theatre.
- [x] 294. **Optics & Light: arcade games.** Apply the inventory outcome to Kingfisher Dive, Stage Light Show, Star Spotter Telescope, Kaleidoscope Studio.
- [x] 295. **Optics & Light: world sign-off.** Every topic still taught and reachable, progress and links preserved, tests and budgets pass, old versions removed.

### 14.6 Waves & Sound

- [x] 296. **Waves & Sound: round-based and flagship live games.** Apply the inventory outcome to Sound Creator, Virtual Guitar, Wave Simulator, Echo Explorer, Frequency Detective, Wave Interference, Resonance Swing, Doppler Chase.
- [x] 297. **Waves & Sound: playground games.** Apply the inventory outcome to Bottle Band, Bat Night Hunt, Surf the Wave.
- [x] 298. **Waves & Sound: arcade games.** Apply the inventory outcome to Opera Glass Smash, Monster Hush, Whale Post, Pendulum Wave Show.
- [x] 299. **Waves & Sound: world sign-off.** Every topic still taught and reachable, progress and links preserved, tests and budgets pass, old versions removed.

### 14.7 Astronomy

- [x] 300. **Astronomy: round-based and flagship live games.** Apply the inventory outcome to Orbit Simulator, Moon Landing, Planet Designer, Solar System Builder, Escape Velocity, Asteroid Mission, Black Hole Explorer, Star Classifier, Lightspeed Voyager.
- [x] 301. **Astronomy: playground games.** Apply the inventory outcome to Slingshot Space Probe, Planet Bakery, Rocket Delivery.
- [x] 302. **Astronomy: arcade games.** Apply the inventory outcome to Satellite Juggler, Eclipse Chaser, Star Garden, Black Hole Courier.
- [x] 303. **Astronomy: world sign-off.** Every topic still taught and reachable, progress and links preserved, tests and budgets pass, old versions removed.

### 14.8 Modern Physics

- [x] 304. **Modern Physics: round-based and flagship live games.** Apply the inventory outcome to Atom Builder, Particle Detective, Wave or Particle?, Quantum Puzzle, Radioactive Countdown, Photoelectric Lab, Quantum Tunnel.
- [x] 305. **Modern Physics: playground games.** Apply the inventory outcome to Atom Disco, Ghost Particle Maze, Solar Power Plant.
- [x] 306. **Modern Physics: arcade games.** Apply the inventory outcome to Ghost Hide-and-Seek, Double-Slit Paintball, Particle Zoo.
- [x] 307. **Modern Physics: world sign-off.** Every topic still taught and reachable, progress and links preserved, tests and budgets pass, old versions removed.

### 14.9 Fluid Mechanics

- [x] 308. **Fluid Mechanics: round-based and flagship live games.** Apply the inventory outcome to Ship Designer, Water Pressure, Dam Engineer, Flight Simulator, Pipe Puzzle, Floating Challenge, Honey Drop Race.
- [x] 309. **Fluid Mechanics: playground games.** Apply the inventory outcome to Pirate Cargo Ship, Submarine Explorer, Paper Plane Contest.
- [x] 310. **Fluid Mechanics: arcade games.** Apply the inventory outcome to Water Rocket Club, Splash Fountain Park, Kite Festival, Potion Racers.
- [x] 311. **Fluid Mechanics: world sign-off.** Every topic still taught and reachable, progress and links preserved, tests and budgets pass, old versions removed.

### 14.10 Nuclear Physics

- [x] 312. **Nuclear Physics: round-based and flagship live games.** Apply the inventory outcome to Nuclear Puzzle, Half-Life Challenge, Fusion Simulator, Energy Detective, Isotope Explorer, Reactor Operator.
- [x] 313. **Nuclear Physics: playground games.** Apply the inventory outcome to Isotope Puzzle, Fossil Detective, Star Furnace.
- [x] 314. **Nuclear Physics: arcade games.** Apply the inventory outcome to Chain Reaction Pinball, Radiation Goalie, Mass Magic Market.
- [x] 315. **Nuclear Physics: world sign-off.** Every topic still taught and reachable, progress and links preserved, tests and budgets pass, old versions removed.

### 14.11 Everyday Life

- [x] 316. **Everyday Life: round-based and flagship live games.** Apply the inventory outcome to Bicycle Physics, Basketball Challenge, Tennis Physics, Kitchen Scientist, Car Safety Engineer, Smartphone Detective, Amusement Park Physics.
- [x] 317. **Everyday Life: playground games.** Apply the inventory outcome to Skate Park, Bike Downhill Race, Water Balloon Fight.
- [x] 318. **Everyday Life: arcade games.** Apply the inventory outcome to Egg Crash Buddies, Sensor Spy Robot, Treehouse Bridges.
- [x] 319. **Everyday Life: world sign-off.** Every topic still taught and reachable, progress and links preserved, tests and budgets pass, old versions removed.

### 14.12 Clean-up

- [x] 320. **Remove old game engines.** Delete the 2D arcade, live and round frameworks and their art once nothing uses them.
- [x] 321. **Connected content.** Update Home, Physics Worlds stories, Challenges, daily challenge, achievements and Knowledge Base strips to point at the new games. Challenges set in games use game controls.

**Done when:** the inventory is fully applied and no game offers a number field or physics parameter slider.

## Phase 15: Quality and Release

**Goal:** confirm with real people and devices, then release version 2.

### Status (2026-12-07)

Done: 327, 328 and 330. **Not released.** 322–325 and the screen-reader part of 326 need people and real devices; 329 is written but its playtest item cannot be checked yet; 331 waits for all of them. The state of every PRD §16 criterion, and the decisions it needs, are in [docs/ACCEPTANCE.md](./docs/ACCEPTANCE.md).

- **322:** the protocol in [docs/PLAYTEST.md](./docs/PLAYTEST.md) is rewritten for the 3D games; no session has been run.
- **324:** Chromium and Firefox pass the end-to-end tests. WebKit could not run here (system libraries missing), and no real device was used. The checklist is in [docs/TESTING.md](./docs/TESTING.md).
- **325:** opening all 80 games twice in one page left the JavaScript heap near 21 MB with no leftover canvas or listener. Frame rate, battery and heat on a phone are not measured.
- **326:** all 80 games start, pause and resume by keyboard, and every level is won by keyboard headlessly. A real-browser axe run found low-contrast grey text on about 120 pages and mismatched link names, both fixed.
- **327:** in Chromium and Firefox, a changed build is offered, waits for the learner, and keeps progress and offline play; all 80 games play with the server stopped. The app now checks for a new version on start and on return to the screen, because the phone profile never checked on reload. The last pre-3D build upgraded with its progress and old links intact.
- **328:** `e2e/flagship.e2e.ts` wins level 1 of each flagship from the Games hub, online and offline, desktop, phone and Firefox.
- **Fixed on the way:** a phone held sideways got the desktop page with the game pushed off screen (a game now fills the screen); flat-stage games on upright phones now ask for the phone to be turned; an upright tablet's stage was too short for Tank Duel and Space Duel; long star rows overflowed the level map; 74 games gave no hint after repeated losses; Snooker's momentum drills hid their ring; Whale Post's shark sat behind the top bar.
- [ ] 322. **Player playtests.** Update [docs/PLAYTEST.md](./docs/PLAYTEST.md) for the 3D games and run it with children and teenagers, including first-level completion without help (replaces open tasks 125 and 218).
- [ ] 323. **Playtest fixes.** Turn every problem seen with two or more players into a task and fix it.
- [ ] 324. **Real devices and browsers.** Run the manual checklist in [docs/TESTING.md](./docs/TESTING.md) on real iOS and Android phones, tablets and desktops (replaces open task 131).
- [ ] 325. **Performance.** Frame rate, memory, battery and heat on a real mid-range phone over a long session.
- [ ] 326. **Accessibility.** Keyboard-only, screen reader, reduced motion and color checks across games and the app.
- [x] 327. **Offline and updates.** Install, download all, play offline, update the app and keep progress.
- [x] 328. **End-to-end tests.** Playwright flows for each flagship game, desktop and phone, online and offline.
- [ ] 329. **Acceptance review.** Check every item in PRD §16.
- [x] 330. **Documentation.** Update README, PRD status, AGENTS.md, SKILLS.md, TESTING.md and this roadmap.
- [ ] 331. **Version 2 release.** Release the complete rework.

**Done when:** PRD §16 is satisfied.
