import { AIR_DENSITY, STANDARD_GRAVITY, assertPositive } from "../core";
import { calculateDragCoefficient, calculateLiftCoefficient, calculateLiftSlope } from "./aerodynamics";

/**
 * A light aircraft flying in a vertical plane (side view), with the pilot holding the nose at a pitch angle θ and
 * setting the throttle. The angle of attack is α = θ − γ, where γ = atan2(v_y, v_x) is the direction of flight, so
 * a plane that starts to climb meets the air at a smaller angle: its motion settles by itself.
 *
 * Forces: thrust along the nose, lift ½ρv²S·C_L at right angles to the velocity, drag ½ρv²S·C_D against it, and
 * weight. On the ground the wheels hold the plane up and roll with resistance μN.
 *
 * Inputs SI (m, m/s, rad, kg). Assumptions: still air of constant density; C_L = a·α with Prandtl's finite-wing
 * slope up to C_L,max, then a stall that drops the lift to 60 % and adds drag; no pitching inertia, so the nose
 * goes where it is put; thrust does not change with speed. Limitations: no wind, flaps, ground effect or turns.
 */
export interface FlightSpec {
  readonly mass: number;
  readonly wingArea: number;
  readonly aspectRatio: number;
  readonly efficiency: number;
  readonly parasiticDrag: number;
  readonly maximumLift: number;
  /** Thrust at full throttle, N. */
  readonly maximumThrust: number;
  readonly rollingResistance: number;
}

export const LIGHT_PLANE: FlightSpec = Object.freeze({ mass: 1000, wingArea: 16, aspectRatio: 8, efficiency: 0.8, parasiticDrag: 0.03, maximumLift: 1.6, maximumThrust: 3200, rollingResistance: 0.04 });

/** Lift left after the stall, as a part of the maximum, and the extra drag coefficient of the broken-away flow. */
export const STALL_LIFT = 0.6;
export const STALL_DRAG = 0.15;

export interface FlightState {
  readonly x: number;
  /** Height of the wheels above the ground, m. */
  readonly height: number;
  readonly vx: number;
  readonly vy: number;
  readonly onGround: boolean;
}

export interface FlightControls {
  /** Nose above the horizontal, rad. */
  readonly pitch: number;
  /** 0 to 1. */
  readonly throttle: number;
}

export interface FlightForces {
  readonly angleOfAttack: number;
  readonly liftCoefficient: number;
  readonly stalled: boolean;
  readonly lift: number;
  readonly drag: number;
  readonly speed: number;
}

export function calculateFlightForces(spec: FlightSpec, state: FlightState, controls: FlightControls): FlightForces {
  const speed = Math.hypot(state.vx, state.vy);
  const path = speed > 0.5 ? Math.atan2(state.vy, state.vx) : 0;
  const angleOfAttack = controls.pitch - path;
  const stallAngle = spec.maximumLift / calculateLiftSlope(spec.aspectRatio);
  const stalled = Math.abs(angleOfAttack) > stallAngle;
  const attached = calculateLiftCoefficient(angleOfAttack, spec.aspectRatio, spec.maximumLift).value;
  const liftCoefficient = stalled ? Math.sign(angleOfAttack) * STALL_LIFT * spec.maximumLift : attached;
  const dynamic = 0.5 * AIR_DENSITY * speed ** 2 * spec.wingArea;
  const drag = dynamic * (calculateDragCoefficient(liftCoefficient, spec.parasiticDrag, spec.aspectRatio, spec.efficiency) + (stalled ? STALL_DRAG : 0));
  return { angleOfAttack, liftCoefficient, stalled, lift: dynamic * liftCoefficient, drag, speed };
}

/** One time step (semi-implicit Euler; use steps of 1/60 s or less). Touching down stops the vertical motion. */
export function stepFlight(spec: FlightSpec, state: FlightState, controls: FlightControls, dt: number): FlightState {
  assertPositive(dt, "dt");
  const forces = calculateFlightForces(spec, state, controls);
  const throttle = Math.min(1, Math.max(0, controls.throttle));
  const thrust = throttle * spec.maximumThrust;
  const path = forces.speed > 0.5 ? Math.atan2(state.vy, state.vx) : 0;
  let fx = thrust * Math.cos(controls.pitch) - forces.drag * Math.cos(path) - forces.lift * Math.sin(path);
  let fy = thrust * Math.sin(controls.pitch) - forces.drag * Math.sin(path) + forces.lift * Math.cos(path) - spec.mass * STANDARD_GRAVITY;
  if (state.onGround && fy <= 0) {
    fx -= spec.rollingResistance * -fy;
    fy = 0;
  }
  const vx = Math.max(0, state.vx + (fx / spec.mass) * dt);
  let vy = state.vy + (fy / spec.mass) * dt;
  let height = state.height + vy * dt;
  const onGround = height <= 0;
  if (onGround) {
    height = 0;
    vy = 0;
  }
  return { x: state.x + vx * dt, height, vx, vy, onGround };
}
