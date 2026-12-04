import { CONCRETE_DENSITY } from "../../../../physics/core";
import { calculateOverturningMoment, calculateOverturningSafetyFactor, calculateResistingMoment, calculateThicknessForSafetyFactor, calculateWaterForce } from "../../../../physics/fluids";
import { calculateBeatFrequency, calculateHarmonicAmplitude, calculateLevelChangeDecibels, calculateNoteFrequency, calculatePeriod, calculateResolutionTime, calculateSpectrum, calculateWavelength, createWaveGrid, findSpectralPeaks, gaussianPulse, sampleTones, simulateWave, stepsForDuration, synthesizeHarmonics, type Waveform } from "../../../../physics/waves";
import { createMeasurement } from "../../../../simulation/measurements";
import type { LabDefinition } from "../labTypes";
import { choice, marker, num, sample } from "./helpers";

const SAMPLE_RATE = 2048;

export const spectrumLab: LabDefinition = {
  id: "spectrum-lab",
  name: "Sound Spectrum",
  eyebrow: "EXPERIMENT LAB · WAVES",
  introduction: "Sound two tones together, hear them beat in the numbers, and see how long a recording must be before a spectrum can tell them apart.",
  assumptions: "Pure sine tones of equal strength sampled at 2048 Hz, analysed with a Fourier transform over a rectangular window (zero padded for a smooth curve), with no noise.",
  controls: [num("first", "First tone", "Hz", 100, 900, 1, 440), num("second", "Second tone", "Hz", 100, 900, 1, 444), num("duration", "Recording length", "s", 0.05, 1.5, 0.05, 0.5)],
  describe: (v) => `${v.first} Hz and ${v.second} Hz · ${v.duration} s recording`,
  prediction: { prompt: "How many times a second will the loudness rise and fall?", measurementId: "beat" },
  modes: { advancedControls: [], beginnerSteps: ["Sound 440 Hz with 444 Hz.", "Predict the number of beats each second, then run.", "Shorten the recording until the two peaks merge."] },
  run(v) {
    const first = v.first as number;
    const second = v.second as number;
    const duration = v.duration as number;
    const spectrum = calculateSpectrum(sampleTones([{ frequency: first, amplitude: 1 }, { frequency: second, amplitude: 1 }], SAMPLE_RATE, duration), SAMPLE_RATE, 8192);
    const low = Math.max(0, Math.min(first, second) - 30);
    const high = Math.max(first, second) + 30;
    const window = spectrum.filter((p) => p.frequency >= low && p.frequency <= high);
    const beat = calculateBeatFrequency(first, second);
    return {
      measurements: [
        createMeasurement("beat", "Beats each second", beat, "Hz"),
        createMeasurement("resolution", "Frequency resolution of the recording", 1 / duration, "Hz"),
        createMeasurement("needed", "Recording needed to separate the tones", beat > 0 ? calculateResolutionTime(beat) : null, "s"),
        createMeasurement("peaks", "Strong peaks found", findSpectralPeaks(window, 0.5).length, ""),
      ],
      charts: [{ title: "Spectrum near the two tones", description: `Amplitude against frequency from ${low} to ${high} hertz.`, xLabel: "Frequency (Hz)", yLabel: "Amplitude", series: [{ label: "Spectrum", points: window.map((p) => ({ x: p.frequency, y: p.amplitude })) }] }],
      explanations: [
        { title: "Beats", text: `Two close tones drift in and out of step, so the loudness rises and falls |f₁ − f₂| = ${beat} times a second. Tuners listen for beats to slow to nothing.` },
        { title: "Short recordings blur", text: "A recording of length T has too few cycles to separate tones closer than about 1/T: their peaks merge." },
        { title: "What a spectrum shows", text: "A Fourier transform splits a recording into the frequencies inside it, each appearing as a peak whose height shows its strength." },
      ],
    };
  },
};

const STRING = createWaveGrid(12, 240);
const WIDTH = 0.5;

export const stringWaveLab: LabDefinition = {
  id: "string-wave-lab",
  name: "Waves on a String",
  eyebrow: "EXPERIMENT LAB · WAVES",
  introduction: "Send pulses along a 12 m string fixed at both ends. Watch them pass through each other, add, cancel and reflect.",
  assumptions: "An ideal uniform string with small displacements, no damping and no dispersion, fixed at both ends, simulated on 240 intervals with a leapfrog scheme at Courant number 1, which carries pulses without distortion.",
  controls: [
    num("speed", "Wave speed", "m/s", 1, 12, 0.1, 3),
    num("time", "Time of the snapshot", "s", 0, 8, 0.05, 1),
    num("first", "Height of the pulse starting at 3 m", "", -1, 1, 0.05, 0.5),
    num("second", "Height of the pulse starting at 9 m", "", -1, 1, 0.05, 0.3),
  ],
  describe: (v) => `${v.speed} m/s · t = ${v.time} s · pulses ${v.first} and ${v.second}`,
  prediction: { prompt: "How high will the middle of the string (6 m) be at that moment?", measurementId: "middle" },
  modes: { advancedControls: ["speed"], beginnerSteps: ["Keep both pulses and a time of 1 s, when they meet.", "Predict the height in the middle, then run.", "Give the second pulse the opposite height: what happens when they meet?"] },
  run(v) {
    const speed = v.speed as number;
    const pulses = [
      { profile: gaussianPulse(v.first as number, 3, WIDTH), direction: 1 as const },
      { profile: gaussianPulse(v.second as number, 9, WIDTH), direction: -1 as const },
    ];
    const time = v.time as number;
    const snapshot = simulateWave(STRING, speed, 1, time > 0 ? stepsForDuration(STRING, speed, 1, time) : 0, pulses).displacement;
    const points = Array.from(snapshot, (y, i) => ({ x: i * STRING.dx, y }));
    return {
      measurements: [
        createMeasurement("middle", "Height at the middle", snapshot[Math.round(6 / STRING.dx)]!, ""),
        createMeasurement("highest", "Largest displacement anywhere", Math.max(...points.map((p) => Math.abs(p.y))), ""),
        createMeasurement("echo", "Time to the far end and back", 24 / speed, "s"),
        createMeasurement("travelled", "Distance each pulse has travelled", speed * time, "m"),
      ],
      charts: [{ title: "Shape of the string", description: `Displacement along the string ${time} seconds after the start.`, xLabel: "Position (m)", yLabel: "Displacement", series: [{ label: "String", points }], xDomain: [0, 12], yDomain: [-2, 2] }],
      explanations: [
        { title: "Waves add", text: "The wave equation is linear, so two pulses crossing simply add where they overlap and then carry on unchanged. With opposite heights they cancel for a moment." },
        { title: "Fixed ends flip", text: "The end of the string cannot move, so a pulse comes back upside down." },
        { title: "Speed and shape", text: "The wave equation moves a shape along without changing it, so the time to cross the string depends only on the wave speed." },
      ],
    };
  },
};

export const soundSynthesisLab: LabDefinition = {
  id: "sound-synthesis-lab",
  name: "Sound Synthesis",
  eyebrow: "EXPERIMENT LAB · WAVES",
  introduction: "Build a sound from its parts: pitch from frequency, loudness from amplitude and tone colour from harmonics.",
  assumptions: "Ideal steady waveforms with no attack, decay or room acoustics. Levels are relative to an amplitude of 0.1, not absolute sound pressure, and sound travels at 343 m/s.",
  controls: [
    num("note", "Note (MIDI number, 69 = A4)", "", 48, 84, 1, 69),
    num("amplitude", "Amplitude", "", 0.01, 1, 0.005, 0.2),
    choice("shape", "Waveform", [["sine", "Pure sine"], ["square", "Square"], ["sawtooth", "Sawtooth"], ["triangle", "Triangle"]]),
    num("harmonics", "Harmonics added", "", 1, 15, 1, 5),
  ],
  describe: (v) => `note ${v.note} · amplitude ${v.amplitude} · ${v.shape} with ${v.harmonics} harmonics`,
  prediction: { prompt: "How long is one period of this note, in milliseconds?", measurementId: "period", tolerance: 0.05 },
  modes: { advancedControls: ["harmonics"], beginnerSteps: ["Keep A4 (440 Hz).", "Predict the period, then run.", "Raise the note by 12: what happens to the frequency? Then try a square wave."] },
  run(v) {
    const frequency = calculateNoteFrequency(v.note as number);
    const amplitude = v.amplitude as number;
    const parts = Array.from({ length: v.harmonics as number }, (_, i) => amplitude * calculateHarmonicAmplitude(v.shape as Waveform, i + 1));
    const period = calculatePeriod(frequency) * 1000;
    return {
      measurements: [
        createMeasurement("frequency", "Frequency", frequency, "Hz"),
        createMeasurement("period", "Period", period, "ms"),
        createMeasurement("wavelength", "Wavelength in air", calculateWavelength(frequency), "m"),
        createMeasurement("level", "Level compared with amplitude 0.1", calculateLevelChangeDecibels(amplitude, 0.1), "dB"),
      ],
      charts: [{ title: "Two periods of the waveform", description: `A ${v.shape} wave at ${frequency.toFixed(1)} hertz built from ${v.harmonics} harmonics.`, xLabel: "Time (ms)", yLabel: "Pressure (relative)", series: [{ label: "Wave", points: sample(0, 2 * period, (t) => synthesizeHarmonics(frequency, parts, t / 1000), 240) }] }],
      explanations: [
        { title: "Pitch, loudness and colour", text: "Each octave doubles the frequency. Doubling the amplitude adds about 6 dB. Harmonics at whole-number multiples change the tone colour without changing the pitch." },
        { title: "Why instruments differ", text: "A flute is close to a sine wave while a violin carries many strong harmonics, so the same note sounds different on each." },
        { title: "Our ears use ratios", text: "Decibels compare amplitudes as ratios, because we hear loudness and pitch roughly logarithmically." },
      ],
    };
  },
};

export const damLab: LabDefinition = {
  id: "dam-lab",
  name: "Dam Stability",
  eyebrow: "EXPERIMENT LAB · FLUID MECHANICS",
  introduction: "Water pushes on a dam harder the deeper it is. Choose the dam's thickness and check whether it can tip over.",
  assumptions: "A rectangular concrete section of density 2400 kg/m³, one metre long, on a rigid foundation, failing only by tipping about its downstream edge (sliding is not checked), with a simple linear uplift under the base. Real dams are tapered and anchored.",
  controls: [
    num("depth", "Water depth", "m", 2, 30, 0.5, 10),
    num("freeboard", "Dam height above the water", "m", 0, 5, 0.5, 0),
    num("thickness", "Dam thickness", "m", 1, 20, 0.05, 4),
    choice("uplift", "Water seeping under the dam", [["no", "No"], ["yes", "Yes: it pushes the base up"]]),
  ],
  describe: (v) => `water ${v.depth} m · dam ${v.thickness} m thick, ${v.freeboard} m above the water · uplift ${v.uplift}`,
  prediction: { prompt: "How thick must the dam be for a safety factor of 1.5?", measurementId: "needed" },
  modes: { advancedControls: ["freeboard", "uplift"], beginnerSteps: ["Hold back 10 m of water.", "Predict the thickness needed for a safety factor of 1.5, then run.", "Double the depth: how much more force is there?"] },
  run(v) {
    const depth = v.depth as number;
    const base = { waterDepth: depth, damHeight: depth + (v.freeboard as number), uplift: v.uplift === "yes", concreteDensity: CONCRETE_DENSITY };
    const design = { ...base, thickness: v.thickness as number };
    const safety = (thickness: number) => calculateOverturningSafetyFactor({ ...base, thickness });
    return {
      measurements: [
        createMeasurement("force", "Water force on each metre of dam", calculateWaterForce(depth) / 1000, "kN"),
        createMeasurement("overturning", "Overturning moment", calculateOverturningMoment(depth) / 1000, "kN·m"),
        createMeasurement("resisting", "Resisting moment", calculateResistingMoment(design) / 1000, "kN·m"),
        createMeasurement("safety", "Safety factor", safety(design.thickness), ""),
        createMeasurement("needed", "Thickness for a safety factor of 1.5", calculateThicknessForSafetyFactor(base, 1.5), "m"),
      ],
      charts: [{ title: "Safety factor against thickness", description: "The safety factor grows with the square of the dam's thickness.", xLabel: "Thickness (m)", yLabel: "Safety factor", series: [{ label: "Safety factor", points: sample(1, 20, safety) }, marker(design.thickness, safety(design.thickness))] }],
      explanations: [
        { title: safety(design.thickness) < 1 ? "It tips over" : "It stands", text: "Pressure grows with depth, so the total force is ½ρgh² and acts a third of the way up. The dam's own weight, acting half its thickness from the tipping edge, holds it down." },
        { title: "Why dams are thick at the bottom", text: "The push grows with the square of the depth, so real dams widen towards the base where the pressure is greatest." },
        { title: "Seeping water", text: "Water under the base pushes upwards and cancels part of the dam's weight, which is why engineers add drains and cut-off walls." },
      ],
    };
  },
};
