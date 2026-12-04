import { STANDARD_GRAVITY } from "../../../../physics/core";
import { calculateDistanceAtTime, calculateInputPower, calculateLiftingPower, calculateLiftingWork, calculateStoppingDistance, calculateTimeToCoverDistance } from "../../../../physics/mechanics";
import { createMeasurement } from "../../../../simulation/measurements";
import type { LabDefinition } from "../labTypes";
import { marker, num, sample } from "./helpers";

export const motionGraphsLab: LabDefinition = {
  id: "motion-graphs-lab",
  name: "Motion Graphs",
  eyebrow: "EXPERIMENT LAB · MECHANICS",
  introduction: "Race a car down a straight track and read its distance–time graph: pull away with a chosen acceleration up to a top speed, then see how far it needs to stop.",
  assumptions: "The car moves in a straight line with constant acceleration (no drag, traction limits or gear changes) up to its top speed. Braking is constant and starts after the driver's reaction time.",
  controls: [
    num("acceleration", "Acceleration", "m/s²", 2, 20, 0.1, 6),
    num("top", "Top speed", "m/s", 10, 120, 1, 70),
    num("distance", "Track length", "m", 50, 1000, 10, 400),
    num("deceleration", "Braking deceleration", "m/s²", 3, 12, 0.05, 6),
    num("reaction", "Reaction time", "s", 0, 2, 0.1, 1),
  ],
  describe: (v) => `a ${v.acceleration} m/s² · top ${v.top} m/s · ${v.distance} m · brakes ${v.deceleration} m/s²`,
  prediction: { prompt: "How long will the car take to finish the track?", measurementId: "time" },
  modes: { advancedControls: ["deceleration", "reaction"], beginnerSteps: ["Set the acceleration and a 400 m track.", "Predict the finish time, then run.", "Double the acceleration: is the time halved?"] },
  run(v) {
    const a = v.acceleration as number;
    const top = v.top as number;
    const distance = v.distance as number;
    const braking = v.deceleration as number;
    const reaction = v.reaction as number;
    const time = calculateTimeToCoverDistance(distance, a, top);
    const speed = Math.min(top, a * time);
    const stopping = speed * reaction + calculateStoppingDistance(speed, braking);
    return {
      measurements: [
        createMeasurement("time", "Finish time", time, "s"),
        createMeasurement("speed", "Speed at the finish", speed, "m/s"),
        createMeasurement("toTop", "Distance needed to reach top speed", (top * top) / (2 * a), "m"),
        createMeasurement("stopping", "Distance to stop from that speed", stopping, "m"),
      ],
      charts: [
        { title: "Distance against time", description: `Distance in meters against time in seconds: the car covers ${distance} meters in ${time.toFixed(2)} seconds, curving upwards while it accelerates and running straight at top speed.`, xLabel: "Time (s)", yLabel: "Distance (m)", series: [{ label: "Your car", points: sample(0, time, (t) => calculateDistanceAtTime(a, t, top)) }] },
        { title: "Speed against time", description: `Speed rises evenly to ${speed.toFixed(1)} meters per second.`, xLabel: "Time (s)", yLabel: "Speed (m/s)", series: [{ label: "Speed", points: sample(0, time, (t) => Math.min(top, a * t)) }] },
      ],
      explanations: [
        { title: "x = ½at² while accelerating", text: "With constant acceleration the distance grows with the square of the time, so doubling the acceleration shortens a race by a factor of only √2. Once at top speed the car covers equal distances in equal times." },
        { title: "Stopping distance grows with speed squared", text: `Braking from ${speed.toFixed(1)} m/s takes v²/(2a) = ${calculateStoppingDistance(speed, braking).toFixed(0)} m, plus ${(speed * reaction).toFixed(0)} m travelled while the driver reacts.` },
        { title: "Reading the graphs", text: "On the distance graph the slope is the speed: a curve that steepens means speeding up, a straight line means steady speed. On the speed graph the area underneath is the distance covered." },
      ],
    };
  },
};

export const workPowerLab: LabDefinition = {
  id: "work-power-lab",
  name: "Work and Power",
  eyebrow: "EXPERIMENT LAB · MECHANICS",
  introduction: "Size the motor of a lift: choose the load, height, speed and counterweight, and see the work done, the power needed and the electricity each trip costs.",
  assumptions: "Steady speed (speeding up and slowing down are ignored), massless cables and ideal pulleys, a constant motor efficiency and g = 9.80665 m/s². A counterweight heavier than the loaded car is treated as work the motor must do on the way down.",
  controls: [
    num("mass", "Car and load", "kg", 200, 2000, 10, 800),
    num("height", "Height climbed", "m", 3, 100, 1, 30),
    num("time", "Time for the climb", "s", 5, 120, 1, 20),
    num("counterweight", "Counterweight", "kg", 0, 2000, 10, 0),
    num("efficiency", "Motor efficiency", "%", 30, 100, 1, 75),
  ],
  describe: (v) => `${v.mass} kg · ${v.height} m in ${v.time} s · counterweight ${v.counterweight} kg · ${v.efficiency} %`,
  prediction: { prompt: "What mechanical power must the motor deliver?", measurementId: "power" },
  modes: { advancedControls: ["counterweight", "efficiency"], beginnerSteps: ["Set an 800 kg lift climbing 30 m in 20 s.", "Predict the motor's power (P = mgh / t), then run.", "Add a counterweight: which one needs the least power?"] },
  run(v) {
    const mass = v.mass as number;
    const height = v.height as number;
    const time = v.time as number;
    const counterweight = v.counterweight as number;
    const efficiency = (v.efficiency as number) / 100;
    const net = Math.abs(mass - counterweight);
    const work = calculateLiftingWork(net, height);
    const power = calculateLiftingPower(net, height / time);
    const input = calculateInputPower(work, efficiency);
    return {
      measurements: [
        createMeasurement("work", "Useful work", work / 1000, "kJ"),
        createMeasurement("power", "Motor power", power / 1000, "kW"),
        createMeasurement("energy", "Electrical energy used", input / 1000, "kJ"),
        createMeasurement("heat", "Energy lost as heat", (input - work) / 1000, "kJ"),
      ],
      charts: [{ title: "Motor power against counterweight", description: `Motor power in kilowatts against counterweight mass: it falls to zero when the counterweight equals the ${mass} kilogram load and rises again beyond it.`, xLabel: "Counterweight (kg)", yLabel: "Power (kW)", series: [{ label: "Power", points: sample(0, 2000, (c) => (Math.abs(mass - c) * STANDARD_GRAVITY * height) / time / 1000) }, marker(counterweight, power / 1000)] }],
      explanations: [
        { title: "Work is force times distance", text: `Raising ${net} kg by ${height} m takes mgh = ${(work / 1000).toFixed(1)} kJ whatever the speed. Power is how fast that work is done.` },
        { title: "The counterweight does most of the lifting", text: "As the car rises the counterweight falls, so the motor only lifts the difference in mass. A real lift chooses the car plus half its largest load, so the empty and the full trip are equally easy." },
        { title: "Efficiency", text: "No motor turns all its electrical energy into lifting. The energy drawn is the useful work divided by the efficiency, and the difference warms the motor." },
      ],
    };
  },
};
