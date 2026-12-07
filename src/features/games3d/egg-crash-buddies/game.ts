import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import { CRUMPLE, CRASH_TESTS, SLOTS, caseOf, crashTestOf, eggCrashBuddies, type EggState } from "./rules";

export const eggCrash3D = fromStageRules(eggCrashBuddies, {
  plane: "wall",
  hint: (state: EggState) => (state.lab || state.tries > 0 || state.setup.seatbelt ? null : { text: "Tap to buckle the egg up", from: SLOTS.seatbelt, to: SLOTS.seatbelt }),
  pills: (state, level) => {
    const found = caseOf(level);
    if (found) return [found.text(state.lab!.tune.values.value)];
    const test = crashTestOf(level);
    return [`${test.speedKmh} km/h`, level < CRASH_TESTS.length ? CRUMPLE[state.setup.crumple].label : ""];
  },
});
