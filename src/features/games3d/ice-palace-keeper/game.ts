import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import type { GameDefinition3D } from "../../../game-engine/play3d/types";
import { DIAL, START } from "./nights";
import { DAYS, SLOT_SPOTS, costOf, icePalaceKeeper, isNight, windSide, type PalaceState } from "./rules";

const stage = fromStageRules(icePalaceKeeper, {
  plane: "wall",
  hint: (state: PalaceState) => (costOf(state.placed) > 0 || state.phase === "day" ? null : { text: "Tap a snowflake spot to place a defence", from: SLOT_SPOTS.roof, to: SLOT_SPOTS.roof }),
  pills: (state, level) => {
    if (state.cabin) return [`Heater ${Math.round(state.cabin.heaterWatts)} W`, `${Math.round(state.cabin.outsideSeconds / 60)} min out of comfort`];
    const day = DAYS[level]!;
    return [`Coins ${costOf(state.placed)} / ${day.budget}`, `Wind from the ${windSide(day, state.day)}, ${day.airCelsius} °C`];
  },
});

export const icePalaceKeeper3D: GameDefinition3D<PalaceState> = {
  ...stage,
  // The days use the snowflake spots; the nights use the heater dial.
  available: (state, action) => action === "start" || (action === "warmer" || action === "colder") === (state.cabin !== null),
  controlHint: (state, level) => (isNight(level) ? (level === DAYS.length && !state.cabin?.running ? { text: "Drag the heater dial, then Start", from: { x: DIAL.x, y: DIAL.bottom - 100 }, to: START } : null) : stage.controlHint!(state, level)),
};
