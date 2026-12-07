import { FRESH_WATER_DENSITY, SEAWATER_DENSITY } from "../../../physics/core";
import { calculateDraft, calculateHeelAngle, calculateMetacentricHeight } from "../../../physics/fluids";

/**
 * Two box hulls in still water: the pirate ship at sea and, from Ship Designer (ROADMAP task 308), the river barge.
 * Draft from Archimedes, stability from the metacentric height, and the small-angle heel tanφ = m d / (Δ·GM)
 * (src/physics/fluids/hydrostatics.ts).
 */
export interface Hull {
  readonly length: number;
  readonly beam: number;
  readonly depth: number;
  readonly emptyKg: number;
  /** Height of the empty hull's centre of gravity, m. */
  readonly emptyCentre: number;
  readonly water: number;
}

export const SHIP: Hull = Object.freeze({ length: 24, beam: 5.5, depth: 3, emptyKg: 60_000, emptyCentre: 1.2, water: SEAWATER_DENSITY });
export const BARGE: Hull = Object.freeze({ length: 20, beam: 6, depth: 2.5, emptyKg: 40_000, emptyCentre: 1, water: FRESH_WATER_DENSITY });

export interface Load {
  readonly name: string;
  readonly tonnes: number;
  readonly colour: string;
  /** Position across the deck from the middle, m (right positive). */
  readonly offset: number;
}

export function hullCondition(hull: Hull, loads: readonly Load[]) {
  const cargo = loads.reduce((sum, load) => sum + load.tonnes * 1000, 0);
  const mass = hull.emptyKg + cargo;
  const draft = calculateDraft(mass, hull.length, hull.beam, hull.water);
  // Cargo sits with its centre 0.5 m above the deck.
  const centre = (hull.emptyKg * hull.emptyCentre + cargo * (hull.depth + 0.5)) / mass;
  const gm = calculateMetacentricHeight(draft, hull.beam, centre);
  const moment = loads.reduce((sum, load) => sum + load.tonnes * 1000 * load.offset, 0);
  const heel = moment === 0 ? 0 : gm <= 0 ? 90 * Math.sign(moment) : Math.sign(moment) * calculateHeelAngle(Math.abs(moment), 1, mass, gm);
  return { cargoTonnes: cargo / 1000, draft, freeboard: hull.depth - draft, gm, heel };
}
