import { createPlaneView, type Kit, type StagePoint } from "../../../game-engine/play3d/three/plane";
import type { FrameView, ViewOptions } from "../../../game-engine/play3d/types";
import { CALM_HEIGHT, SEA, knobSpot, poolOf, waveHeightAt, wavelengthOf, type SurfState } from "./rules";

const DEPTH = 392;
/** Gauge scale: the longest bar stands for the biggest waves two paddles can make. */
const TALLEST = 6;
const BAR = 230;
const GAUGE_Y = 447;

function person(kit: Kit, colour: string) {
  const body = kit.group();
  kit.critter(colour, 18, body);
  return body;
}

function buildScene(kit: Kit, level: number) {
  const spot = poolOf(level);
  // Set back, so the wave gauges below the pool stand in front of it.
  const sand = kit.ground(DEPTH + 4, "#e8c982", 200, 30);
  sand.receiveShadow = false;

  // The pool, drawn as columns of water under the paddle's own wave.
  const water = kit.own("#2f8fe8", 0.75);
  const columns = Array.from({ length: 76 }, (_, i) => ({ x: SEA.x0 + 5 + i * ((SEA.x1 - SEA.x0) / 76), box: kit.box(water, 10.2, 1, 50) }));
  const crest = kit.dots("#ffffff", 3.2, 260);
  kit.rod(kit.flat("#1d4f7a"), 2).span({ x: SEA.x0, y: SEA.y }, { x: SEA.x1 + 6, y: SEA.y }, 28);
  const paddle = kit.place(kit.box("#8a5a2b", 20, 130, 70), SEA.x0 - 16, SEA.y + 20, 0);
  kit.label(spot.paddles === 1 ? "1 paddle" : "2 paddles in step", 23).at(SEA.x0 + 6, DEPTH - 12, 70);

  const knob = kit.group();
  kit.ball(kit.flat("#ffffff"), 17, knob);
  kit.ball(kit.flat("#ff8f3c"), 13, knob).position.z = kit.u(9);
  const size = kit.label("", 25);

  const gauge = (x: number, who: string, low: number, high: number, colour: string) => {
    kit.place(kit.box(kit.flat("#1d2440", 0.85), BAR, 22, 4), x + BAR / 2, GAUGE_Y, 40);
    const wanted = ((high - low) / TALLEST) * BAR;
    kit.place(kit.box(kit.flat("#3ed6a5", 0.9), wanted, 30, 4), x + (low / TALLEST) * BAR + wanted / 2, GAUGE_Y, 42);
    const bar = kit.box(kit.flat("#ffffff"), 1, 12, 4);
    const text = kit.label("", 23);
    text.at(x + BAR / 2, GAUGE_Y - 33, 60);
    kit.label(who, 21).at(x + BAR / 2, GAUGE_Y + 31, 60);
    const face = person(kit, colour);
    kit.place(face, x - 28, GAUGE_Y, 50);
    return { bar, text, face, x };
  };
  const surfer = gauge(110, `wants ${spot.height[0]}–${spot.height[1]} m`, spot.height[0], spot.height[1], "#ff8f3c");
  const swimmers = spot.swimmerPath === null ? null : gauge(645, `calm below ${CALM_HEIGHT} m`, 0, CALM_HEIGHT, "#b197fc");

  const rider = kit.group();
  kit.box("#ffd23f", 62, 8, 24, rider).position.y = kit.u(-20);
  kit.critter("#ff8f3c", 17, rider);
  const sparks = kit.bits();
  let surfedAt: number | null = null;

  return ({ current: state, time, reducedMotion }: FrameView<SurfState>) => {
    const length = wavelengthOf(state.frequency) * SEA.pxPerMetreAcross;
    const surface = (x: number) => SEA.y - state.amplitude * SEA.pxPerMetreUp * Math.cos((2 * Math.PI * (x - SEA.x0)) / length);
    for (const { x, box } of columns) {
      const top = surface(x);
      box.scale.y = Math.max(1, DEPTH - top);
      kit.place(box, x, (DEPTH + top) / 2, 0);
    }
    const line: StagePoint[] = Array.from({ length: 251 }, (_, i) => {
      const x = SEA.x0 + (i / 250) * (SEA.x1 - SEA.x0);
      return { x, y: surface(x) };
    });
    crest.set(line, undefined, 30);
    paddle.rotation.z = reducedMotion ? 0 : Math.sin(time * 2 * Math.PI * state.frequency) * 0.16 * state.amplitude;
    const at = knobSpot(state.amplitude, state.frequency);
    kit.place(knob, at.x, at.y, 44);
    knob.scale.setScalar(state.dragging ? 1.25 : 1);
    size.set(`wave ${wavelengthOf(state.frequency).toFixed(2)} m long`);
    size.at(Math.min(820, Math.max(180, at.x)), at.y - 34, 60);

    const surfed = state.result === "surfed";
    if (!surfed) surfedAt = null;
    else surfedAt ??= time;
    const ride = surfedAt === null ? 0 : reducedMotion ? 0.6 : Math.min(1, (time - surfedAt) / 1.6);
    const riderX = SEA.x0 + 90 + ride * 620;
    kit.place(rider, riderX, surface(riderX) - 22, 52);
    rider.rotation.z = state.result === "wipeout" ? 2.6 : 0;

    const show = (shown: NonNullable<typeof swimmers>, path: number, name: string) => {
      const height = waveHeightAt(level, state.amplitude, state.frequency, path);
      const wide = Math.max(2, (Math.min(TALLEST, height) / TALLEST) * BAR);
      shown.bar.scale.x = wide;
      kit.place(shown.bar, shown.x + wide / 2, GAUGE_Y, 46);
      shown.text.set(`${name}: ${height.toFixed(2)} m waves`);
      shown.face.position.y = kit.pos(shown.x, GAUGE_Y - (reducedMotion ? 0 : Math.sin(time * 5) * height * 2)).y;
    };
    show(surfer, spot.surferPath, "Surfer");
    if (swimmers) show(swimmers, spot.swimmerPath!, "Swimmers");
    sparks(state.fx, 60);
  };
}

export const createSurfView = (options: ViewOptions) => createPlaneView<SurfState>(options, { plane: "wall", theme: "sea", build: (kit, level) => buildScene(kit, level), events: (state) => state.events });
