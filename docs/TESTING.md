# Quality testing

Step 80 of the roadmap covers accessibility, responsive design, offline use, browser compatibility and performance.
This page lists what the repository checks automatically and what still has to be verified by a person on real
devices, because a headless test runner cannot do it.

## Run everything

```bash
npm run typecheck
npm run lint
npm test                    # includes tests/quality/*
npm run build
npm run verify:pwa          # manifest, icons, service worker, every built asset precached, offline fallback
npm run verify:performance  # bundle-size budgets on the production build, including 60 kB per game and the 3D engine budgets
npm run verify:games        # every level of every arcade game won with the keyboard alone, every game losable
npx playwright install chromium   # once
npm run test:e2e            # Playwright: builds, serves and tests in Chromium (desktop and Pixel 7)
```

## Automated

| Area | Check | Where |
|---|---|---|
| Accessibility | [axe-core](https://github.com/dequelabs/axe-core) runs on **every route** in the router (all games, experiments, the home, worlds, profile, challenges and achievements pages): names, roles, labels, landmarks, headings, ARIA validity. | `tests/quality/accessibility.test.tsx` |
| Accessibility | Colour contrast of all text colours in `src/styles.css` against their backgrounds (WCAG AA 4.5:1), computed from the stylesheet, because jsdom cannot compute styles for axe's own contrast rule. Disabled controls are exempt. | `tests/quality/css.test.ts` |
| Accessibility | Keyboard focus indicator, skip link, labelled landmarks, reduced-motion media query. | `tests/quality/css.test.ts`, `tests/quality/accessibility.test.tsx` |
| Responsive | Mobile viewport meta tag, 320 px minimum width, tablet and phone breakpoints, fluid charts and diagrams, touch targets of at least 40 px (44 px for primary buttons). | `tests/quality/css.test.ts` |
| Offline | Production build precaches every asset including all lazy page chunks and falls back to the app shell for navigation; progress is stored in IndexedDB with an in-memory fallback and syncs on reconnect. | `npm run verify:pwa`, `tests/pwa.test.tsx`, `tests/services` |
| Performance | Size budgets: entry script ≤ 130 kB gzip, any page chunk ≤ 60 kB gzip, stylesheet ≤ 20 kB gzip, pages code-split. | `npm run verify:performance` |
| Performance | Simulation cost: every lab setting evaluates in under 150 ms, the heaviest game models (N-body, drag, FFT, wave equation) in a fraction of a second, and the orbit integrator is bounded. | `tests/quality/performance.test.ts` |
| End to end | Playwright against the production build, desktop and phone viewports: installable manifest and service worker, offline navigation (reload, worlds, a game, a Knowledge Base page) with the offline message, resuming a game after a reload, keeping a prediction across reloads, a live game with touch controls and no sideways scrolling, and an arcade level won offline. | `e2e/pwa.e2e.ts` |
| Arcade games | Every level of the 67 audited arcade games is won by a keyboard-only plan and every game can be lost: `verify:games` runs the game tests with each headless run recorded (a mock in `tests/setup.ts`, active only with `ARCADE_AUDIT`) and checks the matrix. | `npm run verify:games`, `tests/games/*Arcade.test.ts` |
| Arcade games | For all 17 2D arcade games: every action has a key and none uses the pause keys (Escape, P); every lever of the 11 adapted games reaches each value one key press at a time; under reduced motion the same moment draws the same picture at any clock time; the adapted games can be lost (or are listed as open-ended puzzles with no way to lose); and every physics function or constant a game uses has a physics test. | `tests/quality/arcadeGames.test.ts`, `tests/physics/gameModels.test.ts` |
| Arcade games | Lower detail on slow devices: the shell watches real frame times and, below about 45 fps, draws at one canvas pixel per CSS pixel with less decoration. | `tests/game-engine/frameMonitor.test.ts` |
| Offline | The Games hub, both game shells and every game's own chunk are precached; Playwright opens the hub and wins a level of an arcade game offline. | `npm run verify:pwa`, `e2e/pwa.e2e.ts` |
| Live games | Every level of every real-time game is won by a scripted, physically sensible strategy (and the failure modes trigger), so no level is impossible. | `tests/games/liveGames.test.tsx` |
| Content coverage | Every PRD §4.2 topic is taught by at least one game and has a Knowledge Base entry with units for every symbol. | `tests/games/phaseEightGames.test.tsx`, `tests/features/knowledgeBase.test.tsx` |
| 3D games | Every Mini Golf hole, snooker drill and trick, tank battlefield, rocket mission, magnet course and space arena is won by keyboard, and each game can be lost; snooker rules, billiard and artillery physics, and both computer opponents are tested; the shell runs with a stand-in view (jsdom has no WebGL) for flow, pause on hidden, fallback without 3D, axe and no typed or slider input; Three.js stays out of rules and other pages. Games rebuilt on a 3D stage keep their per-world rule tests in `tests/games`; `stageGames.test.ts` checks the stage mapping and the fixed camera. | `tests/play3d`, `tests/quality/games3d.test.ts`, `tests/games` |
| Browser compatibility | The build targets Vite's `baseline-widely-available` set (Chrome and Edge 107+, Firefox 104+, Safari 16+). | `vite.config.ts` default |

## 3D load time and offline play

`npm run build && node tools/measure-3d.mjs` opens every 3D game on an emulated phone (390 × 844, CPU 4× slower): a first visit over 4G, a cached visit, and play with the server stopped. It fails when a game misses the 5 s or 2 s budget, cannot draw offline or throws an error. Its frame rates come from the development machine and say nothing about a phone.

## Manual checklist (needs real browsers and devices)

These have **not** been run by the automated suite. Before a release, check at least the following.

- [ ] **Rocket Builder, Magnetic Pull and Space Duel on a real mid-range phone** (ROADMAP tasks 258–274). Serve the build over HTTPS so that it installs and works offline. Turn on "Science view" to read the frame rate and quality level: at least 60 fps is the target, and low quality must stay at 30 or more.
  - Rocket Builder: parts drag onto the pad without the finger hiding the target; buttons never cover the pad or rocket; launch, follow and orbit cameras are comfortable; engine sound, smoke and the darkening sky look and sound right through a two-stage flight.
  - Magnetic Pull: hold, tap and drag are told apart reliably; field lines stay readable; later courses stay smooth with lines on.
  - Space Duel: pull-back aiming is comfortable in portrait and landscape; the fading path is visible in sunlight; both ships stay in view.
  - All three: sound, vibration, cosmetics, interruption (switch apps mid-level), airplane mode, and no heat or battery problem after 20 minutes.
- [ ] **Rebuilt games on real phones** (ROADMAP Phase 14, including the Mechanics games of 280–283, the Electricity & Magnetism games of 284–286, the Thermodynamics games of 288–290, the Optics & Light games of 292–294, the Waves & Sound games of 296–298 and the new levels of Snooker, Tank Duel and Sky Crane Stacker): play each upright and sideways. Check that labels can be read, that stage taps (shelf cards, top parts, pendulum balls) can be hit with a finger, and that the touch buttons do not cover anything needed.
- [ ] **3D games on real phones:** frame rate, load time over mobile data, touch aiming, heat and battery (docs/PLAYTEST.md, Mini Golf). jsdom cannot draw 3D; after changing a scene or the 3D shell, look at it in a real browser, desktop and a 390 px phone.
- [ ] **Screen reader:** NVDA with Firefox or Chrome on Windows, VoiceOver with Safari on macOS and iOS, TalkBack on Android. Play one round of a
      game and run one experiment; check that sliders announce their value and unit, that measurements are announced when they change
      (they are `aria-live`), and that the text alternative of every chart is understandable.
- [ ] **Keyboard only:** tab through Home, Physics Worlds, one game and one experiment. Every control reachable, focus always visible, no traps,
      arrow keys change sliders.
- [ ] **Zoom and text size:** 200 % browser zoom and a larger system font; nothing is cut off or overlaps.
- [ ] **Devices:** a small phone (320–360 px wide), a large phone, a tablet in both orientations, a laptop. Check that canvases and charts
      resize, touch targets are comfortable and the bottom navigation does not cover content.
- [ ] **Browsers:** current Chrome, Edge, Firefox and Safari (desktop), Safari on iOS and Chrome on Android. Install the app as a PWA on
      Android and iOS ("Add to Home Screen").
- [ ] **Offline:** load the app online, open one game and one experiment, switch to airplane mode, reload, navigate between pages, finish a round,
      then go back online and confirm the progress is kept. Also try "Update available" after deploying a new build.
- [ ] **Arcade frame rate on a real mid-range phone:** `node tools/measure-frames.mjs` plays level 1 of every arcade game in headless
      Chromium with a phone screen and the CPU slowed 4× and reports frames per second and whether low detail switched on. It draws
      in software, so it stands in for a phone; confirm on a real mid-range Android phone with particles on (any game's win burst).
- [ ] **Performance on a mid-range phone:** open the Solar System Builder, Wave Simulator and the Orbital Motion lab and check that
      sliders respond without noticeable lag (use the browser's performance profiler if in doubt). Run Lighthouse on the production build.
- [ ] **Reduced motion and dark mode:** with "reduce motion" enabled in the operating system, CSS animations stop, the electron lab redraws once per second and live games four times per second; the app has a light theme only.
- [ ] **Live games:** play one live game with a keyboard only, one with touch only and one with a screen reader; check that the action buttons, keys (Space, arrows) and the text description of the scene work.
- [ ] **Sound:** in Doppler Chase, Sound Creator and Virtual Guitar, check the tones play, the mute switch works and nothing is too loud.
- [ ] **Colour-vision:** check charts and diagrams with a colour-blindness simulator; every chart series is also distinguished by a legend, dashes
      or labels.

## Known limits

- Playwright runs in Chromium only; Firefox and WebKit (Safari) still have to be checked by hand (see the checklist).
- Sound is tested by mocking Web Audio; whether tones are audible and pleasant needs a person.
- The axe contrast rule is replaced by the stylesheet check above; text over images or gradients is not covered.
- Layout (overlap, overflow) cannot be tested in jsdom; the CSS checks verify the rules that prevent it, not the rendered result.
