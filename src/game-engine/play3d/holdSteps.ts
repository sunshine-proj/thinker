/**
 * Stepping a value with a held key or button (PRD §5.2: precise settings by keyboard alone). One step at once, then
 * repeats after a short wait, then bigger steps the longer it is held.
 */
const HOLD_DELAY = 0.35;
const REPEAT_SECONDS = 0.05;
/** After holding this long, each repeat is a bigger step. */
const FAST_AFTER = 1;

/** How many fine and coarse steps a held button makes this frame. */
export function holdSteps(holdFor: number, dt: number, coarse: number): number {
  if (holdFor === 0) return 1;
  const repeats = (held: number) => (held <= HOLD_DELAY ? 0 : Math.floor((held - HOLD_DELAY) / REPEAT_SECONDS));
  return (repeats(holdFor + dt) - repeats(holdFor)) * (holdFor > FAST_AFTER ? coarse : 1);
}
