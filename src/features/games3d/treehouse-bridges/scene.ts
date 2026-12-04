import { createPlaneView, type Kit } from "../../../game-engine/play3d/three/plane";
import type { ViewOptions } from "../../../game-engine/play3d/types";
import { BAY, GUESS_SPOTS, WALK_TIME, pegIndex, pegSpot, pegsOf, siteOf, type BridgeState } from "./rules";

const WOOD = "#8b5a2b";

/** Blue for squeezed, red for stretched, stronger the more of its strength a stick is using. */
function strain(force: number, use: number): string {
  const u = Math.min(1, Math.round(use * 10) / 10);
  if (Math.abs(force) < 1e-6) return WOOD;
  return force < 0 ? `rgb(${Math.round(139 - 100 * u)},${Math.round(90 - 20 * u)},${Math.round(43 + 200 * u)})` : `rgb(${Math.round(139 + 100 * u)},${Math.round(90 - 50 * u)},43)`;
}

function build(kit: Kit, level: number) {
  const site = siteOf(level);
  const pegs = pegsOf(level);
  const spot = (index: number) => pegSpot(level, pegs[index]!);
  const left = spot(pegIndex(level, 0, 0));
  const right = spot(pegIndex(level, site.bays, 0));

  kit.ground(540, "#6fb3d9");
  for (const [x, side] of [[left.x, -1], [right.x, 1]] as const) {
    kit.place(kit.box(WOOD, 34, 480, 60), x + side * 24, 300, -60);
    kit.place(kit.ball("#2f7a3a", 72), x + side * 40, 70, -80);
    kit.place(kit.box("#c98a3c", 100, 66, 40), x + side * 70, left.y - 33, -50);
    kit.place(kit.cone("#ff6b5a", 70, 46), x + side * 70, left.y - 89, -50);
  }
  // Half-metre marks, so stick lengths can be judged.
  for (let col = 0; col <= site.bays; col += 1) kit.label(`${col * BAY} m`, 14).at(spot(pegIndex(level, col, 0)).x, 520 - 50, 30);

  const sticks = Array.from({ length: site.sticks }, () => kit.rod(WOOD, 8));
  const notes = Array.from({ length: 4 }, () => kit.label("", 16));
  const knobs = pegs.map((peg, i) => {
    const knob = kit.ball(peg.fixed ? "#4a5578" : "#fff6d8", 9);
    kit.place(knob, spot(i).x, spot(i).y, 8);
    return knob;
  });
  const cursor = kit.ring(kit.flat("#ff6b5a"), 15, 2.5);
  const squirrels = Array.from({ length: site.squirrels }, () => kit.critter("#c96a3c", 13));
  kit.label("squeezed", 22, "#ffffff", "rgb(39 70 243 / 92%)").at(GUESS_SPOTS.squeezed.x, GUESS_SPOTS.squeezed.y, 40);
  kit.label("stretched", 22, "#ffffff", "rgb(200 40 43 / 92%)").at(GUESS_SPOTS.stretched.x, GUESS_SPOTS.stretched.y, 40);
  const dust = kit.bits(160);

  return ({ current: state }: { current: BridgeState }) => {
    const verdict = state.verdict;
    const walking = state.phase === "testing" ? Math.max(1, Math.min(site.bays - 1, Math.round((state.timer / WALK_TIME) * site.bays))) : null;
    const shown = verdict?.cases.find((item) => item.col === (walking ?? Math.floor(site.bays / 2)));
    const rigid = shown?.solution.rigid ? shown.solution : null;
    let noted = 0;
    sticks.forEach((stick, i) => {
      const pair = state.sticks[i];
      stick.mesh.visible = pair !== undefined;
      if (!pair) return;
      const a = spot(pair[0]);
      const b = spot(pair[1]);
      const force = rigid?.forces[i] ?? 0;
      const use = rigid?.utilisation[i] ?? 0;
      const broken = state.phase === "done" && !state.won && verdict?.weakest === i;
      stick.mesh.material = kit.paint(broken ? "#1d2440" : strain(force, use));
      stick.span(a, b, 0, 0, broken ? 3 : 8);
      if (rigid && (i === verdict?.weakest || use > 0.75) && noted < notes.length) {
        const note = notes[noted++]!;
        note.set(`${force < 0 ? "squeezed" : "stretched"} ${Math.round(use * 100)} %`);
        note.at((a.x + b.x) / 2, (a.y + b.y) / 2 - 18, 40);
        note.sprite.visible = true;
      }
    });
    for (const note of notes.slice(noted)) note.sprite.visible = false;
    knobs.forEach((knob, i) => {
      knob.material = kit.paint(pegs[i]!.fixed ? "#4a5578" : i === state.picked ? "#ffd23f" : "#fff6d8");
      knob.scale.setScalar(i === state.picked ? 1.5 : 1);
    });
    cursor.visible = state.phase === "building";
    kit.place(cursor, spot(state.cursor).x, spot(state.cursor).y, 18);
    const reach = verdict?.failsAt ?? site.bays;
    const travelled = state.phase === "done" ? reach : state.phase === "testing" ? Math.min(reach, (state.timer / WALK_TIME) * site.bays) : 0;
    const x = left.x + (travelled / site.bays) * (right.x - left.x);
    squirrels.forEach((squirrel, k) => kit.place(squirrel, x - 24 - k * 22 + (state.phase === "building" ? 0 : 24), left.y - 18, 16));
    dust(state.fx, 30);
  };
}

export const createBridgeView = (options: ViewOptions) => createPlaneView<BridgeState>(options, { plane: "wall", theme: "day", build, events: (state) => state.events });
