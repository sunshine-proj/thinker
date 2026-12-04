import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import { eclipseChaser, eclipseLevelOf, moonSpot, nodeAfter, shadowCentre, targetElongation, targetWords, type EclipseState, type SkyTarget } from "./rules";

const base = fromStageRules(eclipseChaser, {
  plane: "wall",
  hint: (state: EclipseState) => {
    const entry = eclipseLevelOf(state.level);
    if (entry.mode !== "sky") return state.time > 6 ? null : { text: "Hold where you want to fly", from: state.plane, to: shadowCentre(entry, state.time + 4) };
    if (state.looks > 0 || state.dragging || state.time > 12) return null;
    return { text: "Drag the Moon round the Earth", from: moonSpot(state.elongation), to: moonSpot(targetElongation(entry.targets[0] as SkyTarget)) };
  },
  pills: (state: EclipseState, level) => {
    const entry = eclipseLevelOf(level);
    if (entry.mode === "chase") return [`Watch ${entry.minutes} minutes`, "Time ×180"];
    const next = entry.targets[Math.min(state.done, entry.targets.length - 1)] as SkyTarget;
    const season = entry.node === undefined ? [] : [`Month ${state.months + 1}`, `◆ ${Math.round(((nodeAfter(entry.node, state.months) * 180) / Math.PI) % 180)}° from the Sun line`];
    return [`Show: ${targetWords(next)}`, ...season];
  },
});

export const eclipseChaser3D: typeof base = {
  ...base,
  // Look! and Next month belong to the sky levels; the plane is steered with a finger or the arrows.
  available: (state, actionId) => {
    const entry = eclipseLevelOf(state.level);
    if (actionId === "look") return entry.mode === "sky";
    if (actionId === "month") return entry.mode === "sky" && entry.node !== undefined;
    return true;
  },
};
