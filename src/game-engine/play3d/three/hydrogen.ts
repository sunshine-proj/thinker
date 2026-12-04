import { calculateBohrEnergy } from "../../../physics/quantum";
import { lightColour } from "../photonKnob";
import type { Kit, StagePoint } from "./plane";

/** Scene pieces shared by the games that shine light on hydrogen: its energy ladder and a wave of tunable light. */

/** Energy levels drawn to scale between `bottom` (−13.6 eV) and `top` (0, free). */
export function buildLadder(kit: Kit, x: number, top: number, bottom: number, width = 120) {
  const yOf = (energy: number) => top + (energy / calculateBohrEnergy(1, 1)) * (bottom - top);
  for (let n = 1; n <= 6; n += 1) kit.place(kit.box(kit.flat("#aebbe8"), width, 3, 4), x, yOf(calculateBohrEnergy(1, n)), 0);
  for (let n = 1; n <= 3; n += 1) kit.label(`n = ${n} · ${calculateBohrEnergy(1, n).toFixed(1)} eV`, 15).at(x + width / 2 + 62, yOf(calculateBohrEnergy(1, n)), 20);
  kit.label("n = 4, 5, 6", 15).at(x + width / 2 + 50, yOf(calculateBohrEnergy(1, 5)) + 2, 20);
  for (let i = 0; i < 7; i += 1) kit.place(kit.box(kit.flat("#ffd43b"), 10, 3, 4), x - width / 2 + 8 + i * ((width - 16) / 6), top - 8, 0);
  kit.label("free (0 eV)", 15).at(x, top - 28, 20);
  const electron = kit.ball(kit.flat("#74c0fc"), 10);
  /** Puts the electron on a level; 0 or "ionised" means it has left the atom. */
  return (level: number | "ionised") => kit.place(electron, x, level === "ionised" || level === 0 ? top - 52 : yOf(calculateBohrEnergy(1, level)) - 10, 14);
}

/** A wave between two stage points on the same height, its ripples spaced by the wavelength (not to scale). */
export function buildLightWave(kit: Kit, from: StagePoint, to: StagePoint) {
  const skins = new Map<string, ReturnType<Kit["dots"]>>();
  return (wavelengthNm: number, time: number) => {
    const colour = lightColour(wavelengthNm);
    let dots = skins.get(colour);
    if (!dots) skins.set(colour, (dots = kit.dots(colour, 3.4, 90)));
    for (const [key, other] of skins) if (key !== colour) other.mesh.count = 0;
    const period = Math.max(12, wavelengthNm / 6);
    dots.set(Array.from({ length: 90 }, (_, i) => {
      const x = from.x + ((to.x - from.x) * i) / 89;
      return { x, y: from.y + 14 * Math.sin(((x - from.x) / period - time * 2) * 2 * Math.PI) };
    }), undefined, 10);
  };
}
