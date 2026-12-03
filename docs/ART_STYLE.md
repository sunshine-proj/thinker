# 3D art style guide (ROADMAP task 226)

The shared stage is `src/game-engine/play3d/three/stage.ts`; Mini Golf's scene is the reference implementation.

## Look

- **Bright, chunky, readable.** Low-polygon shapes with flat shading for scenery; smooth shading for the things the
  player controls. Colourful but not childish (AGENTS §9).
- **The play area reads first.** Strongest contrast on the ball, target, obstacles and aim aids. Scenery stays outside
  the play area and is dropped at low quality.
- **Never colour alone.** Surfaces differ in pattern as well (mowing stripes, sand grain), bumpers glow, the guess is a
  ring and the real spot a diamond, and every goal and result is also text.
- **Honest sizes.** Small objects may be drawn larger than life; say so in the game's assumptions, and keep targets
  close to their true capture size so nothing looks like a success that was not one.

## Themes

| Theme | Sky | Ground | Light | Scenery |
|---|---|---|---|---|
| Meadow | `#9fd8ff` | greens | warm sun | round trees |
| Desert | `#ffd9a8` | sandy | warm, strong | cacti, rocks |
| Frost | `#cfe8ff` | teal and white | cool, soft | pines, ice crystals |
| Moon | `#0b1030` | greys | hard white | rocks, stars, the Earth |

## Light, shadows, particles

- One hemisphere light and one directional sun, ACES tone mapping, sRGB output, distance fog in the sky colour.
- Shadow map 1024 (high) or 512 (medium); low quality draws a contact shadow instead (`quality.ts`).
- At most 160 particles (high), 70 (medium), 24 (low). Particles are decoration only and are off under calm motion.

## Camera

Aim (behind and above), follow, whole-course overview, replay and celebration shots come from `camera.ts`. Under
reduced motion the camera cuts instead of flying, and replay and celebration shots do not orbit.

## Files

Prefer geometry and textures built in code. When a game needs files, use GLB (meshopt compressed) for models, WebP
for textures and Opus or AAC for sound, in `public/game-assets/<game id>/`, listed with their sizes in
`src/data/games/games3d.ts`. The budget is 1.5 MB per game. The shell shows download progress before "Play".
Flagship games' files must also be added to the service-worker precache (`npm run verify:pwa` checks).

All names, art, sound and levels are original (PRD §5.1).
