import { advanceDampedPendulum, calculatePendulumFrequency, calculateSwingAmplitude, pushPendulum, type PendulumState } from "../../../physics/waves";

/**
 * The playground swing levels of Opera Glass Smash, taken over from Resonance Swing Live (ROADMAP task 296): short
 * pushes timed with the swing's own rhythm build it up, and pushes against the motion bring it to rest. A damped
 * pendulum, integrated with RK4 (src/physics/waves/pendulumDynamics.ts).
 */
export const ROPE_METRES = 2.5;
export const DAMPING = 0.01;
/** Change of angular speed from one push, rad/s. */
export const KICK = 0.06;
export const MAX_PUSHES = 40;
const SUBSTEPS = 4;

export interface SwingLevel { readonly id: string; readonly title: string; readonly goal: string; readonly start: number; readonly target: number; readonly brake: boolean }
const degreesToRadians = (degrees: number) => (degrees * Math.PI) / 180;
export const radiansToDegrees = (radians: number) => (radians * 180) / Math.PI;

export const SWING_LEVELS: readonly SwingLevel[] = Object.freeze([
  { id: "swing-1", title: "Get swinging", goal: "Push the swing up to a 20° swing.", start: 0.02, target: 20, brake: false },
  { id: "swing-2", title: "Higher", goal: "Reach a 35° swing using as few pushes as you can.", start: 0.02, target: 35, brake: false },
  { id: "swing-3", title: "Bring it to rest", goal: "The swing is going at 30°. Brake against the motion to bring it below 3°.", start: degreesToRadians(30), target: 3, brake: true },
  { id: "swing-4", title: "Little swing", goal: "Just a little: push the swing up to 10°.", start: 0.02, target: 10, brake: false },
  { id: "swing-5", title: "Gentle stop", goal: "The swing is going at 15°. Brake it below 2°.", start: degreesToRadians(15), target: 2, brake: true },
  { id: "swing-6", title: "Big swing", goal: "Push all the way up to a 30° swing.", start: 0.02, target: 30, brake: false },
  { id: "swing-7", title: "Emergency stop", goal: "The swing is flying at 40°! Brake it below 5°.", start: degreesToRadians(40), target: 5, brake: true },
  { id: "swing-8", title: "Head start", goal: "The swing already moves at 10°. Take it up to 25°.", start: degreesToRadians(10), target: 25, brake: false },
  { id: "swing-9", title: "Highest swing", goal: "Reach a 40° swing. Every push must come at the right moment.", start: 0.02, target: 40, brake: false },
  { id: "swing-10", title: "Dead stop", goal: "From 35°, brake the swing below 1.5°.", start: degreesToRadians(35), target: 1.5, brake: true },
]);

export interface SwingState extends PendulumState {
  /** True on the levels that ask for the swing to be stopped. */
  readonly braking: boolean;
  readonly pushes: number;
  readonly done: boolean;
  /** Whether the push button was down at the last step: one press is one push. */
  readonly pushDown: boolean;
}

export const createSwing = (spec: SwingLevel): SwingState => ({ angle: spec.start, angularVelocity: 0, braking: spec.brake, pushes: 0, done: false, pushDown: false });
export const swingDegrees = (state: PendulumState) => radiansToDegrees(calculateSwingAmplitude(state, ROPE_METRES));
export const naturalHz = () => calculatePendulumFrequency(ROPE_METRES);

const brakePendulum = (state: PendulumState): PendulumState => ({ ...state, angularVelocity: state.angularVelocity - Math.sign(state.angularVelocity) * Math.min(KICK, Math.abs(state.angularVelocity)) });
const reached = (spec: SwingLevel, state: PendulumState) => (spec.brake ? swingDegrees(state) <= spec.target : swingDegrees(state) >= spec.target);

export function stepSwing(spec: SwingLevel, state: SwingState, pushDown: boolean, brake: boolean, dt: number): SwingState {
  if (state.done || state.pushes >= MAX_PUSHES) return { ...state, pushDown };
  let moving: PendulumState = state;
  let pushes = state.pushes;
  if (pushDown && !state.pushDown) {
    moving = pushPendulum(moving, KICK);
    pushes += 1;
  }
  if (brake && pushes < MAX_PUSHES && moving.angularVelocity !== 0) {
    moving = brakePendulum(moving);
    pushes += 1;
  }
  for (let i = 0; i < SUBSTEPS; i += 1) moving = advanceDampedPendulum(moving, ROPE_METRES, DAMPING, dt / SUBSTEPS);
  return { angle: moving.angle, angularVelocity: moving.angularVelocity, braking: spec.brake, pushes, done: reached(spec, moving), pushDown };
}

const fewest = new Map<string, number>();

/**
 * Pushes needed by the best strategy, a push (or brake) each time the swing passes the bottom, where it moves fastest
 * and each push changes its energy most. Found by running that strategy, so air damping is included.
 */
export function fewestPushes(spec: SwingLevel): number {
  const cached = fewest.get(spec.id);
  if (cached !== undefined) return cached;
  let state: PendulumState = { angle: spec.start, angularVelocity: 0 };
  let pushes = 0;
  const dt = 1 / 240;
  for (let t = 0; t < 600 && pushes < MAX_PUSHES && !reached(spec, state); t += dt) {
    const before = state.angle;
    state = advanceDampedPendulum(state, ROPE_METRES, DAMPING, dt);
    if (Math.sign(state.angle) !== Math.sign(before)) {
      pushes += 1;
      state = spec.brake ? brakePendulum(state) : pushPendulum(state, KICK);
    }
  }
  fewest.set(spec.id, pushes);
  return pushes;
}
