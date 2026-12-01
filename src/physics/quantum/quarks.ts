import { assertFiniteNumber } from "../core";

/**
 * Quarks and the particles made of them (Particle Zoo, ROADMAP task 201).
 *
 * Quarks carry a third of the electron's charge: u, c (and t) have +⅔ e, d, s and b have −⅓ e, and each antiquark
 * has the opposite charge. Quarks also carry a "colour" charge, and only colour-neutral groups can exist on their
 * own (confinement): three quarks (a baryon, like the proton uud), three antiquarks (an antibaryon), or a quark
 * and an antiquark (a meson, like the pion u d̄). Every allowed group has a whole-number charge, which is why no one
 * has ever seen a free particle with a charge of ⅔ e. Charges are kept here in thirds of e, as whole numbers.
 *
 * A collider makes new quarks only in quark–antiquark pairs (charge and "quark number" are conserved), and only if
 * the collision energy is enough to make the lightest particle, or pair of particles, that carries them: about
 * 0.135 GeV for u ū and d d̄ (a π⁰), 0.987 GeV for s s̄ (K⁺ K⁻), 2.98 GeV for c c̄ (the η_c) and 9.40 GeV for b b̄
 * (the η_b). In electron–positron collisions above those thresholds, each kind of pair is made in proportion to
 * its charge squared (u and c pairs four times as often as d, s and b pairs), as measured.
 *
 * Limitations: names are given for the lightest well-known particle with each quark content (u u d is also the
 * Δ⁺, u d s is the Λ or Σ⁰); spin, the top quark and the mixing of u ū, d d̄ and s s̄ are left out.
 */

export type Flavour = "u" | "d" | "s" | "c" | "b";
export const FLAVOURS: readonly Flavour[] = Object.freeze(["u", "d", "s", "c", "b"]);

/** Charge of each quark in thirds of e. */
export const QUARK_CHARGE_THIRDS: Readonly<Record<Flavour, number>> = Object.freeze({ u: 2, d: -1, s: -1, c: 2, b: -1 });

export interface QuarkCard {
  readonly flavour: Flavour;
  readonly anti: boolean;
}

export const chargeThirdsOf = (card: QuarkCard): number => (card.anti ? -1 : 1) * QUARK_CHARGE_THIRDS[card.flavour];

/** "+⅔", "−⅓", "+1", "0", "−2"... */
export function formatCharge(thirds: number): string {
  assertFiniteNumber(thirds, "thirds");
  if (thirds === 0) return "0";
  const sign = thirds > 0 ? "+" : "−";
  const size = Math.abs(thirds);
  if (size % 3 === 0) return `${sign}${size / 3}`;
  const whole = Math.floor(size / 3);
  return `${sign}${whole > 0 ? whole : ""}${size % 3 === 1 ? "⅓" : "⅔"}`;
}

export const cardName = (card: QuarkCard): string => (card.anti ? `anti-${card.flavour}` : card.flavour);

export type HadronKind = "baryon" | "antibaryon" | "meson";

/** Lightest well-known particle for each quark content (sorted; "~" marks an antiquark). */
const HADRONS: Readonly<Record<string, string>> = Object.freeze({
  "u,u,d": "proton",
  "u,d,d": "neutron",
  "u,u,u": "Δ++",
  "d,d,d": "Δ−",
  "u,d,s": "Λ",
  "u,u,s": "Σ+",
  "d,d,s": "Σ−",
  "u,s,s": "Ξ0",
  "d,s,s": "Ξ−",
  "s,s,s": "Ω−",
  "u,d,c": "Λc+",
  "u,~d": "π+",
  "d,~u": "π−",
  "u,~u": "π0",
  "d,~d": "π0",
  "s,~s": "φ",
  "u,~s": "K+",
  "s,~u": "K−",
  "d,~s": "K0",
  "s,~d": "anti-K0",
  "c,~c": "J/ψ",
  "c,~d": "D+",
  "d,~c": "D−",
  "c,~u": "D0",
  "u,~c": "anti-D0",
  "b,~b": "Υ",
  "u,~b": "B+",
  "b,~u": "B−",
});

const ORDER: Readonly<Record<Flavour, number>> = Object.freeze({ u: 0, d: 1, s: 2, c: 3, b: 4 });
const sortCards = (cards: readonly QuarkCard[]) => [...cards].sort((x, y) => Number(x.anti) - Number(y.anti) || ORDER[x.flavour] - ORDER[y.flavour]);

/** Canonical content key, e.g. "u,u,d" or "u,~d". */
export const contentKey = (cards: readonly QuarkCard[]): string => sortCards(cards).map((card) => `${card.anti ? "~" : ""}${card.flavour}`).join(",");

export type Combination =
  | { readonly allowed: true; readonly kind: HadronKind; readonly chargeThirds: number; readonly name: string }
  | { readonly allowed: false; readonly chargeThirds: number; readonly reason: string };

/** What a group of quark cards makes, if it can exist on its own. */
export function combineQuarks(cards: readonly QuarkCard[]): Combination {
  const chargeThirds = cards.reduce((sum, card) => sum + chargeThirdsOf(card), 0);
  const quarks = cards.filter((card) => !card.anti).length;
  const antis = cards.length - quarks;
  let kind: HadronKind | null = null;
  if (quarks === 3 && antis === 0) kind = "baryon";
  else if (antis === 3 && quarks === 0) kind = "antibaryon";
  else if (quarks === 1 && antis === 1) kind = "meson";
  if (kind === null) {
    const reason =
      cards.length === 0
        ? "There are no quarks yet."
        : cards.length === 1
          ? "A quark is never found alone: it is always stuck to others."
          : quarks === 2 && antis === 0
            ? "Two quarks can't be colour-neutral: add a third quark."
            : antis === 2 && quarks === 0
              ? "Two antiquarks can't be colour-neutral: add a third antiquark."
              : "Only three quarks, three antiquarks, or one quark with one antiquark stick together.";
    return { allowed: false, chargeThirds, reason };
  }
  const key = contentKey(kind === "antibaryon" ? cards.map((card) => ({ ...card, anti: false })) : cards);
  const base = HADRONS[key];
  const name = kind === "antibaryon" ? (base ? `anti-${base}` : "an antibaryon") : (base ?? (kind === "baryon" ? "a baryon" : "a meson"));
  return { allowed: true, kind, chargeThirds, name };
}

/** Quark content of a named particle in the table (the first match), for orders. */
export function hadronContent(name: string): readonly QuarkCard[] {
  const entry = Object.entries(HADRONS).find(([, value]) => value === name);
  if (!entry) throw new RangeError(`Unknown particle: ${name}`);
  return entry[0].split(",").map((part) => ({ flavour: part.replace("~", "") as Flavour, anti: part.startsWith("~") }));
}

/** Collision energy (GeV) needed to make each kind of quark–antiquark pair. */
export const PAIR_THRESHOLD_GEV: Readonly<Record<Flavour, number>> = Object.freeze({ u: 0.135, d: 0.135, s: 0.987, c: 2.984, b: 9.399 });

/** Chances of each kind of pair at collision energy E (GeV): ∝ charge² among those above threshold. */
export function pairChances(energyGeV: number): Readonly<Partial<Record<Flavour, number>>> {
  assertFiniteNumber(energyGeV, "energyGeV");
  const open = FLAVOURS.filter((flavour) => energyGeV >= PAIR_THRESHOLD_GEV[flavour]);
  const total = open.reduce((sum, flavour) => sum + QUARK_CHARGE_THIRDS[flavour] ** 2, 0);
  return Object.fromEntries(open.map((flavour) => [flavour, QUARK_CHARGE_THIRDS[flavour] ** 2 / total]));
}

/** The pair made for a uniform random number u in [0, 1), or null below every threshold. */
export function drawPair(energyGeV: number, u: number): Flavour | null {
  let sum = 0;
  const chances = Object.entries(pairChances(energyGeV)) as [Flavour, number][];
  for (const [flavour, chance] of chances) {
    sum += chance;
    if (u < sum) return flavour;
  }
  return chances.length ? (chances[chances.length - 1] as [Flavour, number])[0] : null;
}
