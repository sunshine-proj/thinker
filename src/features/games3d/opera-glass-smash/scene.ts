import { createPlaneView, type Kit, type StagePoint } from "../../../game-engine/play3d/three/plane";
import type { FrameView, ViewOptions } from "../../../game-engine/play3d/types";
import { SOUND_SPEED_20C, envelopeSize, type Envelope } from "../../../physics/waves";
import { CAT, PITCH_MAX, PITCH_MIN, SLIDER, SWING, TABLE_Y, breakSize, glassSpot, glassesOf, isSwingLevel, sliderX, swingLevelOf, swingSeat, type GlassState } from "./rules";
import { swingDegrees } from "./swing";

/** Sound waves are drawn at this many stage pixels per metre, so their spacing is λ to scale. */
const PX_PER_M = 150;
const REACH = 260;

/** Arcs one wavelength apart moving away from a source. */
function waveDots(kit: Kit, colour: string) {
  const dots = kit.dots(colour, 2.6, 260);
  return (x: number, y: number, frequency: number, strength: number, time: number, facing: number, spread: number) => {
    const points: StagePoint[] = [];
    const fade: number[] = [];
    if (strength > 0.02) {
      const wavelength = (SOUND_SPEED_20C / frequency) * PX_PER_M;
      for (let r = 40 + ((time * 60) % wavelength); r < REACH; r += wavelength) {
        for (let i = 0; i <= 18; i += 1) {
          const angle = facing + (i / 18 - 0.5) * spread;
          points.push({ x: x + r * Math.cos(angle), y: y + r * Math.sin(angle) });
          fade.push(Math.min(1, strength) * (1 - r / REACH) + 0.25);
        }
      }
    }
    dots.set(points, (i) => fade[i]!, 16);
  };
}

function cat(kit: Kit) {
  const body = kit.group();
  kit.ball("#ff9a1f", 44, body).scale.set(1, 1.15, 0.9);
  const head = kit.group(body);
  head.position.y = kit.u(66);
  kit.critter("#ffab3d", 34, head);
  for (const side of [-1, 1]) {
    const ear = kit.cone("#ff9a1f", 13, 30, head);
    ear.position.set(kit.u(side * 22), kit.u(32), 0);
    ear.rotation.z = -side * 0.35;
  }
  const mouth = kit.ball(kit.flat("#5a1f2e"), 9, head);
  mouth.position.set(0, kit.u(-14), kit.u(32));
  const bow = kit.box("#e2463b", 30, 10, 12, body);
  bow.position.set(0, kit.u(38), kit.u(36));
  return { body, head, mouth };
}

function buildGlasses(kit: Kit, level: number) {
  const glasses = glassesOf(level);
  kit.ground(500, "#2b2050");
  kit.place(kit.box("#6b3f2a", 600, 18, 110), 620, TABLE_Y + 9, -10);
  for (const x of [346, 894]) kit.place(kit.box("#5a3322", 16, 106, 60), x, TABLE_Y + 70, -10);

  const singer = cat(kit);
  kit.place(singer.body, CAT.x, CAT.y + 40, 10);
  const voice = waveDots(kit, "#ffd23f");

  const stands = glasses.map((spec, index) => {
    const spot = glassSpot(level, index);
    const keep = index > 0;
    const rim = keep ? "#f2b705" : "#7fd0ff";
    const glass = kit.group();
    const tint = kit.own(keep ? "#ffe7a3" : "#d8f1ff", 0.55);
    kit.can(rim, spot.radius * 0.6, 7, glass).position.y = kit.u(4);
    kit.can(rim, 4, 56, glass).position.y = kit.u(32);
    const bowl = kit.can(tint, spot.radius * 0.3, spot.radius * 2, glass, spot.radius);
    bowl.position.y = kit.u(60 + spot.radius);
    const edge = kit.ring(kit.flat(rim), spot.radius, 2.6, glass);
    edge.rotation.x = -Math.PI / 2 + 0.28;
    edge.position.y = kit.u(60 + spot.radius * 2);
    kit.place(glass, spot.x, spot.y, 0);
    const shards = kit.group();
    for (let i = -2; i <= 2; i += 1) {
      const shard = kit.cone(rim, 8, 16, shards);
      shard.position.set(kit.u(i * 15), kit.u(6), kit.u((i % 2) * 12));
      shard.rotation.z = i * 0.7;
    }
    kit.place(shards, spot.x, spot.y, 0);
    kit.label(keep ? "Keep safe" : "Smash me!", 25, "#ffffff", keep ? "rgb(122 84 0 / 92%)" : "rgb(20 90 130 / 92%)").at(spot.x, spot.y + 34, 70);
    return { spec, spot, glass, bowl, edge, shards, ringing: waveDots(kit, rim) };
  });

  // The note slider.
  kit.rod(kit.flat("#8f8ab8"), 10).span({ x: SLIDER.x0, y: SLIDER.y }, { x: SLIDER.x1, y: SLIDER.y }, 0);
  for (let hz = PITCH_MIN; hz <= PITCH_MAX; hz += 100) kit.place(kit.box(kit.flat("#fff2b3"), 3, hz % 500 === 0 ? 22 : 13, 4), sliderX(hz), SLIDER.y + 8, 4);
  for (let hz = PITCH_MIN; hz <= PITCH_MAX; hz += 200) kit.label(`${hz}`, 22, "#fff2b3", "rgb(20 17 43 / 80%)").at(sliderX(hz), SLIDER.y + 36, 20);
  const knob = kit.ball("#ffd23f", 17);
  const note = kit.label("", 26);

  return ({ current: state, time, reducedMotion }: FrameView<GlassState>) => {
    const t = reducedMotion ? 0 : time;
    kit.place(knob, sliderX(state.pitch), SLIDER.y, 14);
    note.set(`Low · ${Math.round(state.pitch)} Hz · high`);
    note.at(440, SLIDER.y - 42, 40);
    singer.head.position.y = kit.u(66 + (state.singing && !reducedMotion ? Math.sin(time * 10) * 3 : 0));
    singer.mouth.scale.set(1, state.singing ? 1.4 : 0.25, 0.6);
    voice(CAT.x + 20, CAT.y - 30, state.pitch, state.singing ? 1 : 0, t, 0, 1.1);
    stands.forEach(({ spec, spot, glass, bowl, edge, shards, ringing }, index) => {
      const broken = state.broken[index] as boolean;
      const wobble = broken ? 0 : envelopeSize(state.wobbles[index] as Envelope) / breakSize(spec);
      glass.visible = !broken;
      shards.visible = broken;
      const shake = reducedMotion ? 0 : Math.sin(time * 70) * wobble * 0.22;
      bowl.scale.set(1 + shake, 1, 1 - shake);
      edge.scale.set(1 + shake, 1 - shake, 1);
      // A glass ringing on its own sends out waves at its own note.
      ringing(spot.x, spot.y - 60 - spot.radius * 2, spec.naturalHz, state.singing ? 0 : wobble * 3, t, Math.PI, Math.PI * 0.8);
    });
  };
}

function buildSwing(kit: Kit, level: number) {
  const spec = swingLevelOf(level);
  kit.ground(470, "#2e6b45");
  for (const side of [-1, 1]) {
    kit.rod("#c98a3c", 18).span({ x: SWING.x + side * 40, y: SWING.y - 6 }, { x: SWING.x + side * 300, y: 480 }, -60);
  }
  kit.rod("#8a5a2b", 20).span({ x: SWING.x - 60, y: SWING.y - 6 }, { x: SWING.x + 60, y: SWING.y - 6 }, -60);
  kit.rod("#8a5a2b", 14).span({ x: SWING.x, y: SWING.y }, { x: SWING.x, y: SWING.y }, -60, 0);

  // The target swing, marked at both ends of the arc.
  const target = (spec.target * Math.PI) / 180;
  const arc = Array.from({ length: 41 }, (_, i) => swingSeat(((i - 20) / 20) * target));
  kit.dots(spec.brake ? "#3ed6a5" : "#8f8ab8", 3, 41).set(arc, undefined, -30);
  for (const side of [-1, 1]) {
    const end = swingSeat(side * target);
    kit.place(kit.ball(kit.flat("#ffd23f"), 8), end.x, end.y + 24, -30);
  }
  kit.label(spec.brake ? `Stop inside ${spec.target}°` : `Goal ${spec.target}°`, 25).at(SWING.x, SWING.y + SWING.rope + 62, 40);

  const ropes = [-1, 1].map((side) => ({ side, rod: kit.rod("#e9e2d0", 5) }));
  const seat = kit.group();
  kit.box("#e2463b", 70, 12, 44, seat);
  const rider = kit.group(seat);
  rider.position.y = kit.u(34);
  kit.critter("#7ab8ff", 28, rider);
  const watcher = cat(kit);
  kit.place(watcher.body, 150, 410, 10);
  const sparks = kit.bits();

  return ({ current: state, time, reducedMotion }: FrameView<GlassState>) => {
    const swing = state.swing!;
    const at = swingSeat(swing.angle);
    for (const { side, rod } of ropes) rod.span({ x: SWING.x + side * 16, y: SWING.y }, { x: at.x + side * 28 * Math.cos(swing.angle), y: at.y - side * 28 * Math.sin(swing.angle) }, 0);
    kit.place(seat, at.x, at.y, 0);
    kit.turn(seat, -swing.angle);
    watcher.mouth.scale.set(1, swing.done && !reducedMotion ? 1 + Math.abs(Math.sin(time * 8)) : 0.3, 0.6);
    watcher.head.rotation.z = -swing.angle * 0.4;
    rider.scale.setScalar(1 + Math.min(0.15, swingDegrees(swing) / 300));
    sparks(state.fx, 30);
  };
}

function buildScene(kit: Kit, level: number) {
  if (isSwingLevel(level)) return buildSwing(kit, level);
  const update = buildGlasses(kit, level);
  const sparks = kit.bits();
  return (frame: FrameView<GlassState>) => {
    update(frame);
    sparks(frame.current.fx, 40);
  };
}

export const createOperaView = (options: ViewOptions) =>
  createPlaneView<GlassState>(options, { plane: "wall", theme: (level) => (isSwingLevel(level) ? "evening" : "night"), build: (kit, level) => buildScene(kit, level), events: (state) => state.events });
