import { calculateConductionPower, calculateBimetalDeflection, calculateEngine, calculateFridgeSteadyState, calculateHeatToChangeTemperature, calculateIcedDrink, calculateKettleTime, calculateLinearExpansion, EXPANSION_MATERIALS, findExpansionMaterial } from "../../../../physics/thermodynamics";
import { SPECIFIC_HEAT_WATER } from "../../../../physics/core";
import { createMeasurement } from "../../../../simulation/measurements";
import type { LabDefinition } from "../labTypes";
import { choice, finite, marker, num, sample } from "./helpers";

const KELVIN = 273.15;
const FOAM_CONDUCTIVITY = 0.03;
const WALL_AREA = 3;

export const heatPumpLab: LabDefinition = {
  id: "heat-pump-lab",
  name: "Heat Pump and Refrigerator",
  eyebrow: "EXPERIMENT LAB · THERMODYNAMICS",
  introduction: "A refrigerator pumps heat uphill, from the cold inside to the warm room. Choose the compressor and insulation and find where the inside settles and what each watt buys.",
  assumptions: "Steady operation in a room at constant temperature, heat leaking only by conduction through 3 m² of foam (k = 0.03 W/m·K), and a compressor that reaches a fixed fraction of the Carnot coefficient of performance. The inside is at one temperature.",
  controls: [
    num("power", "Compressor power", "W", 1, 60, 0.5, 15),
    num("thickness", "Insulation thickness", "cm", 2, 15, 0.1, 6),
    num("room", "Room temperature", "°C", 10, 40, 1, 25),
    num("quality", "Compressor quality (fraction of Carnot)", "", 0.2, 0.7, 0.01, 0.4),
  ],
  describe: (v) => `${v.power} W · ${v.thickness} cm foam · room ${v.room} °C · quality ${v.quality}`,
  prediction: { prompt: "How cold will the inside become?", measurementId: "inside", tolerance: 0.2 },
  modes: { advancedControls: ["quality", "room"], beginnerSteps: ["Set a 15 W compressor and 6 cm of foam.", "Predict the temperature inside, then run.", "Make a freezer at −18 °C using no more than 40 W."] },
  run(v) {
    const leak = calculateConductionPower(FOAM_CONDUCTIVITY, WALL_AREA, (v.thickness as number) / 100, 1);
    const settle = (watts: number) => calculateFridgeSteadyState((v.room as number) + KELVIN, leak, v.quality as number, watts);
    const state = settle(v.power as number);
    return {
      measurements: [
        createMeasurement("inside", "Temperature inside", state.coldKelvin - KELVIN, "°C"),
        createMeasurement("cop", "Coefficient of performance", state.cop, ""),
        createMeasurement("carnot", "Carnot limit", finite(state.carnotCop), ""),
        createMeasurement("cooling", "Heat removed", state.coolingWatts, "W"),
        createMeasurement("rejected", "Heat given to the room", state.heatRejectedWatts, "W"),
      ],
      charts: [{ title: "Inside temperature against compressor power", description: "Temperature inside in degrees Celsius against compressor power: more power makes it colder, with diminishing returns.", xLabel: "Compressor power (W)", yLabel: "Inside (°C)", series: [{ label: "Inside", points: sample(1, 60, (w) => settle(w).coldKelvin - KELVIN) }, marker(v.power as number, state.coldKelvin - KELVIN)] }],
      explanations: [
        { title: "Work moves heat uphill", text: `The best possible coefficient of performance is T_cold / (T_room − T_cold). It shrinks as the gap grows, so a freezer needs far more work for each watt of cooling. The room receives ${state.heatRejectedWatts.toFixed(0)} W: the heat removed plus the work.` },
        { title: "The leak sets the temperature", text: `Heat leaks in at ${leak.toFixed(2)} W for every kelvin of difference; the inside settles where the cooling equals the leak.` },
        { title: "Heat pumps for houses", text: "The same machine can warm a house by cooling the air outside, delivering more heat than the electricity it uses." },
      ],
    };
  },
};

export const heatEngineLab: LabDefinition = {
  id: "heat-engine-lab",
  name: "Heat Engine",
  eyebrow: "EXPERIMENT LAB · THERMODYNAMICS",
  introduction: "A steam engine turns some of the heat flowing from a hot boiler to a cold condenser into work. Change the temperatures and see the limit nature sets.",
  assumptions: "A steady engine between two constant-temperature reservoirs that reaches a constant fraction of the Carnot efficiency. Friction and heat leaks are inside that fraction.",
  controls: [
    num("hot", "Boiler temperature", "°C", 120, 600, 1, 200),
    num("cold", "Condenser temperature", "°C", 10, 100, 1, 30),
    num("heat", "Heat from the fuel", "kW", 10, 250, 1, 100),
    num("fraction", "Fraction of the Carnot efficiency reached", "", 0.3, 1, 0.01, 0.6),
  ],
  describe: (v) => `boiler ${v.hot} °C · condenser ${v.cold} °C · ${v.heat} kW · ${v.fraction} of Carnot`,
  prediction: { prompt: "What percentage of the heat will become work?", measurementId: "efficiency" },
  modes: { advancedControls: ["fraction"], beginnerSteps: ["Set the boiler to 200 °C and the condenser to 30 °C.", "Predict the efficiency, then run.", "Get 35 kW of work while rejecting no more than 100 kW."] },
  run(v) {
    const engine = (hot: number) => calculateEngine(hot + KELVIN, (v.cold as number) + KELVIN, (v.heat as number) * 1000, v.fraction as number);
    const state = engine(v.hot as number);
    return {
      measurements: [
        createMeasurement("efficiency", "Efficiency", state.efficiency * 100, "%"),
        createMeasurement("carnot", "Carnot limit", state.carnotEfficiency * 100, "%"),
        createMeasurement("work", "Work output", state.workWatts / 1000, "kW"),
        createMeasurement("rejected", "Heat rejected", state.rejectedHeatWatts / 1000, "kW"),
      ],
      charts: [{ title: "Efficiency against boiler temperature", description: "Efficiency and the Carnot limit in percent against boiler temperature: both rise as the boiler gets hotter.", xLabel: "Boiler (°C)", yLabel: "Efficiency (%)", series: [{ label: "This engine", points: sample(120, 600, (t) => engine(t).efficiency * 100) }, { label: "Carnot limit", dashed: true, points: sample(120, 600, (t) => engine(t).carnotEfficiency * 100) }] }],
      explanations: [
        { title: "Some heat must be thrown away", text: `Even a perfect engine reaches only 1 − T_c/T_h with temperatures in kelvin: here ${(state.carnotEfficiency * 100).toFixed(1)} %. A hotter boiler or colder condenser raises it. This is the second law of thermodynamics.` },
        { title: "Where the rest goes", text: "The heat not turned into work leaves through the condenser. Power stations use rivers or cooling towers to carry it away." },
        { title: "Why temperatures are in kelvin", text: "The limit depends on the ratio of absolute temperatures, measured from absolute zero, where −273.15 °C is 0 K." },
      ],
    };
  },
};

export const thermalExpansionLab: LabDefinition = {
  id: "thermal-expansion-lab",
  name: "Thermal Expansion",
  eyebrow: "EXPERIMENT LAB · THERMODYNAMICS",
  introduction: "Rails, bridges and thermostats: warm a long bar and measure how much it grows, then bond brass to invar and watch the strip bend.",
  assumptions: "Constant expansion coefficients, free expansion with nothing holding the ends, uniform temperature, and a bimetal strip of two equally thick layers of similar stiffness (Timoshenko's formula). Real rails are often welded and held in tension instead.",
  controls: [
    choice("material", "Material of the bar", EXPANSION_MATERIALS.map((m) => [m.id, m.name] as const)),
    num("length", "Length of the bar", "m", 1, 200, 1, 25),
    num("rise", "Temperature rise", "K", 1, 80, 1, 30),
    num("strip", "Length of the brass–invar strip", "mm", 10, 150, 1, 40),
  ],
  describe: (v) => `${v.material} ${v.length} m · +${v.rise} K · strip ${v.strip} mm`,
  prediction: { prompt: "By how much will the bar grow?", measurementId: "growth" },
  modes: { advancedControls: ["strip"], beginnerSteps: ["Choose a 25 m steel rail warmed by 30 K.", "Predict its growth (ΔL = α L ΔT), then run.", "How much movement must the joint of a 120 m concrete bridge allow over 70 K?"] },
  run(v) {
    const material = findExpansionMaterial(v.material as string);
    const length = v.length as number;
    const rise = v.rise as number;
    const growth = (kelvin: number) => calculateLinearExpansion(length, material.alpha, kelvin) * 1000;
    const bend = calculateBimetalDeflection((v.strip as number) / 1000, 1e-3, findExpansionMaterial("brass").alpha - findExpansionMaterial("invar").alpha, rise) * 1000;
    return {
      measurements: [
        createMeasurement("growth", "Growth of the bar", growth(rise), "mm"),
        createMeasurement("strain", "Growth per metre", growth(rise) / length, "mm/m"),
        createMeasurement("final", "Length after warming", length + growth(rise) / 1000, "m"),
        createMeasurement("bend", "Bend at the tip of the 1 mm thick strip", bend, "mm"),
      ],
      charts: [{ title: "Growth against temperature rise", description: `Growth of the ${length} meter ${material.name} bar in millimeters rises in a straight line with temperature.`, xLabel: "Temperature rise (K)", yLabel: "Growth (mm)", series: [{ label: material.name, points: sample(0, 80, growth) }, marker(rise, growth(rise))] }],
      explanations: [
        { title: "Every part grows by the same fraction", text: "Warmer atoms vibrate more and sit a little farther apart. The change is a few millionths per kelvin, but over long lengths it adds up, so bridges need joints." },
        { title: "Two metals bend", text: "Brass grows far more than invar, so a bonded strip curls towards the invar. Thermostats use that bend to switch a contact." },
        { title: "Material matters", text: "Aluminium grows about twice as much as steel, and invar hardly at all, which is why precise clocks and instruments used it." },
      ],
    };
  },
};

export const kitchenHeatLab: LabDefinition = {
  id: "kitchen-heat-lab",
  name: "Kitchen Heat",
  eyebrow: "EXPERIMENT LAB · EVERYDAY PHYSICS",
  introduction: "Energy bookkeeping in the kitchen: how long water takes to boil, and how many ice cubes cool a drink.",
  assumptions: "Pure water, no heat exchanged with the glass, pan or room, a constant hob efficiency, and a pan lid that stops evaporation. A 20 g ice cube starts at 0 °C.",
  controls: [
    num("water", "Water in the pan", "kg", 0.5, 5, 0.1, 2),
    num("power", "Hob power", "W", 500, 3000, 50, 2000),
    num("efficiency", "Heat reaching the water", "%", 30, 100, 1, 80),
    num("cubes", "Ice cubes in a 250 g drink at 25 °C", "", 0, 8, 1, 2),
  ],
  describe: (v) => `${v.water} kg on ${v.power} W at ${v.efficiency} % · ${v.cubes} ice cubes`,
  prediction: { prompt: "How many minutes until the water boils (starting at 20 °C)?", measurementId: "boil" },
  modes: { advancedControls: ["efficiency"], beginnerSteps: ["Heat 2 kg of water on a 2000 W hob.", "Predict the time to boil (Q = m c ΔT), then run.", "How many cubes bring the drink to about 10 °C?"] },
  run(v) {
    const boil = (mass: number) => calculateKettleTime(mass, 20, 100, v.power as number, (v.efficiency as number) / 100) / 60;
    const drink = (cubes: number) => calculateIcedDrink(0.25, 25, cubes * 0.02);
    const result = drink(v.cubes as number);
    return {
      measurements: [
        createMeasurement("boil", "Time to boil", boil(v.water as number), "min"),
        createMeasurement("heat", "Heat needed to reach boiling", (calculateHeatToChangeTemperature(v.water as number, SPECIFIC_HEAT_WATER, 80)) / 1000, "kJ"),
        createMeasurement("drink", "Drink temperature", result.finalCelsius, "°C"),
        createMeasurement("iceLeft", "Ice left unmelted", result.iceLeftKg * 1000, "g"),
      ],
      charts: [{ title: "Drink temperature against ice cubes", description: "Temperature of the drink falls with each ice cube, much faster than adding cold water would, because melting ice absorbs latent heat.", xLabel: "Ice cubes", yLabel: "Temperature (°C)", series: [{ label: "Drink", points: Array.from({ length: 9 }, (_, n) => ({ x: n, y: drink(n).finalCelsius })) }] }],
      explanations: [
        { title: "Heating takes Q = m c ΔT", text: "Water needs 4.2 kJ for every kilogram and kelvin, so twice the water takes twice as long on the same hob." },
        { title: "Melting takes extra", text: "Turning ice at 0 °C into water takes 334 kJ per kilogram without raising its temperature: that is why ice cools a drink so well." },
        { title: "Where the lost heat goes", text: "Not all of the hob's power reaches the water: some warms the pan and the air. A lid and a pan that covers the heat both help." },
      ],
    };
  },
};
