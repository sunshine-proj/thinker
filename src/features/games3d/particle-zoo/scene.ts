import { createPlaneView, type Kit } from "../../../game-engine/play3d/three/plane";
import type { FrameView, ViewOptions } from "../../../game-engine/play3d/types";
import { PAIR_THRESHOLD_GEV, chargeThirdsOf, formatCharge, hadronContent, pairChances, type Flavour, type QuarkCard } from "../../../physics/quantum";
import { describeTrial, trialRadius, type DetectiveCase } from "./detective";
import { BOWL, DIAL, FLAVOUR_COLOURS, RING, STACKS, bowlSpot, caseOf, countOf, dialY, remainingOrders, stackSpot, zooLevelOf, type ZooState } from "./rules";

/** A quark card: solid for a quark, dark with a coloured rim for an antiquark. */
function makeCard(kit: Kit, card: QuarkCard) {
  const made = kit.group();
  kit.box(FLAVOUR_COLOURS[card.flavour], 54, 62, 8, made);
  if (card.anti) kit.box("#1d2440", 42, 50, 4, made).position.z = kit.u(5);
  const lines = [`${card.anti ? "anti-" : ""}${card.flavour}`, formatCharge(chargeThirdsOf(card))];
  lines.forEach((line, i) => kit.label(line, 19, "#1d2440", "rgb(255 255 255 / 92%)", made).sprite.position.set(0, kit.u(i ? -14 : 10), kit.u(20)));
  return made;
}

function buildCollider(kit: Kit, level: number) {
  const entry = zooLevelOf(level);
  kit.place(kit.ring("#8fa3c8", RING.r, 7), RING.x, RING.y, 0);
  const beams = ["#ff6b5a", "#5ab4ff"].map((colour) => kit.ball(kit.flat(colour), 9));
  const flash = kit.ball(kit.flat("#fff3a3", 0.55), 20);
  const energy = kit.label("", 24);
  const makes = kit.label("", 15);
  // The energy gauge, with the energy each kind of quark pair needs.
  kit.rod(kit.flat("#aebbe8"), 6).span({ x: DIAL.x, y: DIAL.top }, { x: DIAL.x, y: DIAL.bottom }, 0);
  for (const flavour of ["u", "s", "c", "b"] as const) {
    const y = dialY(PAIR_THRESHOLD_GEV[flavour]);
    kit.place(kit.box(kit.flat(FLAVOUR_COLOURS[flavour]), 26, 4, 8), DIAL.x, y, 4);
    kit.label(flavour === "u" ? "u,d" : flavour, 14).at(DIAL.x + 30, y, 20);
  }
  const marker = kit.ball(kit.flat("#ffd23f"), 11);
  for (let i = 0; i < 3; i += 1) kit.place(kit.box("#26305e", 62, 70, 4), bowlSpot(i).x, bowlSpot(i).y, -12);
  const bowl = [0, 1, 2].map((i) => STACKS.map((card) => {
    const made = makeCard(kit, card);
    kit.place(made, bowlSpot(i).x, bowlSpot(i).y, 0);
    return made;
  }));
  const charge = kit.label("", 17);
  const stacks = STACKS.map((card, index) => {
    const made = makeCard(kit, card);
    kit.place(made, stackSpot(index).x, stackSpot(index).y, 0);
    const count = kit.label("", 15);
    count.at(stackSpot(index).x, stackSpot(index).y - 44, 30);
    return { card, made, count };
  });
  const chosen = kit.rod(kit.flat("#ffd23f"), 6);
  kit.label("Order", 19).at(770, 112, 20);
  const orders = entry.orders.map(() => kit.label("", 16));
  const say = kit.caption(600, 298, 54, 15);
  const sparks = kit.bits();

  return ({ current: state, time, reducedMotion }: FrameView<ZooState>) => {
    const spin = reducedMotion ? 0 : time * 3;
    beams.forEach((ball, i) => kit.place(ball, RING.x + RING.r * Math.cos(i ? Math.PI - spin : spin), RING.y + RING.r * Math.sin(i ? Math.PI - spin : spin), 10));
    const since = state.flash ? state.time - state.flash.at : 9;
    flash.visible = since < 0.6;
    if (flash.visible) {
      kit.place(flash, RING.x, RING.y, -10);
      flash.scale.setScalar(1 + since * 4);
    }
    energy.set(`${state.energy.toFixed(2)} GeV`);
    energy.at(RING.x, RING.y - 12, 40);
    const chances = Object.entries(pairChances(state.energy)) as [Flavour, number][];
    makes.set(chances.length ? `makes ${chances.map(([flavour, p]) => `${flavour} ${Math.round(p * 100)}%`).join(" · ")}` : "makes nothing");
    makes.at(RING.x, RING.y + 26, 40);
    kit.place(marker, DIAL.x, dialY(state.energy), 10);
    bowl.forEach((cards, i) => cards.forEach((made, k) => (made.visible = state.bowl[i]?.flavour === STACKS[k]!.flavour && state.bowl[i]?.anti === STACKS[k]!.anti)));
    charge.set(`Bowl charge ${formatCharge(state.bowl.reduce((sum, card) => sum + chargeThirdsOf(card), 0))}`);
    charge.at(BOWL.x, BOWL.y - 60, 30);
    stacks.forEach(({ card, made, count }) => {
      const have = countOf(state.hand, card);
      made.scale.setScalar(have > 0 ? 1 : 0.62);
      count.set(have > 0 ? `×${have}` : "");
    });
    const spot = stackSpot(state.selected);
    chosen.span({ x: spot.x - 28, y: spot.y + 40 }, { x: spot.x + 28, y: spot.y + 40 }, 10);
    const left = remainingOrders(level, state.done);
    const waiting = [...left];
    entry.orders.forEach((name, index) => {
      const at = waiting.indexOf(name);
      if (at >= 0) waiting.splice(at, 1);
      const content = hadronContent(name);
      orders[index]!.set(`${at >= 0 ? "•" : "✓"} ${name}: charge ${formatCharge(content.reduce((sum, card) => sum + chargeThirdsOf(card), 0))}, ${content.length === 3 ? "3 quarks" : "quark + anti"}`);
      orders[index]!.at(790, 148 + index * 32, 20);
    });
    say(state.message);
    sparks(state.fx, 40);
  };
}

const CHAMBER = { x: 330, y: 232 };
const DRAWN = 105;

function buildChamber(kit: Kit, entry: DetectiveCase) {
  kit.place(kit.disc(kit.flat("#16204a"), 185), CHAMBER.x, CHAMBER.y, -30);
  const circle = (radius: number, from = 0) => Array.from({ length: 120 }, (_, i) => ({ x: CHAMBER.x + radius * Math.cos(((i + from) / 120) * 2 * Math.PI), y: CHAMBER.y + radius * Math.sin(((i + from) / 120) * 2 * Math.PI) }));
  const thick = entry.id === "heavy-nucleus" ? 6 : 3;
  kit.dots("#74c0fc", thick, 120).set(circle(DRAWN), undefined, 0);
  const trial = kit.dots("#ffa94d", 3, 120);
  const particle = kit.ball(kit.flat("#ffa94d"), 10);
  kit.label(`In the chamber (blue): radius ${entry.measured.toFixed(3)} m`, 17).at(720, 150, 30);
  const mine = kit.label("", 17);
  const guess = kit.label("", 22);
  const say = kit.caption(720, 270, 34, 16);
  const sparks = kit.bits();

  return ({ current: state, time, reducedMotion }: FrameView<ZooState>) => {
    const values = state.detective!.tune.values;
    const radius = trialRadius(entry, values);
    const drawn = Math.min(178, Math.max(8, (radius / entry.measured) * DRAWN));
    // Ionisation, and so the thickness of a track, grows as the charge squared.
    trial.set(circle(drawn, 0.5), () => (entry.id === "heavy-nucleus" ? values.charge / 2 + 0.25 : 1), 12);
    const angle = reducedMotion ? -0.8 : time * 2.5;
    kit.place(particle, CHAMBER.x + drawn * Math.cos(angle), CHAMBER.y + drawn * Math.sin(angle), 20);
    mine.set(`Yours (orange): radius ${radius.toFixed(3)} m`);
    mine.at(720, 184, 30);
    guess.set(describeTrial(entry, values));
    guess.at(720, 225, 30);
    say(state.message);
    sparks(state.fx, 40);
  };
}

export const createZooView = (options: ViewOptions) => createPlaneView<ZooState>(options, { plane: "wall", theme: "space", build: (kit, level) => { const found = caseOf(level); return found ? buildChamber(kit, found) : buildCollider(kit, level); }, events: (state) => state.events });
