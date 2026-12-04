import { POINTER_DOWN, type ArcadeInput, type ArcadeScienceItem } from "../../../game-engine/arcade/arcadeTypes";
import { classifyLightNucleus, elementSymbol } from "../../../physics/nuclear";
import { electronShells } from "../../../physics/quantum";

/**
 * The building levels of Atom Builder (ROADMAP task 304): put protons, neutrons and electrons together. The protons
 * name the element, the neutrons decide whether the nucleus holds (src/physics/nuclear/stability.ts), and the electrons
 * decide the charge. Tap + and − under each pile, or choose a pile with ← → and press ↑ ↓.
 */
export const BUILD_TRIES = 4;

export type Part = "protons" | "neutrons" | "electrons";
export const PARTS: readonly Part[] = Object.freeze(["protons", "neutrons", "electrons"]);
export const MOST: Readonly<Record<Part, number>> = Object.freeze({ protons: 12, neutrons: 14, electrons: 18 });
export type Atom = Readonly<Record<Part, number>>;

export interface BuildCase {
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  readonly element: number;
  readonly charge: number;
  /** The mass number asked for; any stable nucleus when absent. */
  readonly mass?: number;
  readonly mustBeStable: boolean;
}

export const BUILDS: readonly BuildCase[] = Object.freeze<BuildCase[]>([
  { id: "build-helium", title: "Party balloon atom", goal: "Build a neutral helium atom with mass number 4 (protons and neutrons together).", element: 2, charge: 0, mass: 4, mustBeStable: true },
  { id: "build-carbon", title: "Heavy carbon", goal: "Build a neutral carbon atom (element 6) with mass number 13.", element: 6, charge: 0, mass: 13, mustBeStable: true },
  { id: "build-lithium-ion", title: "Battery ion", goal: "Build a lithium ion (element 3) with charge +1 and a nucleus that stays together.", element: 3, charge: 1, mustBeStable: true },
  { id: "build-magnesium-ion", title: "Full shells", goal: "Build a stable magnesium ion (element 12) with charge +2: its electrons fill two shells exactly.", element: 12, charge: 2, mustBeStable: true },
]);

export const chargeText = (charge: number) => (charge === 0 ? "neutral" : `charge ${charge > 0 ? "+" : "−"}${Math.abs(charge)}`);

export function verdictOnNucleus(atom: Atom): string {
  if (atom.protons === 0) return "no element yet";
  const verdict = classifyLightNucleus(atom.protons, atom.neutrons);
  if (verdict === "stable") return "stays together";
  if (verdict === "falls-apart") return "falls apart at once";
  return verdict === "beta-minus" ? "decays: too many neutrons" : "decays: too many protons";
}

export const atomName = (atom: Atom) => (atom.protons === 0 ? "no atom" : `${elementSymbol(atom.protons)}-${atom.protons + atom.neutrons}, ${chargeText(atom.protons - atom.electrons)}`);

export function judgeAtom(entry: BuildCase, atom: Atom): { readonly ok: boolean; readonly message: string } {
  const problems: string[] = [];
  if (atom.protons !== entry.element) problems.push(`the element is set by the protons: ${elementSymbol(entry.element)} has ${entry.element}`);
  if (entry.mass !== undefined && atom.protons + atom.neutrons !== entry.mass) problems.push(`the mass number is ${atom.protons + atom.neutrons}, not ${entry.mass}`);
  if (atom.protons > 0 && entry.mustBeStable && classifyLightNucleus(atom.protons, atom.neutrons) !== "stable") problems.push(`the nucleus ${verdictOnNucleus(atom)}`);
  if (atom.protons - atom.electrons !== entry.charge) problems.push(`the atom is ${chargeText(atom.protons - atom.electrons)}, not ${chargeText(entry.charge)}`);
  const ok = problems.length === 0;
  return { ok, message: ok ? `${atomName(atom)}: electron shells ${electronShells(atom.electrons).join(", ")}. Perfect!` : `Not yet: ${problems.join("; ")}.` };
}

export interface BuildState {
  readonly atom: Atom;
  readonly chosen: number;
  readonly tries: number;
  readonly judged: { readonly ok: boolean; readonly message: string } | null;
  /** Actions held last frame, so a held button counts once. */
  readonly was: readonly string[];
}

export const createBuild = (): BuildState => ({ atom: { protons: 0, neutrons: 0, electrons: 0 }, chosen: 0, tries: 0, judged: null, was: [] });

/** Where each pile and its two buttons are on the stage. */
export const pileSpot = (index: number) => ({ x: 640 + index * 110, y: 300 });
export const plusSpot = (index: number) => ({ x: pileSpot(index).x, y: 370 });
export const minusSpot = (index: number) => ({ x: pileSpot(index).x, y: 430 });
const BUTTON = 34;

const KEYS = ["shorter", "longer", "much-longer", "much-shorter"] as const;

/** One frame of building. `checked` is set on the frame the atom is checked. */
export function stepBuild(entry: BuildCase, state: BuildState, input: ArcadeInput): { readonly build: BuildState; readonly checked: boolean; readonly changed: boolean } {
  if (state.judged?.ok || state.tries >= BUILD_TRIES) return { build: state, checked: false, changed: false };
  const was = KEYS.filter((id) => input.held.has(id));
  const fresh = (id: (typeof KEYS)[number]) => input.held.has(id) && !state.was.includes(id);
  let { atom, chosen, tries, judged } = state;
  let changed = false;
  const add = (part: Part, by: number) => {
    const next = Math.min(MOST[part], Math.max(0, atom[part] + by));
    if (next === atom[part]) return;
    atom = { ...atom, [part]: next };
    changed = true;
  };
  if (fresh("longer")) chosen = (chosen + 1) % PARTS.length;
  if (fresh("shorter")) chosen = (chosen + PARTS.length - 1) % PARTS.length;
  if (fresh("much-longer")) add(PARTS[chosen]!, 1);
  if (fresh("much-shorter")) add(PARTS[chosen]!, -1);
  const pointer = input.pointer;
  if (input.pressed.has(POINTER_DOWN) && pointer) {
    PARTS.forEach((part, index) => {
      const near = (spot: { x: number; y: number }) => Math.abs(pointer.x - spot.x) <= BUTTON && Math.abs(pointer.y - spot.y) <= 28;
      if (near(plusSpot(index)) || near(pileSpot(index))) {
        chosen = index;
        add(part, 1);
      } else if (near(minusSpot(index))) {
        chosen = index;
        add(part, -1);
      }
    });
  }
  const checked = input.pressed.has("fire");
  if (checked) {
    tries += 1;
    judged = judgeAtom(entry, atom);
  }
  return { build: { atom, chosen, tries, judged, was }, checked, changed };
}

export function explainBuild(entry: BuildCase, state: BuildState): ArcadeScienceItem[] {
  const atom = state.atom;
  return [
    { label: "Your atom", value: atomName(atom) },
    { label: "Particles", value: `${atom.protons} protons, ${atom.neutrons} neutrons, ${atom.electrons} electrons` },
    { label: "Nucleus", value: verdictOnNucleus(atom) },
    { label: "Electron shells", value: electronShells(atom.electrons).join(", ") || "empty" },
    { label: "Wanted", value: `${elementSymbol(entry.element)}${entry.mass ? `-${entry.mass}` : ""}, ${chargeText(entry.charge)}` },
  ];
}
