# Quality testing

This page lists what the repository checks automatically and what still has to be verified by a person on real
devices, because a headless test runner cannot do it. The state of the version 2 acceptance criteria is in
[ACCEPTANCE.md](./ACCEPTANCE.md); the playtest with players is in [PLAYTEST.md](./PLAYTEST.md).

## Run everything

```bash
npm run typecheck
npm run lint
npm test                    # includes tests/quality/*
npm run build
npm run verify:pwa          # manifest, icons, service worker, every built asset precached, offline fallback
npm run verify:performance  # bundle-size budgets on the production build, including 60 kB per game and the 3D engine budgets
npm run verify:games        # every level of every game won with the keyboard alone, every game losable
npx playwright install chromium firefox   # once
npm run test:e2e            # Playwright: builds, serves and tests in Chromium (desktop and Pixel 7) and Firefox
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
| End to end | Playwright against the production build, desktop and phone viewports: installable manifest and service worker, offline navigation (reload, worlds, a game, a Knowledge Base page) with the offline message, keeping a won level after a reload, keeping a prediction across reloads, a live game with touch controls and no sideways scrolling, and an arcade level won offline. | `e2e/pwa.e2e.ts` |
| Games | Every level of all 80 games is won by a keyboard-only plan and every game can be lost: `verify:games` runs the game tests with each headless run recorded (a mock in `tests/setup.ts`, active only with `ARCADE_AUDIT`) and fails if a game has none. | `npm run verify:games` |
| Connected content | Every game is a chapter of a world; challenges name levels that exist; no replaced game is named; daily stickers survive moved challenges. | `tests/features/connectedContent.test.tsx` |
| Games | Lower detail on slow devices: the shell watches real frame times and lowers the graphics quality. | `tests/play3d/frameMonitor.test.ts` |
| Offline | The Games hub, the game shell and every game's own chunk are precached; Playwright opens the hub and wins a level offline. | `npm run verify:pwa`, `e2e/pwa.e2e.ts` |
| Flagship games | From the Games hub, level 1 of each of the six flagship games is won online and offline and kept after a reload: by keyboard on desktop, with the on-screen buttons on the phone. | `e2e/flagship.e2e.ts` |
| Updates | A changed build is published on the same address: the app offers it, waits for the learner, keeps progress and still works offline. | `e2e/update.e2e.ts` |
| Real browser | axe with its contrast rule on one page of each kind; a game on a small phone held upright and sideways keeps every control on screen. | `e2e/layout.e2e.ts` |
| Content coverage | Every PRD §4.2 topic is taught by at least one game and has a Knowledge Base entry with units for every symbol. | `tests/games/phaseEightGames.test.tsx`, `tests/features/knowledgeBase.test.tsx` |
| 3D games | Every Mini Golf hole, snooker drill and trick, tank battlefield, rocket mission, magnet course and space arena is won by keyboard, and each game can be lost; snooker rules, billiard and artillery physics, and both computer opponents are tested; the shell runs with a stand-in view (jsdom has no WebGL) for flow, pause on hidden, fallback without 3D, axe and no typed or slider input; Three.js stays out of rules and other pages. Games rebuilt on a 3D stage keep their per-world rule tests in `tests/games`; `stageGames.test.ts` checks the stage mapping and the fixed camera. | `tests/play3d`, `tests/quality/games3d.test.ts`, `tests/games` |
| Browser compatibility | The build targets Vite's `baseline-widely-available` set (Chrome and Edge 107+, Firefox 104+, Safari 16+). | `vite.config.ts` default |

## 3D load time and offline play

`npm run build && node tools/measure-3d.mjs` opens every 3D game on an emulated phone (390 × 844, CPU 4× slower): a first visit over 4G, a cached visit, and play with the server stopped. It fails when a game misses the 5 s or 2 s budget, cannot draw offline or throws an error. Its frame rates come from the development machine and say nothing about a phone.

## Manual checklist (needs real devices and people)

None of these has been run. They are ROADMAP tasks 324–327. Serve the build over HTTPS so that it installs.

### Devices and browsers (324)

On an iPhone (Safari), an Android phone (Chrome), a tablet and a desktop (Chrome, Edge, Firefox, Safari):

- [ ] Install the app ("Add to Home Screen" on iOS), open it from the icon, and check the notch and home bar areas.
- [ ] Play one flagship and one flat-stage game, upright and sideways. Labels readable, stage taps (shelf cards, top
      parts, pendulum balls) hit with a finger, buttons covering nothing needed.
- [ ] Turn the phone in the middle of a level: the game keeps going and nothing is cut off.
- [ ] Sound plays after the first tap, the mute switch works, nothing is too loud, vibration works where supported.
- [ ] 200 % zoom and a larger system font: nothing is cut off or overlaps.
- [ ] Safari and WebKit have not been run at all, automated or by hand.

### Performance on a mid-range phone (325)

- [ ] Turn on "Science view" to read the frame rate and quality level: 60 fps is the target, low quality at least 30.
- [ ] Play for 30 minutes across several games, including Solar System Builder, Magnetic Pull with field lines and
      late Tank Duel craters. Note heat, battery used and any slow-down or reload.
- [ ] Switch apps mid-level and come back; the game is paused and intact.

### Accessibility (326)

- [ ] **Screen reader:** NVDA on Windows, VoiceOver on macOS and iOS, TalkBack on Android. Play one level of a game and run
      one experiment: goals, messages and results announced; sliders give value and unit; charts have a usable text
      alternative.
- [ ] **Keyboard only:** tab through Home, Physics Worlds, one game and one experiment. Focus always visible, no traps.
- [ ] **Reduced motion:** with "reduce motion" on in the operating system, camera moves and particles are calm.
- [ ] **Colour vision:** with a colour-blindness simulator, check charts and the games where colour matters (Rainbow
      Painter, Stage Light Show, Atom Disco, circuit and magnet poles): each also has text, shape or position.

### Offline and updates (327)

- [ ] On a real phone: install, wait for "ready to work offline", switch on airplane mode, play and finish levels, return
      online. After deploying a new build, accept "Reload to update" and check that progress is still there.

## Known limits

- Playwright runs Chromium and Firefox. WebKit needs system libraries the development machine does not have.
- Sound is tested by mocking Web Audio; whether tones are audible and pleasant needs a person.
- jsdom's axe run skips contrast; real colours are checked by `e2e/layout.e2e.ts` on one page of each kind, not on all.
- Frame rates measured on the development machine say nothing about a phone.
