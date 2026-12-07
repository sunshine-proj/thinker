import { POINTER_DOWN, POINTER_UP, type ArcadeInput } from "../../../game-engine/play3d/arcadeTypes";
import { calculateMirrorFocalLength, calculateMirrorImage, calculatePlaneMirrorCoverage } from "../../../physics/optics";

/**
 * The mirror room: the three illusions of the Mirror Illusions game that Kaleidoscope Studio took in (ROADMAP tasks
 * 292 and 294). The mirrors are set by dragging them and the thing in front of them.
 */
export const EYE_HEIGHT = 1.7;
export const BODY_HEIGHT = 1.8;
/** The largest "smallest mirror" that passes, m (the least possible is half the person's height, 0.9 m). */
export const MOST_MIRROR = 1.0;
const EPS = 1e-9;

export type RoomKind = "plane" | "concave" | "convex";
export interface Room {
  readonly kind: RoomKind;
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  readonly start: MirrorSetting;
}

export interface MirrorSetting {
  /** The wall mirror's lower edge and height, m. */
  readonly bottom: number;
  readonly height: number;
  /** A curved mirror's radius of curvature and the distance of the thing in front of it, m. */
  readonly radius: number;
  readonly distance: number;
}

export const ROOMS: readonly Room[] = Object.freeze([
  { kind: "plane", id: "full-length", title: "Head to toe", goal: "See yourself from head to toe in a mirror no taller than 1.0 m: hang it at the right height.", start: { bottom: 0.5, height: 1, radius: 0, distance: 0 } },
  { kind: "concave", id: "shaving-mirror", title: "The shaving mirror", goal: "Make an upright face twice as big (± 0.1) in a hollow mirror: set its curve and move the face.", start: { bottom: 0, height: 0, radius: 0.8, distance: 0.3 } },
  { kind: "convex", id: "car-mirror", title: "The car mirror", goal: "Show the car at one tenth of its size (0.09 to 0.11), no more than 1.0 m behind the bulging glass.", start: { bottom: 0, height: 0, radius: 1, distance: 10 } },
]);

export const LIMITS = Object.freeze({
  bottom: { minimum: 0, maximum: 1.5, step: 0.01 },
  height: { minimum: 0.3, maximum: 2, step: 0.01 },
  concave: { radius: { minimum: 0.2, maximum: 2, step: 0.05 }, distance: { minimum: 0.05, maximum: 0.6, step: 0.01 } },
  convex: { radius: { minimum: 0.5, maximum: 6, step: 0.05 }, distance: { minimum: 2, maximum: 30, step: 0.5 } },
});

/** The curved mirror's picture: focal length, image distance (negative behind the glass) and magnification. */
export function curvedImage(kind: "concave" | "convex", setting: MirrorSetting) {
  const focalLength = calculateMirrorFocalLength(setting.radius, kind === "convex");
  return { focalLength, ...calculateMirrorImage(focalLength, setting.distance) };
}

/** What is wrong with the illusion, or null when it works. */
export function roomProblem(room: Room, setting: MirrorSetting): string | null {
  if (room.kind === "plane") {
    const need = calculatePlaneMirrorCoverage(EYE_HEIGHT, BODY_HEIGHT);
    const top = setting.bottom + setting.height;
    if (setting.bottom > need.lowest + EPS) return `You can't see your feet: the mirror's lower edge at ${setting.bottom.toFixed(2)} m is too high.`;
    if (top < need.highest - EPS) return `The top of your head is missing: the upper edge at ${top.toFixed(2)} m is too low.`;
    return setting.height <= MOST_MIRROR + EPS ? null : `Head to toe! But a ${setting.height.toFixed(2)} m mirror is more than you need. Use at most ${MOST_MIRROR.toFixed(1)} m.`;
  }
  const image = curvedImage(room.kind, setting);
  if (image.imageDistance === null || image.magnification === null) return "The face is at the focal point: the reflected rays are parallel and no picture forms.";
  const m = image.magnification;
  if (room.kind === "concave") {
    if (image.imageDistance > 0) return `The face is beyond the focal length (${image.focalLength.toFixed(2)} m), so the picture is upside down. Move closer, or flatten the mirror.`;
    return Math.abs(m - 2) <= 0.1 + EPS ? null : `Upright, but ${m.toFixed(2)}× as big, not 2×.`;
  }
  if (Math.abs(m - 0.1) > 0.01 + EPS) return `The car looks ${m.toFixed(3)}× its size, not 0.10×.`;
  return Math.abs(image.imageDistance) <= 1 + EPS ? null : `The picture is ${Math.abs(image.imageDistance).toFixed(2)} m behind the glass, more than 1.0 m.`;
}

// ---------- the stage ----------
export const WALL = Object.freeze({ floorY: 470, perM: 180, personX: 300, mirrorX: 700 });
export const AXIS_Y = 290;
export const BENCH = Object.freeze({ concave: { mirrorX: 640, perM: 500 }, convex: { mirrorX: 780, perM: 20 } });
export const DIAL = Object.freeze({ x: 900, top: 150, bottom: 430 });
export const wallY = (meters: number) => WALL.floorY - meters * WALL.perM;
export const objectX = (kind: "concave" | "convex", distance: number) => BENCH[kind].mirrorX - distance * BENCH[kind].perM;
export const dialY = (kind: "concave" | "convex", radius: number) => {
  const { minimum, maximum } = LIMITS[kind].radius;
  return DIAL.bottom - ((radius - minimum) / (maximum - minimum)) * (DIAL.bottom - DIAL.top);
};

const snap = (value: number, limit: { minimum: number; maximum: number; step: number }) => +Math.min(limit.maximum, Math.max(limit.minimum, Math.round(value / limit.step) * limit.step)).toFixed(3);

export interface RoomState extends MirrorSetting {
  readonly drag: "lower" | "upper" | "object" | "dial" | null;
  readonly holdFor: number;
}

export const createRoom = (room: Room): RoomState => ({ ...room.start, drag: null, holdFor: 0 });

const HOLD_DELAY = 0.35;
const REPEAT_SECONDS = 0.06;

/** Moves the mirrors by dragging, or one step per key press, repeating while the key is held. */
export function adjustRoom(room: Room, state: RoomState, input: ArcadeInput, dt: number): RoomState {
  let { bottom, height, radius, distance, drag, holdFor } = state;
  const down = (id: string) => input.held.has(id) || input.pressed.has(id);
  const sideways = (down("wider") ? 1 : 0) - (down("narrower") ? 1 : 0);
  const upwards = (down("more") ? 1 : 0) - (down("less") ? 1 : 0);
  let x = 0;
  let y = 0;
  if (sideways === 0 && upwards === 0) holdFor = 0;
  else {
    const repeats = (held: number) => (held <= HOLD_DELAY ? 0 : Math.floor((held - HOLD_DELAY) / REPEAT_SECONDS));
    const steps = holdFor === 0 ? 1 : repeats(holdFor + dt) - repeats(holdFor);
    x = sideways * steps;
    y = upwards * steps;
    holdFor += dt;
  }
  const pointer = input.pointer;
  if (room.kind === "plane") {
    bottom = snap(bottom + y * LIMITS.bottom.step, LIMITS.bottom);
    height = snap(height + x * LIMITS.height.step, LIMITS.height);
    if (input.pressed.has(POINTER_DOWN) && pointer && Math.abs(pointer.x - WALL.mirrorX) < 110) {
      const lower = Math.abs(pointer.y - wallY(bottom));
      const upper = Math.abs(pointer.y - wallY(bottom + height));
      if (Math.min(lower, upper) < 45) drag = lower <= upper ? "lower" : "upper";
    }
    if (pointer?.down && (drag === "lower" || drag === "upper")) {
      const at = (WALL.floorY - pointer.y) / WALL.perM;
      const top = bottom + height;
      if (drag === "upper") height = snap(at - bottom, LIMITS.height);
      else {
        bottom = snap(Math.min(at, top - LIMITS.height.minimum), LIMITS.bottom);
        height = snap(top - bottom, LIMITS.height);
      }
    }
  } else {
    const limits = LIMITS[room.kind];
    // Right brings the thing closer to the mirror, as it stands on the mirror's left.
    distance = snap(distance - x * limits.distance.step, limits.distance);
    radius = snap(radius + y * limits.radius.step, limits.radius);
    if (input.pressed.has(POINTER_DOWN) && pointer) {
      if (Math.abs(pointer.x - DIAL.x) < 45 && pointer.y > DIAL.top - 40 && pointer.y < DIAL.bottom + 40) drag = "dial";
      else if (Math.abs(pointer.x - objectX(room.kind, distance)) < 55 && Math.abs(pointer.y - AXIS_Y) < 90) drag = "object";
    }
    if (pointer?.down && drag === "object") distance = snap((BENCH[room.kind].mirrorX - pointer.x) / BENCH[room.kind].perM, limits.distance);
    if (pointer?.down && drag === "dial") {
      const share = (DIAL.bottom - pointer.y) / (DIAL.bottom - DIAL.top);
      radius = snap(limits.radius.minimum + share * (limits.radius.maximum - limits.radius.minimum), limits.radius);
    }
  }
  if (input.pressed.has(POINTER_UP) || !pointer?.down) drag = null;
  return { bottom, height, radius, distance, drag, holdFor };
}
