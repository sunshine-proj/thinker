import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import { colourName } from "../../../game-engine/play3d/photonKnob";
import { atomBuilder, buildOf, type AtomState } from "./rules";

const base = fromStageRules(atomBuilder, {
  plane: "wall",
  hint: (state: AtomState) => (state.time > 12 || state.laser.tune.grip || state.laser.photons > 0 || state.laser.tune.values.wavelength !== 400 ? null : { text: "Drag across to change the colour", from: { x: 600, y: 150 }, to: { x: 430, y: 150 } }),
  pills: (state: AtomState, level) => (buildOf(level) ? ["Tap + and −"] : [`${state.laser.tune.values.wavelength.toFixed(1)} nm · ${colourName(state.laser.tune.values.wavelength)}`, "Fine: drag up or down"]),
});

export const atomBuilder3D: typeof base = {
  ...base,
  actionLabel: (state, actionId) => (state.build && actionId === "fire" ? "Check atom" : null),
};
