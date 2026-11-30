import { ROUTES, magnetEnergy, nearestMagnet, type MaglevState } from "../../src/features/arcade-games/maglevDash";

/** A sensible driver: speed up with pull-then-push, slow down with push-then-pull, capture with pull. */
export function maglevDriver(level: number, cruise = 1.6) {
  return (_time: number, state: MaglevState): { held?: string[] } => {
    const target = ROUTES[level]!.stops[state.stop];
    if (target === undefined) return {};
    const direction = Math.sign(target - state.x) || 1;
    const distance = Math.abs(target - state.x);
    const speed = state.v * direction;
    // Slow enough to be caught by the station magnet: ½ m v² below the magnet's energy well.
    const mass = ROUTES[level]!.mass;
    const capture = Math.sqrt((2 * 0.6 * Math.abs(magnetEnergy(target, "attract"))) / mass);
    if (distance < 0.9 && Math.abs(state.v) < capture) return { held: ["pull"] };
    const wanted = Math.min(cruise, 0.75 * Math.sqrt(distance), distance < 2 ? capture : Number.POSITIVE_INFINITY);
    const passed = (state.x - nearestMagnet(state.x)) * direction > 0;
    if (speed < wanted - 0.05) return { held: [passed ? "push" : "pull"] };
    if (speed > wanted + 0.1) return { held: [passed ? "pull" : "push"] };
    return {};
  };
}
