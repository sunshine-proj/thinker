import { POINTER_DOWN, type ArcadeInput } from "../../../game-engine/play3d/arcadeTypes";
import { calculateRoomTemperature } from "../../../physics/thermodynamics";

/**
 * The keeper's cabin at night: the ten nights of the Temperature Control games that Ice Palace Keeper took in
 * (ROADMAP task 288). The player is the thermostat; the cabin's heat balance C dT/dt = P − G (T − T_out) decides.
 */
export const NIGHT_SECONDS = 6 * 3600;
/** Simulated seconds per second of play: the night takes a minute. */
const TIME_SPEED = 360;
const HEAT_CAPACITY = 2e6;
export const BAND = Object.freeze({ low: 19, high: 23 });
export const MAX_OUTSIDE_MINUTES = 30;
export const MAX_WATTS = 5000;
/** How fast the heater dial turns while a button is held, W per second of play. */
const DIAL_RATE = 2400;
/** The heater dial and the Start button on the stage. */
export const DIAL = Object.freeze({ x: 880, bottom: 440, height: 320 });
export const START = Object.freeze({ x: 860, y: 490 });

export interface Night {
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  readonly outside: (t: number) => number;
  readonly conductance: (t: number) => number;
}

const LEVELS: readonly Omit<Night, "id">[] = [
  { title: "A mild night", goal: "Keep the cabin between 19 °C and 23 °C all night while the outside cools from 5 °C to −5 °C and warms again.", outside: (t) => -5 * Math.sin((Math.PI * t) / NIGHT_SECONDS) + 5 * Math.cos((Math.PI * t) / NIGHT_SECONDS) ** 2, conductance: () => 100 },
  { title: "A freezing night", goal: "The same cabin, but outside it falls to −15 °C.", outside: (t) => -15 * Math.sin((Math.PI * t) / NIGHT_SECONDS), conductance: () => 100 },
  { title: "Storm at midnight", goal: "At midnight a storm's wind makes the cabin lose heat 60 % faster. React in time.", outside: (t) => -8 * Math.sin((Math.PI * t) / NIGHT_SECONDS), conductance: (t) => (t > NIGHT_SECONDS / 2 ? 160 : 100) },
  { title: "A cold snap", goal: "Outside it falls to −20 °C around midnight.", outside: (t) => -20 * Math.sin((Math.PI * t) / NIGHT_SECONDS), conductance: () => 100 },
  { title: "A leaky cabin", goal: "This cabin's walls let heat out 50 % faster. Outside it falls to −10 °C.", outside: (t) => -10 * Math.sin((Math.PI * t) / NIGHT_SECONDS), conductance: () => 150 },
  { title: "A mild evening", goal: "Only cool tonight, 8 °C falling to 2 °C. Don't overheat the cabin!", outside: (t) => 8 - 6 * Math.sin((Math.PI * t) / NIGHT_SECONDS), conductance: () => 100 },
  { title: "Sudden frost", goal: "At 2 o'clock the temperature outside drops from 5 °C to −15 °C in a few minutes.", outside: (t) => (t < 7200 ? 5 : 5 - 20 * Math.min(1, (t - 7200) / 600)), conductance: () => 100 },
  { title: "Storm and frost", goal: "Freezing at −12 °C, and after midnight the storm makes the cabin lose heat 80 % faster.", outside: (t) => -12 * Math.sin((Math.PI * t) / NIGHT_SECONDS), conductance: (t) => (t > NIGHT_SECONDS / 2 ? 180 : 100) },
  { title: "Arctic night", goal: "−30 °C outside! The cabin is well sealed, but your heater must work hard all night.", outside: (t) => -30 * Math.sin((Math.PI * t) / NIGHT_SECONDS), conductance: () => 90 },
  { title: "The longest night", goal: "Wind gusts come and go every hour, and it falls to −15 °C. Keep watching the thermometer.", outside: (t) => -15 * Math.sin((Math.PI * t) / NIGHT_SECONDS), conductance: (t) => (Math.floor(t / 3600) % 2 === 1 ? 130 : 100) },
];

export const NIGHTS: readonly Night[] = Object.freeze(LEVELS.map((night, index) => ({ ...night, id: `night-${index + 1}` })));
export const nightOf = (index: number): Night => NIGHTS[Math.min(NIGHTS.length - 1, Math.max(0, index))] as Night;

export interface CabinState {
  readonly running: boolean;
  readonly seconds: number;
  readonly temperature: number;
  readonly heaterWatts: number;
  readonly outsideSeconds: number;
}

export const createCabin = (): CabinState => ({ running: false, seconds: 0, temperature: 21, heaterWatts: 1600, outsideSeconds: 0 });

export const heatLoss = (cabin: CabinState, index: number): number => {
  const night = nightOf(index);
  return night.conductance(cabin.seconds) * (cabin.temperature - night.outside(cabin.seconds));
};

export function stepCabin(cabin: CabinState, input: ArcadeInput, dt: number, index: number): CabinState {
  let heaterWatts = cabin.heaterWatts;
  if (input.held.has("warmer")) heaterWatts += DIAL_RATE * dt;
  if (input.held.has("colder")) heaterWatts -= DIAL_RATE * dt;
  const pointer = input.pointer;
  if (pointer?.down && Math.abs(pointer.x - DIAL.x) < 60 && pointer.y > DIAL.bottom - DIAL.height - 30 && pointer.y < DIAL.bottom + 20) {
    heaterWatts = ((DIAL.bottom - pointer.y) / DIAL.height) * MAX_WATTS;
  }
  heaterWatts = Math.min(MAX_WATTS, Math.max(0, heaterWatts));
  const tapped = input.pressed.has(POINTER_DOWN) && pointer !== null && Math.hypot(pointer.x - START.x, pointer.y - START.y) < 70;
  if (!cabin.running) return { ...cabin, heaterWatts, running: input.pressed.has("start") || tapped };
  if (cabinVerdict(cabin, index).status !== "playing") return cabin;
  const night = nightOf(index);
  const seconds = Math.min(NIGHT_SECONDS - cabin.seconds, dt * TIME_SPEED);
  const mid = cabin.seconds + seconds / 2;
  const temperature = calculateRoomTemperature(
    { outsideTemperatureCelsius: night.outside(mid), heaterPowerWatts: heaterWatts, conductanceWattsPerKelvin: night.conductance(mid), heatCapacityJoulesPerKelvin: HEAT_CAPACITY, initialTemperatureCelsius: cabin.temperature },
    seconds,
  );
  const outsideSeconds = cabin.outsideSeconds + (temperature < BAND.low || temperature > BAND.high ? seconds : 0);
  return { running: true, seconds: cabin.seconds + seconds, temperature, heaterWatts, outsideSeconds };
}

export function cabinVerdict(cabin: CabinState, index: number) {
  const minutes = cabin.outsideSeconds / 60;
  if (minutes > MAX_OUTSIDE_MINUTES) return { status: "lost" as const, message: `The cabin was out of the comfort band for more than ${MAX_OUTSIDE_MINUTES} minutes.` };
  if (cabin.seconds >= NIGHT_SECONDS - 1e-6) return { status: "won" as const, message: `Morning! Only ${minutes.toFixed(0)} minutes outside ${BAND.low}–${BAND.high} °C.` };
  if (!cabin.running) return { status: "playing" as const, message: nightOf(index).goal };
  return { status: "playing" as const, message: cabin.temperature < BAND.low ? "Too cold: turn the heater up." : cabin.temperature > BAND.high ? "Too warm: turn the heater down." : "Cosy. Watch the thermometer outside." };
}

export const cabinStars = (cabin: CabinState): 1 | 2 | 3 => (cabin.outsideSeconds === 0 ? 3 : cabin.outsideSeconds <= 600 ? 2 : 1);
