import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Group } from "three";
import { describe, expect, it, vi } from "vitest";
import { GAMES_3D } from "../../src/data/games/games3d";
import { CONVERTED_GAMES, MERGED_GAMES } from "../../src/game-engine/progression/mergedGames";
import { POINTER_DOWN, POINTER_UP, type ArcadeAction } from "../../src/game-engine/play3d/arcadeTypes";
import { CAMERA_KEYS } from "../../src/game-engine/play3d/Game3DPage";
import { BUILD_ACTIONS, createBuild, remaining, stepBuild, type BuildSpec } from "../../src/game-engine/play3d/mechanics/build";
import { CIRCUIT_ACTIONS, readCircuit, stepCircuit, type CircuitSpec } from "../../src/game-engine/play3d/mechanics/circuit";
import { MECHANIC_GROUPS } from "../../src/game-engine/play3d/mechanics/groups";
import { LAUNCH_ACTIONS, createAim, launchVelocity, previewPath, stepAim, type LaunchSpec } from "../../src/game-engine/play3d/mechanics/launch";
import { LIGHT_ACTIONS, claimsMirror, createMirrors, lit, stepMirrors, traceBeams, type LightSpec } from "../../src/game-engine/play3d/mechanics/lightPath";
import { MYSTERY_ACTIONS, mysteryStars, mysteryStatus, startMystery, stepMystery, type MysterySpec } from "../../src/game-engine/play3d/mechanics/mystery";
import { SORT_ACTIONS, currentItem, sortStars, sortStatus, startSort, stepSort, type SortSpec } from "../../src/game-engine/play3d/mechanics/sorting";
import { STEER_ACTIONS, crosses, poweredSteering, readSteering, startCourse, stepCourse, type Course } from "../../src/game-engine/play3d/mechanics/steer";
import { buildRig, circuitRig, courseRig, launchRig, lightRig, mysteryRig, sortRig } from "../../src/game-engine/play3d/three/mechanics";
import { createKit } from "../../src/game-engine/play3d/three/plane";
import type { Stage } from "../../src/game-engine/play3d/three/stage";
import type { Input3D, PlanPoint } from "../../src/game-engine/play3d/types";
import { stepShot } from "../../src/physics/mechanics/artillery";
import { solveCircuitBoard } from "../../src/physics/electromagnetism/circuitBoard";
import { Vector2 } from "../../src/physics/core";

/** The shared 3D mechanics (ROADMAP task 277): playable by keyboard and by pointer, headlessly, and drawn by rigs. */
const idle: Input3D = { pointer: null, held: new Set(), pressed: new Set(), gesture: null, guess: null };
const press = (...ids: string[]): Input3D => ({ ...idle, pressed: new Set(ids) });
const hold = (...ids: string[]): Input3D => ({ ...idle, held: new Set(ids) });
const pointer = (ground: PlanPoint | null, down: boolean, ...pressed: string[]): Input3D => ({ ...idle, pointer: { ground, down, claimed: true }, pressed: new Set(pressed) });
const touch = (at: PlanPoint) => pointer(at, true, POINTER_DOWN);
const drag = (at: PlanPoint) => pointer(at, true);
const lift = (at: PlanPoint | null) => pointer(at, false, POINTER_UP);

const launch: LaunchSpec = { origin: { x: 0, y: 1 }, angle: { min: 0, max: 1.5, start: 0.5, perSecond: 1 }, speed: { min: 2, max: 20, start: 10, perSecond: 6 }, grab: 1.5, fullPull: 3 };
const course: Course = { gates: [{ x: 2, y: 0, radius: 0.5 }, { x: 4, y: 0, radius: 0.5 }], hazards: [{ x: 3, y: 2, radius: 0.5 }], fuelSeconds: 2 };
const build: BuildSpec = { slots: [{ x: -1, y: 0 }, { x: 0, y: 0 }, { x: 1, y: 0 }], parts: [{ id: "beam", label: "Beam", stock: 2, colour: "#a86b32" }, { id: "brace", label: "Brace", stock: 1, colour: "#4b6bd6" }], reach: 0.4 };
const circuit: CircuitSpec = {
  sourceVolts: 12,
  stages: [1, 2],
  spacing: 2,
  parts: [
    { id: "lamp", label: "Lamp", stock: 3, colour: "#ffd23f", kind: "lamp", ohms: 12, ratedWatts: 6 },
    { id: "resistor", label: "Resistor", stock: 1, colour: "#a86b32", kind: "resistor", ohms: 6 },
    { id: "wire", label: "Wire", stock: 3, colour: "#b45309", kind: "wire", ohms: 0 },
  ],
};
const light: LightSpec = {
  width: 10,
  height: 10,
  source: { x: 1, y: 5, direction: 0 },
  mirrors: [{ x: 5, y: 5, length: 1.5, angle: Math.PI / 2 }],
  fixed: [],
  target: { x: 5, y: 8, radius: 0.4 },
  colours: [{ id: "red", colour: "#e2261b", indexShift: 0 }],
};
const sorting: SortSpec = {
  start: { x: 0, y: 3 },
  items: [{ id: "a", label: "Cork", bin: "floats" }, { id: "b", label: "Iron", bin: "sinks" }],
  bins: [{ id: "floats", label: "Floats", x: -2, y: 0, colour: "#4b6bd6" }, { id: "sinks", label: "Sinks", x: 2, y: 0, colour: "#4a5578" }],
  reach: 0.8,
  allowedMistakes: 0,
};
const mystery: MysterySpec = {
  area: { minX: -4, maxX: 4, minY: -3, maxY: 3 },
  suspects: [{ id: "left", label: "On the left" }, { id: "right", label: "On the right" }],
  answer: "right",
  probes: 2,
  probeSpeed: 4,
  measure: (at) => ({ value: at.x, text: `${at.x.toFixed(1)} V` }),
};

describe("shared mechanics", () => {
  it("give every action its own key and leave the camera and pause keys to the shell", () => {
    const reserved = ["Escape", "p", ...Object.keys(CAMERA_KEYS)].map((key) => key.toLowerCase());
    for (const actions of [LAUNCH_ACTIONS, STEER_ACTIONS, BUILD_ACTIONS, CIRCUIT_ACTIONS, LIGHT_ACTIONS, SORT_ACTIONS, MYSTERY_ACTIONS] as (readonly ArcadeAction[])[]) {
      const keys = actions.flatMap((action) => action.keys.map((key) => key.toLowerCase()));
      expect(actions.every((action) => action.keys.length > 0)).toBe(true);
      expect(new Set(keys).size).toBe(keys.length);
      expect(keys.filter((key) => reserved.includes(key))).toEqual([]);
    }
  });

  it("launch: aims by keys or by pulling back, and fires on release", () => {
    const aimed = stepAim(createAim(launch), launch, hold("angle-up", "power-up"), 0.5);
    expect(aimed.fired).toBeNull();
    expect(aimed.aim).toMatchObject({ angle: 1, speed: 13 });
    expect(stepAim(aimed.aim, launch, press("launch"), 0.01).fired).toEqual(launchVelocity(aimed.aim));
    // Pulling down and to the left throws up and to the right.
    const pulled = stepAim(createAim(launch), launch, drag({ x: -3, y: -2 }), 0.01).aim;
    expect(pulled.angle).toBeCloseTo(Math.PI / 4);
    expect(pulled.speed).toBe(20);
    const thrown = stepAim(pulled, launch, lift({ x: -3, y: -2 }), 0.01);
    expect(thrown.fired!.vx).toBeCloseTo(20 * Math.cos(Math.PI / 4));
    expect(thrown.aim.pull).toBe(0);
    expect(stepAim(pulled, launch, lift(null), 0.01).fired, "a cancelled press").toBeNull();
    const tiny = stepAim(createAim(launch), launch, drag({ x: 0.1, y: 1 }), 0.01).aim;
    expect(stepAim(tiny, launch, lift({ x: 0.1, y: 1 }), 0.01).fired, "a pull too short to count").toBeNull();
  });

  it("launch: shortens the aim line without changing the flight model", () => {
    const start = { x: 0, y: 1, vx: 10, vy: 10 };
    const fly = (share: number) => previewPath(start, (shot, dt) => stepShot(shot, { gravity: 9.81, wind: 0, drag: 0 }, dt), { seconds: 5, share, landed: (shot) => shot.y < 0 });
    expect(fly(1).length).toBeGreaterThan(fly(0.25).length);
    expect(fly(1).slice(0, fly(0.25).length)).toEqual(fly(0.25));
    expect(fly(0)).toEqual([]);
    expect(Math.min(...fly(1).map((point) => point.y))).toBeGreaterThanOrEqual(0);
  });

  it("steer: follows keys or the finger, never faster on a diagonal", () => {
    const diagonal = readSteering(hold("steer-up", "steer-right"), { x: 0, y: 0 }, 2);
    expect(Math.hypot(diagonal.x, diagonal.y)).toBeCloseTo(1);
    expect(readSteering(drag({ x: 1, y: 0 }), { x: 0, y: 0 }, 2)).toEqual({ x: 0.5, y: 0 });
    expect(readSteering(idle, { x: 0, y: 0 }, 2)).toEqual({ x: 0, y: 0 });
  });

  it("steer: passes gates in order, cannot jump through things, and runs out of fuel", () => {
    expect(crosses({ x: -5, y: 0 }, { x: 5, y: 0 }, { x: 0, y: 0.2, radius: 0.3 })).toBe(true);
    const right = { x: 1, y: 0 };
    const skipped = stepCourse(startCourse(), course, { x: 3.4, y: 0 }, { x: 4.6, y: 0 }, right, 0.1);
    expect(skipped.passed).toBe(0);
    const first = stepCourse(startCourse(), course, { x: 1, y: 0 }, { x: 2, y: 0 }, right, 0.5);
    const done = stepCourse(first, course, { x: 2, y: 0 }, { x: 4, y: 0 }, right, 0.5);
    expect(done).toMatchObject({ passed: 2, finished: true, fuel: 0.5 });
    expect(stepCourse(done, course, { x: 3, y: 0 }, { x: 3, y: 4 }, right, 1)).toBe(done);
    expect(stepCourse(first, course, { x: 3, y: 0 }, { x: 3, y: 4 }, right, 0.1).crashed).toBe(true);
    const empty = stepCourse(startCourse(), course, { x: 0, y: 0 }, { x: 0, y: 0 }, right, 3);
    expect(poweredSteering(empty, right)).toEqual({ x: 0, y: 0 });
  });

  it("build: places from a limited stock by keys or taps, and keeps fixed slots", () => {
    let state = createBuild(build);
    state = stepBuild(build, state, press("place")).build;
    state = stepBuild(build, state, press("slot-next", "place")).build;
    expect(state.placed).toEqual(["beam", "beam", null]);
    expect(stepBuild(build, state, press("slot-next", "place")).event).toBe("refused");
    const swapped = stepBuild(build, state, press("part-next", "place"));
    expect(swapped.build.placed).toEqual(["beam", "brace", null]);
    expect(remaining(build, swapped.build, "beam")).toBe(1);
    expect(stepBuild(build, state, touch({ x: -1.1, y: 0.1 })).event).toBe("removed");
    expect(stepBuild(build, state, touch({ x: 8, y: 8 })).event).toBeNull();
    expect(stepBuild(build, createBuild(build, { 2: "brace" }), touch({ x: 1, y: 0 }), new Set([2])).event).toBe("refused");
    expect(stepBuild(build, state, press("test")).event).toBe("test");
  });

  it("circuit: solves what is placed, and knows open, short and burnt", () => {
    expect(readCircuit(circuit, [null, null, null]).state).toBe("open");
    // One lamp, then two lamps side by side: 12 Ω + 6 Ω over 12 V.
    const lamps = readCircuit(circuit, ["lamp", "lamp", "lamp"]);
    expect(lamps.amps).toBeCloseTo(12 / 18);
    expect(lamps.sockets[0]!.brightness).toBeCloseTo(((12 / 18) ** 2 * 12) / 6);
    expect(lamps.sockets[1]!.amps).toBeCloseTo(lamps.amps / 2);
    const bypassed = readCircuit(circuit, ["lamp", "lamp", "wire"]);
    expect(bypassed.sockets.map((socket) => socket.volts)).toEqual([12, 0, 0]);
    expect(bypassed.sockets[0]!.burnt).toBe(true);
    expect(readCircuit(circuit, ["wire", "wire", null])).toMatchObject({ state: "short", amps: 0 });
    expect(stepCircuit(circuit, { placed: [null, null, null], slot: 0, part: 0 }, press("place")).build.placed[0]).toBe("lamp");
    expect(() => solveCircuitBoard(0, [[1]])).toThrow(RangeError);
    expect(() => solveCircuitBoard(1, [[-1]])).toThrow(RangeError);
    expect(solveCircuitBoard(6, [[0, 0, 5], [3]]).sockets.map((socket) => socket.amps)).toEqual([1, 1, 0, 2]);
  });

  it("light path: turns a mirror by keys or by dragging until the beam reaches the target", () => {
    let state = createMirrors(light);
    expect(lit(traceBeams(light, state))).toBe(false);
    // A mirror at 45° sends the beam straight up.
    for (let i = 0; i < 400 && !lit(traceBeams(light, state)); i += 1) state = stepMirrors(light, state, hold("turn-right"), 1 / 120);
    expect(lit(traceBeams(light, state))).toBe(true);
    expect(claimsMirror(light, { x: 5.5, y: 5.5 })).toBe(true);
    expect(claimsMirror(light, { x: 1, y: 1 })).toBe(false);
    const grabbed = stepMirrors(light, createMirrors(light), touch({ x: 5, y: 5.2 }), 1 / 120);
    const turned = stepMirrors(light, grabbed, drag({ x: 6, y: 6 }), 1 / 120);
    expect(turned.angles[0]).toBeCloseTo(Math.PI / 4);
    expect(lit(traceBeams(light, turned))).toBe(true);
    expect(stepMirrors(light, turned, lift({ x: 6, y: 6 }), 1 / 120).held).toBe(-1);
  });

  it("sorting: is won by keys or by dragging, and lost by too many mistakes", () => {
    let state = stepSort(sorting, startSort(), press("drop"));
    state = stepSort(sorting, state, press("bin-next", "drop"));
    expect(sortStatus(sorting, state)).toBe("won");
    expect(sortStars(state)).toBe(3);
    const carried = stepSort(sorting, startSort(), touch(sorting.start));
    const moved = stepSort(sorting, carried, drag({ x: -2, y: 0 }));
    expect(stepSort(sorting, moved, lift({ x: -2, y: 0 }))).toMatchObject({ done: 1, mistakes: 0, carried: null });
    expect(stepSort(sorting, moved, lift(null))).toMatchObject({ done: 0, carried: null });
    const wrong = stepSort(sorting, startSort(), touch({ x: 2, y: 0 }));
    expect(sortStatus(sorting, wrong)).toBe("lost");
    expect(currentItem(sorting, wrong)).toBeNull();
    expect(stepSort(sorting, wrong, press("drop"))).toBe(wrong);
  });

  it("mystery: measures a limited number of times, then accepts one answer", () => {
    let state = startMystery(mystery);
    state = stepMystery(mystery, state, press("measure"), 0.1);
    state = stepMystery(mystery, state, press("measure"), 0.1);
    expect(state.clues, "the same spot twice costs once").toHaveLength(1);
    for (let i = 0; i < 100; i += 1) state = stepMystery(mystery, state, hold("probe-right"), 0.1);
    expect(state.probe.x).toBe(4);
    state = stepMystery(mystery, state, press("measure"), 0.1);
    state = stepMystery(mystery, state, touch({ x: 1, y: 1 }), 0.1);
    expect(state.clues.map((clue) => clue.reading.value)).toEqual([0, 4]);
    const right = stepMystery(mystery, state, press("suspect-next", "accuse"), 0.1);
    expect(mysteryStatus(mystery, right)).toBe("won");
    expect(mysteryStars(mystery, right)).toBe(1);
    expect(mysteryStatus(mystery, stepMystery(mystery, state, press("accuse"), 0.1))).toBe("lost");
  });
});

describe("mechanic rigs", () => {
  // jsdom has no 2D canvas; labels then keep their place without a picture.
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);

  const draw = (plane: "wall" | "floor") => {
    const root = new Group();
    return { root, kit: createKit(plane, {} as Stage, root) };
  };

  it("draw every mechanic upright and flat from its state alone", () => {
    for (const plane of ["wall", "floor"] as const) {
      const { root, kit } = draw(plane);
      const frames = [
        () => launchRig(kit, launch)({ ...createAim(launch), pull: 1 }, [{ x: 1, y: 2 }]),
        () => courseRig(kit, course)({ ...startCourse(), passed: 1 }),
        () => buildRig(kit, build)(createBuild(build, { 0: "beam" })),
        () => circuitRig(kit, circuit)({ placed: [null, null, null], slot: 0, part: 0 }, readCircuit(circuit, [null, null, null])),
        () => lightRig(kit, { ...light, fixed: [{ kind: "mirror", start: new Vector2(1, 1), end: new Vector2(2, 1) }, { kind: "block", min: new Vector2(7, 1), max: new Vector2(8, 2), refractiveIndex: 1.5 }] })(createMirrors(light), traceBeams(light, createMirrors(light))),
        () => sortRig(kit, sorting)(startSort()),
        () => mysteryRig(kit, mystery)(stepMystery(mystery, startMystery(mystery), press("measure"), 0.1)),
      ];
      for (const frame of frames) {
        const before = root.children.length;
        frame();
        expect(root.children.length).toBeGreaterThan(before);
      }
    }
  });

  it("show the part that is placed and hide the others", () => {
    const { root, kit } = draw("wall");
    const update = circuitRig(kit, circuit);
    const state = { placed: ["lamp", null, "wire"], slot: 1, part: 0 };
    update(state, readCircuit(circuit, state.placed));
    const shown = (name: string) => root.children.filter((child) => child.name === name && child.visible).length;
    expect([shown("lamp"), shown("wire"), shown("resistor")]).toEqual([1, 1, 0]);
  });
});

describe("the inventory grouped by mechanic", () => {
  const inventory = readFileSync(join(__dirname, "../../docs/GAME_INVENTORY.md"), "utf8");
  const open = inventory.split("\n").flatMap((line) => {
    const cells = line.split("|").map((cell) => cell.trim());
    const id = /^`([a-z0-9-]+)`$/.exec(cells[2] ?? "")?.[1];
    if (!id || cells.length < 8 || (cells[5] !== "Rebuild" && cells[5] !== "Merge")) return [];
    const applied = cells[5] === "Merge" ? id in MERGED_GAMES : id in GAMES_3D;
    expect(CONVERTED_GAMES[id], id).toBeUndefined();
    return applied ? [] : [id];
  });
  const grouped = Object.values(MECHANIC_GROUPS).flat();

  it("puts every entry still to be reworked in exactly one group", () => {
    expect(new Set(grouped).size).toBe(grouped.length);
    // Entries applied since the grouping was made may stay listed.
    expect(open.filter((id) => !grouped.includes(id))).toEqual([]);
    expect(grouped.filter((id) => !inventory.includes(`\`${id}\``))).toEqual([]);
  });

  it("is the same as the table in the inventory", () => {
    const section = inventory.slice(inventory.indexOf("## Mechanic groups"), inventory.indexOf("\n## Mechanics\n"));
    const listed = section.split("\n").filter((line) => /^\| (Stage|Launch|Steer|Build|Circuit|Light path|Sorting|Mystery) /.test(line)).map((line) => [...line.split("|")[3]!.matchAll(/`([a-z0-9-]+)`/g)].map((match) => match[1]));
    expect(listed).toEqual(Object.values(MECHANIC_GROUPS));
  });
});
