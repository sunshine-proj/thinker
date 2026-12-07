# Version 2 acceptance review (ROADMAP task 329)

Date: 2026-12-07. Build: `2.0.0-rc.1`. For the product owner.

**Version 2 is not ready to release.** No playtest has been run, nothing has been checked on a real device, and some
games miss parts of PRD §5.4.

"Browser checks" below means headless Chromium and Firefox on a development machine, with phone and tablet screens
emulated.

## PRD §16, item by item

| Criterion | State | Evidence and limits |
|---|---|---|
| Users can navigate all primary sections | Met in browser checks | All 242 pages reachable by links, at desktop and phone size: each has a heading and no axe violation. |
| Every game is a 3D game meeting §5.1–§5.5 and §5.9 | **Not met** | All 80 are 3D. See "Gaps against §5" below. |
| No typed physics value or parameter slider in games | Met | `tests/quality/games3d.test.ts`. |
| Experiment Lab keeps full numeric control | Met | Experiment tests. |
| Physics calculations pass automated tests | Met | 1,981 unit tests. |
| Existing progress is preserved; users can save and resume | Met in browser checks | The last pre-3D build was upgraded to this one on one address: level results, an achievement and old links carried over. Duels resume mid-match; other games restart the level. |
| Core functionality works offline | Met in browser checks | All 80 games open and draw with the server stopped; level 1 of each flagship is won offline. |
| The application is installable | Partly checked | Manifest, icons and service worker verified. Not installed on a real device. |
| Layouts and controls work on phones, tablets and desktops | Met in browser checks | All 80 games at 390×844, 667×375, 768×1024, 1024×768 and desktop: no control cut off, overlapping or under 44 px. Safari and real devices not checked. |
| Playtests show new players can start and finish a first level | **Not checked** | Not run. Protocol: [PLAYTEST.md](./PLAYTEST.md). |
| No major interaction or calculation errors remain | None known | Automated and browser checks only. No person has played through the games. |

## Measured

| Budget (PRD §5.9) | Result |
|---|---|
| First visit ≤ 130 kB JavaScript | 126.0 kB |
| 3D engine and shell ≤ 200 kB | 181.3 kB |
| Playable ≤ 5 s on first visit over 4G | 1.4–2.0 s (emulated, CPU slowed 4×) |
| Playable ≤ 2 s once cached | 0.5–0.7 s |
| 60 fps on a mid-range phone, never below 30 | **Not measured.** The development machine's figures (28–60 fps, software rendering) say nothing about a phone. |
| Memory over a long session | Opening all 80 games twice: the JavaScript heap settled near 21 MB, with no canvas or listener left over. Phone memory, battery and heat not measured. |

## Gaps against §5

Each needs a decision: build it, or change the requirement.

| Requirement | State |
|---|---|
| Unlockable cosmetic items (§5.4) | Six flagship games only. All 80 have stickers: do stickers count? |
| A hint after repeated losses (§5.4) | All games give one. Only the six flagships have a hint for each level; the other 74 repeat the game's physics idea. |
| Camera replays a decisive moment (§5.3) | Six flagship games only. |
| Upright phones (§5.4) | The 74 flat-stage games are small and hard to read upright. They now ask, with a picture, for the phone to be turned; sideways they fill the screen. Whether that is enough is a playtest question. |
| Checked with real players (§5.9) | Not done. |

## Other open points

- ROADMAP task 235, the product owner's approval of the game inventory, is still open.
- The daily challenge can ask for a late level, such as level 20 of Pirate Cargo Ship, which a new player cannot reach
  that day. Changing the existing rotation would change which past days earned a sticker.
- Screen readers have not been tried (task 326).
