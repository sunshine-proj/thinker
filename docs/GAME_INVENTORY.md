# Existing-game inventory (ROADMAP task 234)

**Status: partly applied (2026-12-04).** The request to implement Phase 14 was taken as approval to apply this proposal;
formal sign-off (task 235) is still open. Applied: both "Done" entries, all 20 "Convert" entries, and the 14 "Merge" entries
whose target is Rocket Builder & Launcher, Magnetic Pull or Space Duel. Applied on 2026-12-04: 10 "Rebuild" entries
(Pumpkin Launcher, Spinning Top Arena, Sky Crane Stacker, Sling Toss Festival, Pulley Pals, Dynamo Disco, Aurora Guardians, Chain Reaction Pinball, Mass Magic Market and Pendulum Wave Show), and then the rest of Mechanics: 6 "Rebuild" entries
(Roller Coaster Engineer, Rolling Race, Domino Rally, Space Hockey, Treehouse Bridges and Bike Downhill Race) and 7 "Merge"
entries (Projectile Master twice, Balance Challenge, Bridge Builder, Ice Puck Pilot, Sled Slope and Cart Collider). Then the
rest of Electricity & Magnetism: 5 "Rebuild" entries (Circuit Builder, Electric Detective, Light Up the City, Balloon Static
Party and Spark Soccer) and 1 "Merge" entry (Power Plant). Then the rest of Thermodynamics: 7 "Rebuild" entries (Popcorn
Party, Ice Palace Keeper, Molecule Mosh Pit, Ice Cream Rescue, Hot Air Balloon Race, Penguin Igloo Builder and Material
Detective) and 5 "Merge" entries (Solar Cooker, Ice Melting Challenge, Temperature Control twice and Entropy Shuffle). Then
the rest of Optics & Light: 7 "Rebuild" entries (Kingfisher Dive, Stage Light Show, Star Spotter Telescope, Kaleidoscope
Studio, Laser Heist, Rainbow Painter and Shadow Puppet Theatre) and 5 "Merge" entries (Microscope Builder, Mirror
Illusions, Rainbow Creator and Laser Maze twice). Then the rest of Waves & Sound: 7 "Rebuild" entries (Doppler Chase,
Opera Glass Smash, Monster Hush, Whale Post, Bottle Band, Bat Night Hunt and Surf the Wave) and 4 "Merge" entries (Echo
Explorer, Virtual Guitar and Resonance Swing twice). Then the rest of Astronomy: 6 "Rebuild" entries (Satellite Juggler,
Eclipse Chaser, Star Garden, Black Hole Courier, Planet Bakery and Solar System Builder) and 4 "Merge" entries (Orbit
Simulator, Star Classifier, Black Hole Explorer and Planet Designer). Then the rest of Modern Physics: 7 "Rebuild" entries
(Atom Builder, Ghost Hide-and-Seek, Double-Slit Paintball, Particle Zoo, Atom Disco, Ghost Particle Maze and Solar Power
Plant) and 4 "Merge" entries (Quantum Puzzle, Wave or Particle?, Particle Detective and the arcade Atom Builder).
Fluid Mechanics (308–311, 2026-12-07) applied 8 "Rebuild" entries
(Pirate Cargo Ship, Submarine Explorer, Paper Plane Contest, Splash Fountain Park, Kite Festival, Potion Racers,
Flight Simulator and Pipe Puzzle) and 5 "Merge" entries (Floating Challenge, Water Pressure, Honey Drop Race and both
Ship Designer entries). Everyday Life (316–319, 2026-12-07) applied the last 6 "Rebuild" entries
(Tennis Physics, Basketball Challenge, Skate Park, Water Balloon Fight, Egg Crash Buddies and Sensor Spy Robot) and 5
"Merge" entries (Amusement Park Physics, Smartphone Detective, Car Safety Engineer, Bicycle Physics and the arcade
Basketball Challenge), so every entry is now applied. The tables below record the plan and the original links; applied ids are listed in
`src/game-engine/progression/mergedGames.ts`; `pendingMigrations.ts` is now empty.

Outcomes follow PRD §5.8: **Rebuild** (its own 3D game), **Merge** (its mechanic and levels move into the target
game), **Convert** (becomes an Experiment Lab experiment, keeping numeric input) and **Retire**. **No game is proposed
for retirement.**

Saved results: whole games are stored under the game id, arcade levels as `<id>@<level>`. Old links must redirect to the
target (`REPLACED_GAMES` in `src/game-engine/progression/arcadeProgress.ts` shows the pattern).

Topics must stay taught by at least one game or experiment. Topics of a merged or converted game move with it.

## Mechanic groups (ROADMAP task 277)

Every entry still to be rebuilt or merged, grouped by the shared 3D mechanic it uses. **Stage** is the existing route for
games whose arcade rules work on a flat stage; the others are modules in `src/game-engine/play3d`, drawn by
`three/mechanics.ts`. A merged entry is listed under the mechanic of the levels it brings. The same lists are in
`mechanics/groups.ts`. Electric Detective, Light Up the City, Balloon Static Party and the Power Plant levels were built on
the stage route instead of the module they are listed under, because their play needed only taps, drags and a dial. The
same is true of Material Detective, Penguin Igloo Builder, Ice Cream Rescue, Hot Air Balloon Race and the Solar Cooker
and Ice Melting levels, and of Laser Heist, Rainbow Painter, Shadow Puppet Theatre and the levels merged into them, and of Doppler Chase, Bottle
Band, Bat Night Hunt, Surf the Wave and the guitar and echo levels, and of Planet Bakery, Solar System Builder and the
Planet Designer and Star Classifier levels.

| Mechanic | Module | Entries (result ids) |
|---|---|---|
| Stage | `stageRules.ts` | `spark-soccer`, `kingfisher-dive`, `stage-light-show`, `star-spotter`, `kaleidoscope-studio`, `popcorn-party`, `ice-palace-keeper`, `molecule-mosh-pit`, `satellite-juggler`, `eclipse-chaser`, `star-garden`, `black-hole-courier`, `opera-glass-smash`, `monster-hush`, `whale-post`, `ghost-hide-and-seek`, `double-slit-paintball`, `particle-zoo`, `splash-fountain-park`, `kite-festival`, `potion-racers`, `radiation-goalie`, `egg-crash-buddies`, `sensor-spy-robot`, `treehouse-bridges`, `temperature-control`, `temperature-control-arcade`, `entropy-shuffle`, `black-hole-explorer`, `orbit-simulator`, `resonance-swing`, `resonance-swing-arcade`, `wave-or-particle`, `water-pressure`, `honey-drop-race`, `car-safety-engineer` |
| Launch | `mechanics/launch.ts` | `basketball-challenge`, `basketball-challenge-arcade`, `tennis-physics`, `water-balloon-fight`, `paper-plane-contest`, `projectile-master`, `projectile-master-arcade`, `cart-collider` |
| Steer | `mechanics/steer.ts` | `space-hockey`, `flight-simulator`, `submarine-explorer`, `hot-air-balloon-race`, `skate-park`, `bike-downhill`, `surf-the-wave`, `doppler-chase`, `bat-night-hunt`, `ghost-particle-maze`, `reactor-operator`, `reactor-operator-arcade`, `balloon-static-party`, `ice-puck-pilot`, `sled-slope`, `bicycle-physics`, `power-plant` |
| Build | `mechanics/build.ts` | `roller-coaster`, `rolling-race`, `domino-rally`, `solar-system-builder`, `penguin-igloo`, `ice-cream-rescue`, `pirate-cargo-ship`, `pipe-puzzle`, `atom-builder`, `atom-builder-arcade`, `planet-bakery`, `solar-power-plant`, `star-furnace`, `bottle-band`, `balance-challenge`, `bridge-builder`, `microscope-builder`, `solar-cooker`, `ice-melting`, `planet-designer`, `virtual-guitar`, `ship-designer`, `ship-designer-arcade`, `fusion-simulator`, `nuclear-puzzle`, `amusement-park-physics` |
| Circuit | `mechanics/circuit.ts` | `circuit-builder`, `light-up-the-city` |
| Light path | `mechanics/lightPath.ts` | `laser-heist`, `rainbow-painter`, `shadow-puppets`, `mirror-illusions`, `rainbow-creator`, `laser-maze`, `laser-maze-arcade` |
| Sorting | `mechanics/sorting.ts` | `isotope-puzzle`, `atom-disco`, `star-classifier`, `particle-detective`, `floating-challenge`, `isotope-explorer` |
| Mystery | `mechanics/mystery.ts` | `electric-detective`, `material-detective`, `fossil-detective`, `echo-explorer`, `quantum-puzzle`, `energy-detective`, `half-life-challenge`, `smartphone-detective` |

## Mechanics

### Games in Physics Worlds

| Game | Result id | Old link | Topics | Outcome | Target | Why |
|---|---|---|---|---|---|---|
| Roller Coaster Engineer | `roller-coaster` | `/worlds/mechanics/roller-coaster` | energy, circular-motion | Rebuild | Roller Coaster Engineer | building a track and riding it suits 3D |
| Parachute Designer | `parachute-designer` | `/worlds/mechanics/parachute-designer` | forces, acceleration | Merge | Rocket Builder & Launcher | parachute recovery as a landing mission |
| Space Mission | `space-mission` | `/worlds/mechanics/space-mission` | momentum, newtons-laws | Merge | Rocket Builder & Launcher | same rocket equation and staging |
| Race Simulator | `race-simulator` | `/worlds/mechanics/race-simulator` | motion, velocity, acceleration | Convert | Motion graphs experiment | its value is reading graphs |
| Projectile Master | `projectile-master` | `/worlds/mechanics/projectile-master` and `/live` | motion, velocity, gravity | Merge | Tank Duel | aim and power at targets; the Projectile Motion lab keeps the numbers |
| Balance Challenge | `balance-challenge` | `/worlds/mechanics/balance-challenge` | equilibrium, forces | Merge | Sky Crane Stacker | balance by placing blocks |
| Bridge Builder | `bridge-builder` | `/worlds/mechanics/bridge-builder` | forces, equilibrium, engineering-applications | Merge | Treehouse Bridges | one bridge-building game |
| Ice Puck Pilot | `ice-puck-pilot` | `/worlds/mechanics/ice-puck-pilot` | newtons-laws, forces | Merge | Space Hockey | same frictionless pushing |
| Sled Slope | `sled-slope` | `/worlds/mechanics/sled-slope` | friction, forces | Merge | Bike Downhill Race | slopes and friction |
| Cart Collider | `cart-collider` | `/worlds/mechanics/cart-collider` | momentum, energy | Merge | Snooker | momentum in collisions, as drills |
| Elevator Engineer | `elevator-engineer` | `/worlds/mechanics/elevator-engineer` | work-power, energy | Convert | Work and power experiment | a sizing calculation |
| Rolling Race | `rolling-race` | `/worlds/mechanics/rolling-race` | rotation, energy | Rebuild | Rolling Race | a 3D ramp race of shapes |

### Games in the arcade

| Game | Result id | Old link | Topics | Outcome | Target | Why |
|---|---|---|---|---|---|---|
| Pumpkin Launcher | `pumpkin-launcher` | `/games/pumpkin-launcher` | energy, rotation, motion | Rebuild | Pumpkin Launcher | works as direct-manipulation play |
| Spinning Top Arena | `spinning-top-arena` | `/games/spinning-top-arena` | rotation, momentum, friction | Rebuild | Spinning Top Arena | works as direct-manipulation play |
| Sky Crane Stacker | `sky-crane-stacker` | `/games/sky-crane-stacker` | equilibrium, forces, motion | Rebuild | Sky Crane Stacker | works as direct-manipulation play |
| Sling Toss Festival | `sling-toss` | `/games/sling-toss` | circular-motion, velocity, newtons-laws | Rebuild | Sling Toss Festival | works as direct-manipulation play |
| Pulley Pals | `pulley-pals` | `/games/pulley-pals` | work-power, forces | Rebuild | Pulley Pals | works as direct-manipulation play |
| Tank Duel | `tank-duel` | `/games/tank-duel` | motion, gravity, forces | Done | Tank Duel | rebuilt in Phase 12 |
| Domino Rally | `domino-rally` | `/games/domino-rally` | energy, momentum, friction | Rebuild | Domino Rally | works as direct-manipulation play |
| Space Hockey | `space-hockey` | `/games/space-hockey` | newtons-laws, velocity, momentum | Rebuild | Space Hockey | absorbs Ice Puck Pilot |
| Projectile Master | `projectile-master-arcade` | `/games/projectile-master-arcade` | motion, velocity, gravity | Merge | Tank Duel | arcade version of a flagship live game: one version only |

## Electricity & Magnetism

### Games in Physics Worlds

| Game | Result id | Old link | Topics | Outcome | Target | Why |
|---|---|---|---|---|---|---|
| Particle Accelerator Laboratory | `particle-accelerator` | `/worlds/electromagnetism/particle-accelerator` | lorentz-force, electric-fields, relativity | Convert | Particle accelerator experiment | precise field values are the point |
| Electromagnetic Crane | `electromagnetic-crane` | `/worlds/electromagnetism/electromagnetic-crane` | magnetic-fields, current, resistance | Merge | Magnetic Pull | switching an electromagnet to carry loads |
| Power Plant | `power-plant` | `/worlds/electromagnetism/power-plant` | electromagnetic-induction, voltage | Merge | Dynamo Disco | induction by turning a generator |
| Magnetic Maze | `magnetic-maze` | `/worlds/electromagnetism/magnetic-maze` and `/live` | lorentz-force, magnetic-fields | Merge | Magnetic Pull | steering particles through a course |
| Circuit Builder | `circuit-builder` | `/worlds/electromagnetism/circuit-builder` | ohms-law, resistance, current, voltage, electric-circuits | Rebuild | Circuit Builder | 3D workbench with drag-and-drop wiring |
| Electric Detective | `electric-detective` | `/worlds/electromagnetism/electric-detective` | electric-charge, electric-fields | Rebuild | Electric Detective | a 3D mystery of hidden charges |

### Games in the arcade

| Game | Result id | Old link | Topics | Outcome | Target | Why |
|---|---|---|---|---|---|---|
| Maglev Dash | `maglev-dash` | `/games/maglev-dash` | magnetic-fields, forces, acceleration | Merge | Magnetic Pull | flagship (Phase 13) |
| Dynamo Disco | `dynamo-disco` | `/games/dynamo-disco` | electromagnetic-induction, voltage, current | Rebuild | Dynamo Disco | works as direct-manipulation play |
| Spark Soccer | `spark-soccer` | `/games/spark-soccer` | electric-charge, electric-fields | Rebuild | Spark Soccer | works as direct-manipulation play |
| Aurora Guardians | `aurora-guardians` | `/games/aurora-guardians` | lorentz-force, magnetic-fields | Rebuild | Aurora Guardians | works as direct-manipulation play |
| Light Up the City | `light-up-the-city` | `/games/light-up-the-city` | electric-circuits, ohms-law, resistance | Rebuild | Light Up the City | works as direct-manipulation play |
| Magnet Fishing | `magnet-fishing` | `/games/magnet-fishing` | magnetic-fields, current, resistance | Merge | Magnetic Pull | flagship (Phase 13) |
| Balloon Static Party | `balloon-static-party` | `/games/balloon-static-party` | electric-charge, electric-fields | Rebuild | Balloon Static Party | works as direct-manipulation play |
| Magnetic Maze | `magnetic-maze-arcade` | `/games/magnetic-maze-arcade` | lorentz-force, magnetic-fields | Merge | Magnetic Pull | arcade version of a flagship live game: one version only |

## Optics & Light

### Games in Physics Worlds

| Game | Result id | Old link | Topics | Outcome | Target | Why |
|---|---|---|---|---|---|---|
| Microscope Builder | `microscope-builder` | `/worlds/optics/microscope-builder` | optical-instruments, lenses | Merge | Star Spotter Telescope | building instruments from lenses |
| Mirror Illusions | `mirror-illusions` | `/worlds/optics/mirror-illusions` | mirrors, reflection | Merge | Kaleidoscope Studio | mirror images |
| Vision Simulator | `vision-simulator` | `/worlds/optics/vision-simulator` | human-vision, lenses | Convert | Vision experiment | choosing lens power is quantitative |
| Rainbow Creator | `rainbow-creator` | `/worlds/optics/rainbow-creator` | refraction, light-spectrum | Merge | Rainbow Painter | dispersion |
| Laser Maze | `laser-maze` | `/worlds/optics/laser-maze` and `/live` | reflection, refraction | Merge | Laser Heist | one laser-and-mirror game |
| Lens Designer | `lens-designer` | `/worlds/optics/lens-designer` | lenses | Convert | Lens Focal Length experiment | already has a matching lab |
| Soap Bubble Colours | `soap-bubble-colours` | `/worlds/optics/soap-bubble-colours` | optical-interference | Convert | Thin-film experiment | film thickness is read numerically |
| Diffraction Detective | `diffraction-detective` | `/worlds/optics/diffraction-detective` | diffraction | Convert | Diffraction experiment | measurement of slit spacing |

### Games in the arcade

| Game | Result id | Old link | Topics | Outcome | Target | Why |
|---|---|---|---|---|---|---|
| Kingfisher Dive | `kingfisher-dive` | `/games/kingfisher-dive` | refraction | Rebuild | Kingfisher Dive | works as direct-manipulation play |
| Stage Light Show | `stage-light-show` | `/games/stage-light-show` | light-spectrum, human-vision | Rebuild | Stage Light Show | works as direct-manipulation play |
| Star Spotter Telescope | `star-spotter` | `/games/star-spotter` | lenses, optical-instruments | Rebuild | Star Spotter Telescope | works as direct-manipulation play |
| Kaleidoscope Studio | `kaleidoscope-studio` | `/games/kaleidoscope-studio` | mirrors, reflection | Rebuild | Kaleidoscope Studio | works as direct-manipulation play |
| Laser Heist | `laser-heist` | `/games/laser-heist` | reflection, mirrors | Rebuild | Laser Heist | works as direct-manipulation play |
| Rainbow Painter | `rainbow-painter` | `/games/rainbow-painter` | light-spectrum, refraction | Rebuild | Rainbow Painter | works as direct-manipulation play |
| Shadow Puppet Theatre | `shadow-puppets` | `/games/shadow-puppets` | optical-instruments | Rebuild | Shadow Puppet Theatre | works as direct-manipulation play |
| Laser Maze | `laser-maze-arcade` | `/games/laser-maze-arcade` | reflection, refraction | Merge | Laser Heist | arcade version of a flagship live game: one version only |

## Thermodynamics

### Games in Physics Worlds

| Game | Result id | Old link | Topics | Outcome | Target | Why |
|---|---|---|---|---|---|---|
| Solar Cooker | `solar-cooker` | `/worlds/thermodynamics/solar-cooker` | heat-transfer, heat | Merge | Penguin Igloo Builder | a shared thermal building mode |
| Material Detective | `material-detective` | `/worlds/thermodynamics/material-detective` | specific-heat, thermal-equilibrium | Rebuild | Material Detective | a 3D lab investigation |
| Refrigerator Engineer | `refrigerator-engineer` | `/worlds/thermodynamics/refrigerator-engineer` | thermodynamic-laws | Convert | Heat pump experiment | coefficient of performance |
| Steam Engine | `steam-engine` | `/worlds/thermodynamics/steam-engine` | thermodynamic-laws, work-power | Convert | Heat engine experiment | efficiency limits |
| Ice Melting Challenge | `ice-melting` | `/worlds/thermodynamics/ice-melting` | heat, thermal-equilibrium, specific-heat | Merge | Ice Cream Rescue | melting and insulation |
| Temperature Control | `temperature-control` | `/worlds/thermodynamics/temperature-control` and `/live` | temperature, heat-transfer, thermal-equilibrium | Merge | Ice Palace Keeper | keeping a temperature |
| Railway Gap Engineer | `railway-gap-engineer` | `/worlds/thermodynamics/railway-gap-engineer` | thermal-expansion | Convert | Thermal expansion experiment | gap sizes are calculated |
| Entropy Shuffle | `entropy-shuffle` | `/worlds/thermodynamics/entropy-shuffle` | entropy, thermodynamic-laws | Merge | Molecule Mosh Pit | particles mixing |

### Games in the arcade

| Game | Result id | Old link | Topics | Outcome | Target | Why |
|---|---|---|---|---|---|---|
| Popcorn Party | `popcorn-party` | `/games/popcorn-party` | heat, specific-heat, temperature | Rebuild | Popcorn Party | works as direct-manipulation play |
| Ice Palace Keeper | `ice-palace-keeper` | `/games/ice-palace-keeper` | heat-transfer, thermal-equilibrium | Rebuild | Ice Palace Keeper | works as direct-manipulation play |
| Molecule Mosh Pit | `molecule-mosh-pit` | `/games/molecule-mosh-pit` | temperature, entropy, thermodynamic-laws | Rebuild | Molecule Mosh Pit | works as direct-manipulation play |
| Ice Cream Rescue | `ice-cream-rescue` | `/games/ice-cream-rescue` | heat-transfer, heat, temperature | Rebuild | Ice Cream Rescue | works as direct-manipulation play |
| Hot Air Balloon Race | `hot-air-balloon-race` | `/games/hot-air-balloon-race` | temperature, heat | Rebuild | Hot Air Balloon Race | works as direct-manipulation play |
| Penguin Igloo Builder | `penguin-igloo` | `/games/penguin-igloo` | thermal-equilibrium, heat-transfer | Rebuild | Penguin Igloo Builder | works as direct-manipulation play |
| Temperature Control | `temperature-control-arcade` | `/games/temperature-control-arcade` | temperature, heat-transfer, thermal-equilibrium | Merge | Ice Palace Keeper | arcade version of a flagship live game: one version only |

## Astronomy & Astrophysics

### Games in Physics Worlds

| Game | Result id | Old link | Topics | Outcome | Target | Why |
|---|---|---|---|---|---|---|
| Black Hole Explorer | `black-hole-explorer` | `/worlds/astronomy/black-hole-explorer` | black-holes, relativity | Merge | Black Hole Courier | flying near a black hole |
| Asteroid Mission | `asteroid-mission` | `/worlds/astronomy/asteroid-mission` | orbital-mechanics, planetary-motion | Merge | Space Duel | transfers under gravity, as missions |
| Escape Velocity | `escape-velocity` | `/worlds/astronomy/escape-velocity` | escape-velocity, energy | Merge | Rocket Builder & Launcher | reaching escape speed |
| Solar System Builder | `solar-system-builder` | `/worlds/astronomy/solar-system-builder` | planetary-motion, gravity | Rebuild | Solar System Builder | a 3D sandbox with goals |
| Planet Designer | `planet-designer` | `/worlds/astronomy/planet-designer` | gravity, density, escape-velocity | Merge | Planet Bakery | designing planets |
| Orbit Simulator | `orbit-simulator` | `/worlds/astronomy/orbit-simulator` | orbital-mechanics, circular-motion | Merge | Satellite Juggler | launching into orbit |
| Moon Landing | `moon-landing` | `/worlds/astronomy/moon-landing` and `/live` | newtons-laws, forces | Merge | Rocket Builder & Launcher | landing missions |
| Star Classifier | `star-classifier` | `/worlds/astronomy/star-classifier` | stars | Merge | Star Garden | kinds and lives of stars |
| Lightspeed Voyager | `lightspeed-voyager` | `/worlds/astronomy/lightspeed-voyager` | relativity | Convert | Special relativity experiment | clock rates are numeric |

### Games in the arcade

| Game | Result id | Old link | Topics | Outcome | Target | Why |
|---|---|---|---|---|---|---|
| Satellite Juggler | `satellite-juggler` | `/games/satellite-juggler` | orbital-mechanics, gravity, escape-velocity | Rebuild | Satellite Juggler | works as direct-manipulation play |
| Eclipse Chaser | `eclipse-chaser` | `/games/eclipse-chaser` | planetary-motion, gravity | Rebuild | Eclipse Chaser | works as direct-manipulation play |
| Star Garden | `star-garden` | `/games/star-garden` | stars, black-holes | Rebuild | Star Garden | works as direct-manipulation play |
| Black Hole Courier | `black-hole-courier` | `/games/black-hole-courier` | black-holes, relativity | Rebuild | Black Hole Courier | works as direct-manipulation play |
| Slingshot Space Probe | `slingshot-probe` | `/games/slingshot-probe` | gravity, orbital-mechanics | Merge | Space Duel | gravity-assist levels (Phase 13) |
| Planet Bakery | `planet-bakery` | `/games/planet-bakery` | gravity, escape-velocity | Rebuild | Planet Bakery | works as direct-manipulation play |
| Rocket Delivery | `rocket-delivery` | `/games/rocket-delivery` | gravity | Merge | Rocket Builder & Launcher | flagship (Phase 13) |
| Moon Landing | `moon-landing-arcade` | `/games/moon-landing-arcade` | newtons-laws, forces | Merge | Rocket Builder & Launcher | arcade version of a flagship live game: one version only |

## Waves & Sound

### Games in Physics Worlds

| Game | Result id | Old link | Topics | Outcome | Target | Why |
|---|---|---|---|---|---|---|
| Wave Interference | `wave-interference` | `/worlds/waves/wave-interference` | wave-interference | Convert | Sound Interference Lab | already has a matching lab |
| Frequency Detective | `frequency-detective` | `/worlds/waves/frequency-detective` | frequency, wave-interference | Convert | Spectrum experiment | reading a spectrum |
| Echo Explorer | `echo-explorer` | `/worlds/waves/echo-explorer` | sound | Merge | Bat Night Hunt | echo timing |
| Wave Simulator | `wave-simulator` | `/worlds/waves/wave-simulator` | wave-propagation, wave-interference | Convert | Wave experiment | open-ended exploration |
| Virtual Guitar | `virtual-guitar` | `/worlds/waves/virtual-guitar` | wavelength, frequency | Merge | Bottle Band | playing instruments |
| Sound Creator | `sound-creator` | `/worlds/waves/sound-creator` | frequency, amplitude, sound | Convert | Sound synthesis experiment | open-ended exploration |
| Resonance Swing | `resonance-swing` | `/worlds/waves/resonance-swing` and `/live` | resonance, frequency | Merge | Opera Glass Smash | driving at resonance |
| Doppler Chase | `doppler-chase` | `/worlds/waves/doppler-chase` | doppler-effect, sound | Rebuild | Doppler Chase | a 3D chase |

### Games in the arcade

| Game | Result id | Old link | Topics | Outcome | Target | Why |
|---|---|---|---|---|---|---|
| Opera Glass Smash | `opera-glass-smash` | `/games/opera-glass-smash` | resonance, frequency | Rebuild | Opera Glass Smash | works as direct-manipulation play |
| Monster Hush | `monster-hush` | `/games/monster-hush` | wave-interference, amplitude | Rebuild | Monster Hush | works as direct-manipulation play |
| Whale Post | `whale-post` | `/games/whale-post` | wave-propagation, wavelength, sound | Rebuild | Whale Post | works as direct-manipulation play |
| Pendulum Wave Show | `pendulum-wave-show` | `/games/pendulum-wave-show` | frequency, wave-propagation | Rebuild | Pendulum Wave Show | works as direct-manipulation play |
| Bottle Band | `bottle-band` | `/games/bottle-band` | sound, frequency, wavelength | Rebuild | Bottle Band | works as direct-manipulation play |
| Bat Night Hunt | `bat-night-hunt` | `/games/bat-night-hunt` | sound, wave-propagation | Rebuild | Bat Night Hunt | works as direct-manipulation play |
| Surf the Wave | `surf-the-wave` | `/games/surf-the-wave` | wave-interference, amplitude, frequency, wavelength | Rebuild | Surf the Wave | works as direct-manipulation play |
| Resonance Swing | `resonance-swing-arcade` | `/games/resonance-swing-arcade` | resonance, frequency | Merge | Opera Glass Smash | arcade version of a flagship live game: one version only |

## Modern Physics & Quantum Mechanics

### Games in Physics Worlds

| Game | Result id | Old link | Topics | Outcome | Target | Why |
|---|---|---|---|---|---|---|
| Photoelectric Lab | `photoelectric-lab` | `/worlds/modern-physics/photoelectric-lab` | photoelectric-effect | Convert | Photoelectric experiment | a classic measurement |
| Radioactive Countdown | `radioactive-countdown` | `/worlds/modern-physics/radioactive-countdown` | radioactive-decay | Convert | Half-life experiment | statistics of decay |
| Quantum Puzzle | `quantum-puzzle` | `/worlds/modern-physics/quantum-puzzle` | quantum-superposition | Merge | Ghost Hide-and-Seek | superposition and measurement |
| Wave or Particle? | `wave-or-particle` | `/worlds/modern-physics/wave-or-particle` | wave-particle-duality | Merge | Double-Slit Paintball | two-slit pattern |
| Particle Detective | `particle-detective` | `/worlds/modern-physics/particle-detective` | particle-physics, lorentz-force | Merge | Particle Zoo | identifying particles |
| Atom Builder | `atom-builder` | `/worlds/modern-physics/atom-builder` and `/live` | atomic-structure, quantum-mechanics, light-spectrum | Rebuild | Atom Builder | 3D building of atoms |
| Quantum Tunnel | `quantum-tunnel` | `/worlds/modern-physics/quantum-tunnel` | quantum-mechanics | Convert | Tunnelling experiment | probabilities against barrier values |

### Games in the arcade

| Game | Result id | Old link | Topics | Outcome | Target | Why |
|---|---|---|---|---|---|---|
| Ghost Hide-and-Seek | `ghost-hide-and-seek` | `/games/ghost-hide-and-seek` | quantum-superposition, quantum-mechanics | Rebuild | Ghost Hide-and-Seek | works as direct-manipulation play |
| Double-Slit Paintball | `double-slit-paintball` | `/games/double-slit-paintball` | wave-particle-duality, diffraction | Rebuild | Double-Slit Paintball | works as direct-manipulation play |
| Particle Zoo | `particle-zoo` | `/games/particle-zoo` | particle-physics, atomic-structure | Rebuild | Particle Zoo | works as direct-manipulation play |
| Atom Disco | `atom-disco` | `/games/atom-disco` | atomic-structure, quantum-mechanics | Rebuild | Atom Disco | works as direct-manipulation play |
| Ghost Particle Maze | `ghost-particle-maze` | `/games/ghost-particle-maze` | quantum-mechanics, wave-particle-duality | Rebuild | Ghost Particle Maze | works as direct-manipulation play |
| Solar Power Plant | `solar-power-plant` | `/games/solar-power-plant` | photoelectric-effect | Rebuild | Solar Power Plant | works as direct-manipulation play |
| Atom Builder | `atom-builder-arcade` | `/games/atom-builder-arcade` | atomic-structure, quantum-mechanics, light-spectrum | Merge | Atom Builder | arcade version of a flagship live game: one version only |

## Fluid Mechanics

### Games in Physics Worlds

| Game | Result id | Old link | Topics | Outcome | Target | Why |
|---|---|---|---|---|---|---|
| Floating Challenge | `floating-challenge` | `/worlds/fluids/floating-challenge` | buoyancy, density | Merge | Pirate Cargo Ship | buoyancy and density |
| Pipe Puzzle | `pipe-puzzle` | `/worlds/fluids/pipe-puzzle` | fluid-dynamics, bernoulli, viscosity | Rebuild | Pipe Puzzle | 3D pipe building |
| Flight Simulator | `flight-simulator` | `/worlds/fluids/flight-simulator` | aerodynamics | Rebuild | Flight Simulator | flying is natural in 3D |
| Dam Engineer | `dam-engineer` | `/worlds/fluids/dam-engineer` | pressure, engineering-applications | Convert | Dam experiment | forces and torques |
| Water Pressure | `water-pressure` | `/worlds/fluids/water-pressure` | pressure | Merge | Splash Fountain Park | pressure drives the jets |
| Ship Designer | `ship-designer` | `/worlds/fluids/ship-designer` and `/live` | buoyancy | Merge | Pirate Cargo Ship | loading and stability |
| Honey Drop Race | `honey-drop-race` | `/worlds/fluids/honey-drop-race` | viscosity | Merge | Potion Racers | viscosity |

### Games in the arcade

| Game | Result id | Old link | Topics | Outcome | Target | Why |
|---|---|---|---|---|---|---|
| Water Rocket Club | `water-rocket-club` | `/games/water-rocket-club` | pressure, newtons-laws | Merge | Rocket Builder & Launcher | water-rocket missions (Phase 13) |
| Splash Fountain Park | `splash-fountain-park` | `/games/splash-fountain-park` | pressure, fluid-dynamics | Rebuild | Splash Fountain Park | works as direct-manipulation play |
| Kite Festival | `kite-festival` | `/games/kite-festival` | aerodynamics, bernoulli | Rebuild | Kite Festival | works as direct-manipulation play |
| Potion Racers | `potion-racers` | `/games/potion-racers` | viscosity, density | Rebuild | Potion Racers | works as direct-manipulation play |
| Pirate Cargo Ship | `pirate-cargo-ship` | `/games/pirate-cargo-ship` | buoyancy, density | Rebuild | Pirate Cargo Ship | works as direct-manipulation play |
| Submarine Explorer | `submarine-explorer` | `/games/submarine-explorer` | buoyancy, pressure, density | Rebuild | Submarine Explorer | works as direct-manipulation play |
| Paper Plane Contest | `paper-plane-contest` | `/games/paper-plane-contest` | aerodynamics | Rebuild | Paper Plane Contest | works as direct-manipulation play |
| Ship Designer | `ship-designer-arcade` | `/games/ship-designer-arcade` | buoyancy | Merge | Pirate Cargo Ship | arcade version of a flagship live game: one version only |

## Nuclear Physics

### Games in Physics Worlds

| Game | Result id | Old link | Topics | Outcome | Target | Why |
|---|---|---|---|---|---|---|
| Isotope Explorer | `isotope-explorer` | `/worlds/nuclear/isotope-explorer` | isotopes, radioactive-decay | Merge | Isotope Puzzle | isotopes |
| Energy Detective | `energy-detective` | `/worlds/nuclear/energy-detective` | mass-energy | Merge | Mass Magic Market | mass and energy |
| Fusion Simulator | `fusion-simulator` | `/worlds/nuclear/fusion-simulator` | nuclear-fusion | Merge | Star Furnace | fusion |
| Half-Life Challenge | `half-life-challenge` | `/worlds/nuclear/half-life-challenge` | radioactive-decay | Merge | Fossil Detective | dating by decay |
| Nuclear Puzzle | `nuclear-puzzle` | `/worlds/nuclear/nuclear-puzzle` | nuclear-structure, nuclear-fission | Merge | Isotope Puzzle | building nuclei |
| Reactor Operator | `reactor-operator` | `/worlds/nuclear/reactor-operator` and `/live` | nuclear-fission | Rebuild | Reactor Operator | a 3D control room |

### Games in the arcade

| Game | Result id | Old link | Topics | Outcome | Target | Why |
|---|---|---|---|---|---|---|
| Chain Reaction Pinball | `chain-reaction-pinball` | `/games/chain-reaction-pinball` | nuclear-fission | Rebuild | Chain Reaction Pinball | works as direct-manipulation play |
| Radiation Goalie | `radiation-goalie` | `/games/radiation-goalie` | radioactive-decay | Rebuild | Radiation Goalie | works as direct-manipulation play |
| Mass Magic Market | `mass-magic-market` | `/games/mass-magic-market` | mass-energy, nuclear-fusion, nuclear-fission | Rebuild | Mass Magic Market | works as direct-manipulation play |
| Isotope Puzzle | `isotope-puzzle` | `/games/isotope-puzzle` | nuclear-structure, isotopes | Rebuild | Isotope Puzzle | works as direct-manipulation play |
| Fossil Detective | `fossil-detective` | `/games/fossil-detective` | radioactive-decay, isotopes | Rebuild | Fossil Detective | works as direct-manipulation play |
| Star Furnace | `star-furnace` | `/games/star-furnace` | nuclear-fusion | Rebuild | Star Furnace | works as direct-manipulation play |
| Reactor Operator | `reactor-operator-arcade` | `/games/reactor-operator-arcade` | nuclear-fission | Merge | Reactor Operator | arcade version of a flagship live game: one version only |

## Physics in Everyday Life

### Games in Physics Worlds

| Game | Result id | Old link | Topics | Outcome | Target | Why |
|---|---|---|---|---|---|---|
| Amusement Park Physics | `amusement-park-physics` | `/worlds/everyday/amusement-park-physics` | circular-motion | Merge | Roller Coaster Engineer | rides and g-forces |
| Smartphone Detective | `smartphone-detective` | `/worlds/everyday/smartphone-detective` | sensors | Merge | Sensor Spy Robot | sensors |
| Car Safety Engineer | `car-safety-engineer` | `/worlds/everyday/car-safety-engineer` | momentum, transportation | Merge | Egg Crash Buddies | crash safety |
| Kitchen Scientist | `kitchen-scientist` | `/worlds/everyday/kitchen-scientist` | household-physics, heat | Convert | Kitchen heat experiment | energy bookkeeping |
| Tennis Physics | `tennis-physics` | `/worlds/everyday/tennis-physics` | sports-physics | Rebuild | Tennis Physics | a 3D rally with drag and bounce |
| Basketball Challenge | `basketball-challenge` | `/worlds/everyday/basketball-challenge` and `/live` | sports-physics | Rebuild | Basketball Challenge | a 3D shooting game |
| Bicycle Physics | `bicycle-physics` | `/worlds/everyday/bicycle-physics` | transportation, work-power | Merge | Bike Downhill Race | gears and resistance |

### Games in the arcade

| Game | Result id | Old link | Topics | Outcome | Target | Why |
|---|---|---|---|---|---|---|
| Mini Golf | `mini-golf` | `/games/mini-golf` | sports-physics, friction, momentum | Done | Mini Golf | rebuilt in Phase 11 |
| Egg Crash Buddies | `egg-crash-buddies` | `/games/egg-crash-buddies` | transportation, momentum | Rebuild | Egg Crash Buddies | works as direct-manipulation play |
| Sensor Spy Robot | `sensor-spy-robot` | `/games/sensor-spy-robot` | sensors, engineering-applications | Rebuild | Sensor Spy Robot | works as direct-manipulation play |
| Treehouse Bridges | `treehouse-bridges` | `/games/treehouse-bridges` | engineering-applications, forces, equilibrium | Rebuild | Treehouse Bridges | works as direct-manipulation play |
| Skate Park | `skate-park` | `/games/skate-park` | sports-physics, energy, circular-motion | Rebuild | Skate Park | works as direct-manipulation play |
| Bike Downhill Race | `bike-downhill` | `/games/bike-downhill` | sports-physics, transportation | Rebuild | Bike Downhill Race | works as direct-manipulation play |
| Water Balloon Fight | `water-balloon-fight` | `/games/water-balloon-fight` | sports-physics | Rebuild | Water Balloon Fight | works as direct-manipulation play |
| Basketball Challenge | `basketball-challenge-arcade` | `/games/basketball-challenge-arcade` | sports-physics | Merge | Basketball Challenge | arcade version of a flagship live game: one version only |

## New games with no predecessor

Snooker (built in Phase 12) and Space Duel (Phase 13).

## Totals

| Outcome | Entries |
|---|---|
| Convert | 20 |
| Done | 2 |
| Merge | 60 |
| Rebuild | 74 |

## Questions for approval

1. Is it right that no game is retired?
2. Calculation-centred games become experiments. Should any of them stay a game instead?
3. Large merge targets (Rocket Builder & Launcher, Magnetic Pull, Pirate Cargo Ship) take levels from several games. Is that preferred to keeping them separate?
