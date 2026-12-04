import type { Course, CourseRun } from "../mechanics/steer";
import { remaining, type Build, type BuildSpec } from "../mechanics/build";
import { circuitBuild, socketPoints, type CircuitReading, type CircuitSpec } from "../mechanics/circuit";
import { mirrorEnds, type Beam, type LightSpec, type Mirrors } from "../mechanics/lightPath";
import type { Aim, LaunchSpec } from "../mechanics/launch";
import type { Mystery, MysterySpec } from "../mechanics/mystery";
import { currentItem, type Sort, type SortSpec } from "../mechanics/sorting";
import { STAGE_UNIT, planToStage } from "../stageRules";
import type { PlanPoint } from "../types";
import type { Kit } from "./plane";

/**
 * The pictures of the shared mechanics (ROADMAP task 277). A game calls the rig it needs inside the `build` of
 * `createPlaneView`, then calls the returned function every frame with the mechanic's state. Positions are in the
 * mechanic's plan metres, on an upright or flat plane. Rigs only read state, and say in words or shape what colour
 * shows (PRD §5.9).
 */
const helpers = (kit: Kit) => {
  const at = (point: PlanPoint) => planToStage(kit.plane, point);
  // Up the screen is +y on an upright plane and −y on a flat one, seen from its near side.
  const above = (point: PlanPoint, metres: number) => at({ x: point.x, y: point.y + (kit.plane === "wall" ? metres : -metres) });
  return { at, above, px: (metres: number) => metres * STAGE_UNIT };
};

export function launchRig(kit: Kit, spec: LaunchSpec) {
  const { at, px } = helpers(kit);
  const origin = at(spec.origin);
  kit.place(kit.ring("#7a4a1a", px(0.4), 5), origin.x, origin.y, 6);
  const band = kit.rod("#e2261b", 5);
  const arrow = kit.arrow("#e2261b", 5);
  const path = kit.dots("#1d2440", 3, 60);
  const power = kit.label("", 18);
  power.at(origin.x, origin.y + (kit.plane === "wall" ? 28 : -28), 40);
  return (aim: Aim, aimPath: readonly PlanPoint[] = []) => {
    const share = (aim.speed - spec.speed.min) / (spec.speed.max - spec.speed.min || 1);
    const towards = (length: number) => at({ x: spec.origin.x + length * Math.cos(aim.angle), y: spec.origin.y + length * Math.sin(aim.angle) });
    band.mesh.visible = aim.pull > 0;
    if (aim.pull > 0) band.span(origin, towards(-Math.min(aim.pull, spec.fullPull)), 8);
    arrow.span(origin, towards(0.8 + 1.7 * share), 12);
    path.set(aimPath.map(at), undefined, 10);
    power.set(`Power ${Math.round(share * 100)}%`);
  };
}

export function courseRig(kit: Kit, course: Course) {
  const { at, px } = helpers(kit);
  const gates = course.gates.map((gate, index) => {
    const centre = at(gate);
    const open = kit.place(kit.ring(kit.flat("#ffd23f"), px(gate.radius), 5), centre.x, centre.y, 10);
    const done = kit.place(kit.ring(kit.flat("#2bd98a", 0.45), px(gate.radius), 3), centre.x, centre.y, 10);
    const number = kit.label(`${index + 1}`, 20);
    number.at(centre.x, centre.y, 24);
    return { open, done, number };
  });
  for (const hazard of course.hazards) {
    const centre = at(hazard);
    kit.place(kit.ball("#c2410c", px(hazard.radius)), centre.x, centre.y);
    kit.label("!", 22, "#ffffff", "#9f1d12").at(centre.x, centre.y, px(hazard.radius) + 8);
  }
  return (run: CourseRun) => {
    gates.forEach(({ open, done, number }, index) => {
      done.visible = index < run.passed;
      open.visible = index >= run.passed;
      // The gate to fly through next is drawn larger and says so.
      open.scale.setScalar(index === run.passed ? 1.15 : 0.85);
      number.set(index < run.passed ? "✓" : index === run.passed ? `Next: ${index + 1}` : `${index + 1}`);
    });
  };
}

/** `drawn` is a slot's size in metres; its tap area is `spec.reach`. */
export function buildRig(kit: Kit, spec: BuildSpec, drawn = spec.reach) {
  const { at, px } = helpers(kit);
  const size = px(drawn);
  const slots = spec.slots.map((slot) => {
    const centre = at(slot);
    kit.place(kit.disc(kit.flat("#ffffff", 0.35), size), centre.x, centre.y, 2);
    const parts = spec.parts.map((part) => {
      const made = kit.place(kit.box(part.colour, size * 1.3, size * 1.3, size * 0.8), centre.x, centre.y, size * 0.45);
      made.name = part.id;
      return made;
    });
    const label = kit.label("", 15);
    label.at(centre.x, centre.y, size + 10);
    return { centre, parts, label };
  });
  const cursor = kit.ring(kit.flat("#ff5db1"), size * 1.15, 4);
  const choice = kit.label("", 20);
  const lowest = Math.min(...spec.slots.map((slot) => slot.y));
  const below = at({ x: 0, y: lowest - drawn * 2 });
  choice.at(below.x, below.y, 30);
  return (build: Build) => {
    slots.forEach(({ parts, label }, index) => {
      parts.forEach((mesh) => (mesh.visible = build.placed[index] === mesh.name));
      label.set(spec.parts.find((part) => part.id === build.placed[index])?.label ?? "");
    });
    const selected = slots[build.slot]!.centre;
    kit.place(cursor, selected.x, selected.y, 8);
    const part = spec.parts[build.part]!;
    choice.set(`${part.label} × ${remaining(spec, build, part.id)}`);
  };
}

export function circuitRig(kit: Kit, spec: CircuitSpec) {
  const { at, above, px } = helpers(kit);
  const points = socketPoints(spec);
  const half = ((spec.stages.length - 1) / 2 + 0.7) * spec.spacing;
  const rail = -((Math.max(...spec.stages) - 1) / 2 + 0.9) * spec.spacing;
  const wire = (from: PlanPoint, to: PlanPoint) => kit.rod("#b45309", 4).span(at(from), at(to), 1);
  // The loop: along the stages, down, back through the battery and up again.
  let socket = 0;
  spec.stages.forEach((count) => {
    const own = points.slice(socket, (socket += count));
    const x = own[0]!.x;
    for (const side of [-0.5, 0.5]) wire({ x: x + side * spec.spacing, y: own[0]!.y }, { x: x + side * spec.spacing, y: own[count - 1]!.y });
    for (const point of own) wire({ x: x - spec.spacing / 2, y: point.y }, { x: x + spec.spacing / 2, y: point.y });
  });
  const edge = ((spec.stages.length - 1) / 2 + 0.5) * spec.spacing;
  for (const side of [-1, 1]) {
    wire({ x: side * edge, y: 0 }, { x: side * half, y: 0 });
    wire({ x: side * half, y: 0 }, { x: side * half, y: rail });
  }
  wire({ x: -half, y: rail }, { x: half, y: rail });
  const battery = at({ x: 0, y: rail });
  kit.place(kit.box("#1d2440", px(1), px(0.45), px(0.45)), battery.x, battery.y, 8);
  kit.label(`${spec.sourceVolts} V`, 18).at(battery.x, battery.y, 36);
  const parts = buildRig(kit, circuitBuild(spec), spec.spacing * 0.22);
  const glows = points.map((point) => {
    const centre = at(point);
    const material = kit.own("#fff3a0", 0.5);
    material.emissive.set("#ffd23f");
    const glow = kit.place(kit.ball(material, px(spec.spacing * 0.2)), centre.x, centre.y, px(spec.spacing * 0.42));
    const text = kit.label("", 15);
    const under = above(point, -spec.spacing * 0.36);
    text.at(under.x, under.y, px(spec.spacing * 0.3));
    return { glow, material, text };
  });
  const status = kit.label("", 22);
  const aside = at({ x: half, y: rail });
  status.at(aside.x + 60, aside.y, 20);
  return (state: Build, reading: CircuitReading | null) => {
    parts(state);
    glows.forEach(({ glow, material, text }, index) => {
      const flow = reading?.sockets[index] ?? { brightness: 0, burnt: false };
      glow.visible = flow.brightness > 0.01;
      material.opacity = Math.min(0.9, 0.15 + flow.brightness * 0.6);
      text.set(flow.burnt ? "Burnt out!" : flow.brightness > 0.01 ? `${Math.round(flow.brightness * 100)}% bright` : "");
    });
    status.set(!reading ? "" : reading.state === "closed" ? `${reading.amps.toFixed(2)} A` : reading.state === "short" ? "Short circuit!" : "Loop is open");
  };
}

/** Most straight pieces of one colour's path that are drawn: the tracer's interaction limit, plus the first. */
const SEGMENTS = 31;

export function lightRig(kit: Kit, spec: LightSpec) {
  const { at, above, px } = helpers(kit);
  for (const element of spec.fixed) {
    if (element.kind === "mirror") kit.rod("#8fa3bd", 7).span(at(element.start), at(element.end), 6);
    else {
      const centre = at({ x: (element.min.x + element.max.x) / 2, y: (element.min.y + element.max.y) / 2 });
      kit.place(kit.box(kit.own("#bfe6ff", 0.45), px(element.max.x - element.min.x), px(element.max.y - element.min.y), 40), centre.x, centre.y, 6);
    }
  }
  const source = at(spec.source);
  kit.place(kit.ball("#1d2440", 14), source.x, source.y, 6);
  const target = at(spec.target);
  kit.place(kit.ring("#1d2440", px(spec.target.radius), 4), target.x, target.y, 6);
  const found = kit.label("", 18);
  const over = above(spec.target, spec.target.radius + 0.5);
  found.at(over.x, over.y, 20);
  const mirrors = spec.mirrors.map((mirror, index) => {
    const rod = kit.rod("#dbe7f5", 8);
    const centre = at(mirror);
    kit.label(`${index + 1}`, 15).at(centre.x + 24, centre.y + 20, 20);
    return rod;
  });
  const chosen = kit.ring(kit.flat("#ff5db1"), 16, 3);
  const beams = spec.colours.map((colour) => Array.from({ length: SEGMENTS }, () => kit.rod(kit.flat(colour.colour), 4)));
  return (state: Mirrors, traced: readonly Beam[]) => {
    spec.mirrors.forEach((mirror, index) => {
      const [start, end] = mirrorEnds(mirror, state.angles[index]!);
      mirrors[index]!.span(at(start), at(end), 6);
    });
    const selected = spec.mirrors[state.selected];
    chosen.visible = selected !== undefined;
    if (selected) kit.place(chosen, at(selected).x, at(selected).y, 8);
    beams.forEach((rods, colour) => {
      const points = traced[colour]?.trace.points ?? [];
      rods.forEach((rod, i) => {
        rod.mesh.visible = i + 1 < points.length;
        if (rod.mesh.visible) rod.span(at(points[i]!), at(points[i + 1]!), 4 + colour);
      });
    });
    const hits = traced.filter((beam) => beam.trace.hitTarget).length;
    found.set(hits === 0 ? "Target dark" : hits === traced.length ? "Target lit!" : `${hits} of ${traced.length} colours`);
  };
}

export function sortRig(kit: Kit, spec: SortSpec) {
  const { at, px } = helpers(kit);
  const size = px(spec.reach);
  const bins = spec.bins.map((bin) => {
    const centre = at(bin);
    kit.place(kit.box(bin.colour, size * 1.6, size, size * 0.6), centre.x, centre.y);
    kit.label(bin.label, 19).at(centre.x, centre.y, size);
    return centre;
  });
  const cursor = kit.ring(kit.flat("#ff5db1"), size, 4);
  const item = kit.ball("#ffd23f", size * 0.45);
  const name = kit.label("", 18);
  const answer = kit.label("", 18);
  const start = at(spec.start);
  answer.at(start.x, start.y + (kit.plane === "wall" ? -size * 1.2 : size * 1.2), 30);
  return (sort: Sort) => {
    const waiting = currentItem(spec, sort);
    const where = at(sort.carried ?? spec.start);
    item.visible = waiting !== null;
    kit.place(item, where.x, where.y, size * 0.5);
    name.set(waiting?.label ?? "");
    name.at(where.x, where.y, size * 1.3);
    kit.place(cursor, bins[sort.bin]!.x, bins[sort.bin]!.y, size * 0.4);
    answer.set(sort.last ? `${sort.last.correct ? "✓" : "✗"} ${sort.last.item.label}` : "");
  };
}

export function mysteryRig(kit: Kit, spec: MysterySpec) {
  const { at, above, px } = helpers(kit);
  const { minX, maxX, minY, maxY } = spec.area;
  const centre = at({ x: (minX + maxX) / 2, y: (minY + maxY) / 2 });
  kit.place(kit.box(kit.flat("#ffffff", 0.18), px(maxX - minX), px(maxY - minY), 4), centre.x, centre.y, -4);
  const probe = kit.ring(kit.flat("#ff5db1"), 14, 4);
  const clues = Array.from({ length: spec.probes }, () => {
    const dot = kit.ball("#1d2440", 7);
    const text = kit.label("", 18);
    return { dot, text };
  });
  const guess = kit.label("", 20);
  const top = at({ x: (minX + maxX) / 2, y: maxY });
  guess.at(top.x, top.y, 50);
  return (mystery: Mystery) => {
    const here = at(mystery.probe);
    kit.place(probe, here.x, here.y, 10);
    clues.forEach(({ dot, text }, index) => {
      const clue = mystery.clues[index];
      dot.visible = clue !== undefined;
      text.set(clue?.reading.text ?? "");
      if (!clue) return;
      const point = at(clue);
      kit.place(dot, point.x, point.y, 8);
      const over = above(clue, 0.6);
      text.at(over.x, over.y, 20);
    });
    guess.set(`Answer: ${spec.suspects[mystery.suspect]!.label}`);
  };
}
