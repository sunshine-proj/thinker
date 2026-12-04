import { ELEMENTARY_CHARGE, PROTON_MASS } from "../../../../physics/core";
import { calculateClassicalExtractionEnergy, calculateCyclotronFrequencyHz, calculateRelativisticExtractionEnergy, joulesToMegaelectronvolts } from "../../../../physics/electromagnetism";
import { calculateDefocus, calculateFarPoint, calculateGratingAngle, calculateMinimumPosition, calculateNearPoint, calculateReinforcedWavelengths, calculateThinnestFilm, calculateTwoBeamFactor, hasOneInversion } from "../../../../physics/optics";
import { createMeasurement } from "../../../../simulation/measurements";
import type { LabDefinition } from "../labTypes";
import { choice, finite, marker, num, sample } from "./helpers";

export const particleAcceleratorLab: LabDefinition = {
  id: "particle-accelerator-lab",
  name: "Particle Accelerator",
  eyebrow: "EXPERIMENT LAB · ELECTROMAGNETISM",
  introduction: "Spin protons in a cyclotron: set the magnetic field and the largest radius, find the frequency that keeps the accelerating voltage in step, and compare the classical and relativistic beam energies.",
  assumptions: "A uniform magnetic field, ideal radio-frequency timing and a single proton with no space charge or radiation. The classical energy is only good well below the proton's rest energy of 938 MeV; the relativistic value is the right one at any energy.",
  controls: [num("field", "Magnetic field", "T", 0.5, 2, 0.005, 1), num("radius", "Extraction radius", "m", 0.2, 3, 0.01, 0.5)],
  describe: (v) => `${v.field} T · radius ${v.radius} m`,
  prediction: { prompt: "What frequency must the accelerating voltage have?", measurementId: "frequency", tolerance: 0.05 },
  modes: { advancedControls: [], beginnerSteps: ["Set the field to 1 T.", "Predict the cyclotron frequency f = qB / 2πm, then run.", "Make the radius large: when does the classical energy stop being right?"] },
  run(v) {
    const field = v.field as number;
    const radius = v.radius as number;
    const energy = (relativistic: boolean, r: number) => joulesToMegaelectronvolts((relativistic ? calculateRelativisticExtractionEnergy : calculateClassicalExtractionEnergy)(ELEMENTARY_CHARGE, PROTON_MASS, field, r));
    const classical = energy(false, radius);
    const relativistic = energy(true, radius);
    const frequency = calculateCyclotronFrequencyHz(ELEMENTARY_CHARGE, PROTON_MASS, field) / 1e6;
    return {
      measurements: [
        createMeasurement("frequency", "Cyclotron frequency", frequency, "MHz"),
        createMeasurement("energy", "Beam energy (relativistic)", relativistic, "MeV"),
        createMeasurement("classical", "Beam energy (classical formula)", classical, "MeV"),
        createMeasurement("error", "Classical overestimate", ((classical - relativistic) / relativistic) * 100, "%"),
      ],
      charts: [{ title: "Beam energy against radius", description: `Proton energy in mega electron volts against extraction radius at ${field} tesla; the classical curve climbs above the relativistic one at large radius.`, xLabel: "Radius (m)", yLabel: "Energy (MeV)", series: [{ label: "Relativistic", points: sample(0.05, 3, (r) => energy(true, r)) }, { label: "Classical", dashed: true, points: sample(0.05, 3, (r) => energy(false, r)) }] }],
      explanations: [
        { title: "The turning frequency does not depend on speed", text: `A proton circles at f = qB/(2πm) = ${frequency.toFixed(2)} MHz. A voltage alternating at that frequency pushes it forward every half turn, so it spirals outwards gaining energy.` },
        { title: "Relativity takes over", text: "At the largest radius the momentum is p = qBR. At high energy the proton falls out of step with the voltage and the classical formula overestimates the energy." },
        { title: "What the field and radius set", text: "A stronger field or a larger machine holds a faster proton on its circle, which is why high-energy accelerators are so big." },
      ],
    };
  },
};

export const visionLab: LabDefinition = {
  id: "vision-lab",
  name: "Vision and Glasses",
  eyebrow: "EXPERIMENT LAB · OPTICS",
  introduction: "Test an eye: give it a refractive error and a focusing range, add a lens, and see which distances it can bring into focus.",
  assumptions: "A thin-lens eye with the correcting lens placed right at the eye, no astigmatism, and 0.25 dioptres of blur allowed to stand for the eye's depth of field.",
  controls: [
    num("error", "Eye's refractive error (+ short-sighted)", "D", -4, 4, 0.25, 2),
    num("accommodation", "Focusing range of the eye's lens", "D", 0.5, 10, 0.25, 4),
    num("lens", "Spectacle lens", "D", -6, 6, 0.25, 0),
    num("object", "Object distance", "m", 0.1, 10, 0.05, 6),
  ],
  describe: (v) => `eye ${v.error} D, range ${v.accommodation} D · lens ${v.lens} D · object ${v.object} m`,
  prediction: { prompt: "Without glasses, how blurred is the object, in dioptres?", measurementId: "bare", tolerance: 0.15 },
  modes: { advancedControls: ["accommodation"], beginnerSteps: ["Keep a short-sighted eye (+2 D) and an object 6 m away.", "Predict the blur without glasses, then run.", "Find the lens that makes it sharp. Now try a long-sighted eye reading at 0.3 m."] },
  run(v) {
    const eye = { refractiveErrorDiopters: v.error as number, accommodationDiopters: v.accommodation as number };
    const lens = v.lens as number;
    const object = v.object as number;
    const blur = calculateDefocus(eye, lens, object);
    return {
      measurements: [
        createMeasurement("bare", "Blur without glasses", calculateDefocus(eye, 0, object), "D"),
        createMeasurement("blur", "Blur with the lens", blur, "D"),
        createMeasurement("far", "Farthest sharp distance with the lens", finite(calculateFarPoint(eye, lens)), "m"),
        createMeasurement("near", "Closest sharp distance with the lens", finite(calculateNearPoint(eye, lens)), "m"),
      ],
      charts: [{ title: "Blur against lens power", description: `Blur in dioptres for an object ${object} meters away against spectacle lens power; the flat bottom is where the eye can focus.`, xLabel: "Lens power (D)", yLabel: "Blur (D)", series: [{ label: "Blur", points: sample(-6, 6, (p) => calculateDefocus(eye, p, object), 121) }, marker(lens, blur)] }],
      explanations: [
        { title: blur <= 0.25 ? "Sharp enough" : "Blurred", text: `With a ${lens} D lens the object is blurred by ${blur.toFixed(2)} D. A short-sighted eye is too powerful and needs a negative lens; a long-sighted one needs a positive lens.` },
        { title: "Powers add", text: "In dioptres (1 / focal length in metres) the powers of thin lenses placed together simply add, which makes prescriptions easy to work out. With age the focusing range shrinks, so a second reading power is needed." },
        { title: "Far and near points", text: "The farthest and closest distances you can see sharply follow from the eye's error, its focusing range and the lens. A dash means there is no limit: the eye can focus out to infinity and beyond." },
      ],
    };
  },
};

export const thinFilmLab: LabDefinition = {
  id: "thin-film-lab",
  name: "Thin-Film Colours",
  eyebrow: "EXPERIMENT LAB · OPTICS",
  introduction: "Why do soap bubbles swirl with colour, and how does a lens coating remove glare? Change the film's thickness and see which colours the two reflections strengthen or cancel.",
  assumptions: "Light hitting the film straight on, a film of uniform thickness with no absorption, and refractive indices that do not change with colour. The model shows which colours are reinforced or cancelled, not their exact brightness.",
  controls: [
    choice("film", "Film", [["soap", "Soap film in air (n = 1.33)"], ["coating", "Coating on glass (n = 1.38)"]]),
    num("thickness", "Thickness", "nm", 10, 600, 1, 200),
    num("wavelength", "Wavelength", "nm", 380, 750, 1, 550),
  ],
  describe: (v) => `${v.film === "soap" ? "soap film" : "lens coating"} · ${v.thickness} nm · λ ${v.wavelength} nm`,
  prediction: { prompt: "How thick is the thinnest soap film that glows brightly, or coating that cancels, at this wavelength?", measurementId: "thinnest" },
  modes: { advancedControls: [], beginnerSteps: ["Choose a soap film and green light (550 nm).", "Predict the thinnest bright film, then run.", "Switch to the coating: why does the same thickness now kill the reflection?"] },
  run(v) {
    const soap = v.film === "soap";
    const index = soap ? 1.33 : 1.38;
    const one = soap ? hasOneInversion(1, index, 1) : hasOneInversion(1, index, 1.52);
    const thickness = v.thickness as number;
    const wavelength = v.wavelength as number;
    const factor = (l: number) => calculateTwoBeamFactor(thickness, index, l, one) * 100;
    const strongest = calculateReinforcedWavelengths(thickness, index, one, 380, 750);
    return {
      measurements: [
        createMeasurement("reflection", "Reflection at this wavelength", factor(wavelength), "%"),
        createMeasurement("thinnest", soap ? "Thinnest bright film" : "Thinnest cancelling coating", calculateThinnestFilm(wavelength, index, one, !soap), "nm"),
        createMeasurement("strongest", "A strongly reflected visible wavelength", strongest[0] ?? null, "nm"),
        createMeasurement("path", "Extra distance travelled in the film", 2 * index * thickness, "nm"),
      ],
      charts: [{ title: "Reflected strength across the visible spectrum", description: `Relative reflection against wavelength for a ${thickness} nanometer film.`, xLabel: "Wavelength (nm)", yLabel: "Reflection (%)", series: [{ label: "Reflection", points: sample(380, 750, factor, 150) }, marker(wavelength, factor(wavelength), "Your wavelength")] }],
      explanations: [
        { title: "Two reflections meet", text: `The back reflection travels an extra 2nt = ${(2 * index * thickness).toFixed(0)} nm. A reflection off a higher-index material is turned upside down; ${soap ? "a soap film turns only the front one, so it shines when 2nt is an odd number of half wavelengths and looks black when very thin" : "a coating on glass turns both, so a quarter-wavelength coating makes them cancel: less glare"}.` },
        { title: "Why bubbles swirl", text: "Gravity and evaporation keep changing a bubble's thickness, so the strengthened colour changes from place to place and moment to moment." },
        { title: "Measuring with colour", text: "Because the effect depends on hundreds of nanometres, the colour of a film is a very sensitive ruler for its thickness." },
      ],
    };
  },
};

export const diffractionLab: LabDefinition = {
  id: "diffraction-lab",
  name: "Diffraction",
  eyebrow: "EXPERIMENT LAB · OPTICS",
  introduction: "Measure things too small to see: shine a laser through a grating, or past a hair, and read its size from the pattern.",
  assumptions: "Monochromatic laser light, far-field (Fraunhofer) diffraction, a perfect grating and a hair of uniform width. Angles are measured from the straight-through beam.",
  controls: [
    num("wavelength", "Laser wavelength", "nm", 380, 750, 1, 650),
    num("lines", "Grating lines", "per mm", 100, 1200, 10, 600),
    num("width", "Hair width", "µm", 20, 200, 1, 60),
    num("distance", "Distance to the wall", "m", 0.5, 5, 0.1, 2),
  ],
  describe: (v) => `λ ${v.wavelength} nm · ${v.lines} lines/mm · hair ${v.width} µm at ${v.distance} m`,
  prediction: { prompt: "At what angle will the first bright beam leave the grating?", measurementId: "angle", tolerance: 0.05 },
  modes: { advancedControls: ["distance"], beginnerSteps: ["Keep a red laser and 600 lines per millimetre.", "Predict the first-order angle (d sin θ = λ), then run.", "Make the hair thinner: does its pattern get wider or narrower?"] },
  run(v) {
    const wavelength = (v.wavelength as number) * 1e-9;
    const spacing = 1e-3 / (v.lines as number);
    const width = (v.width as number) * 1e-6;
    const distance = v.distance as number;
    const gap = (w: number) => 2 * calculateMinimumPosition(w * 1e-6, wavelength, distance) * 100;
    return {
      measurements: [
        createMeasurement("angle", "First-order grating angle", calculateGratingAngle(spacing, wavelength), "°"),
        createMeasurement("spacing", "Grating line spacing", spacing * 1e6, "µm"),
        createMeasurement("orders", "Bright beams on each side", Math.floor(spacing / wavelength), ""),
        createMeasurement("gap", "Distance between the hair's first dark spots", gap(width * 1e6), "cm"),
      ],
      charts: [{ title: "Hair pattern width against hair width", description: "Distance between the first dark spots on the wall against hair width: thinner objects spread light more.", xLabel: "Hair width (µm)", yLabel: "Dark spots apart (cm)", series: [{ label: "Pattern", points: sample(20, 200, gap) }, marker(v.width as number, gap(v.width as number))] }],
      explanations: [
        { title: "Gratings give sharp beams", text: "Waves from neighbouring lines reinforce only where d sin θ is a whole number of wavelengths. Measure the angle and you know either the wavelength or the spacing." },
        { title: "A hair behaves like a slit", text: "Babinet's principle: a thin obstacle makes the same pattern as a slit of its width, with dark spots at a sin θ = mλ." },
        { title: "Smaller things, wider patterns", text: "The narrower the object or the finer the spacing, the farther the light spreads. This lets scientists measure things much too small to see, down to the spacing of atoms with X-rays." },
      ],
    };
  },
};
