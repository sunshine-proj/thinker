import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import { FIELDS, PIN_MAX, TREBUCHET_BASE, pumpkinLauncher, toStage, type PumpkinState } from "./rules";

const degreesUp = (pin: number) => Math.round((pin * 180) / Math.PI - 90);

/** Where the release pin sits on the stage. */
export const pinAt = (pin: number) => toStage(TREBUCHET_BASE.longArm * Math.cos(pin), TREBUCHET_BASE.pivotHeight + TREBUCHET_BASE.longArm * Math.sin(pin));

export const pumpkinLauncher3D = fromStageRules(pumpkinLauncher, {
  plane: "wall",
  hint: (state: PumpkinState) => (state.thrown > 0 || state.phase !== "ready" ? null : { text: "Drag the red pin round the arc", from: pinAt(state.pin), to: pinAt(PIN_MAX) }),
  pills: (state, level) => [`Counterweight ${FIELDS[level]!.weights[state.weightIndex]} kg`, `Lets go ${degreesUp(state.pin)}° up`],
});
