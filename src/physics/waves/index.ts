export {
  CONCERT_A_HZ,
  SOUND_SPEED_20C,
  calculateAmplitudeRatio,
  calculateHarmonicAmplitude,
  calculateLevelChangeDecibels,
  calculateNoteFrequency,
  calculatePeriod,
  calculateWavelength,
  synthesizeHarmonics,
  type Waveform,
} from "./sound";
export {
  calculateFrettedFrequency,
  calculateModeShape,
  calculateStringFrequency,
  calculateStringWaveSpeed,
  calculateTensionForFrequency,
  calculateTouchedHarmonic,
} from "./strings";
export {
  calculateTravelTime,
  createWaveGrid,
  gaussianPulse,
  simulateWave,
  stepsForDuration,
  type WaveGrid,
  type WaveProfile,
  type WaveSimulation,
} from "./waveEquation";
export {
  DISTINCT_ECHO_DELAY_SECONDS,
  calculateEchoDelay,
  calculateEchoDistance,
  calculateMinimumEchoDistance,
  calculateSpeedOfSound,
  calculateTemperatureFromSpeed,
} from "./echo";
export {
  calculateBeatFrequency,
  calculateFundamental,
  calculateResolutionTime,
  calculateSpectrum,
  findSpectralPeaks,
  sampleTones,
  type SpectrumPoint,
  type Tone,
} from "./spectrum";
export {
  calculateFringeSpacing,
  calculatePathDifference,
  calculateRelativeIntensity,
  calculateScreenIntensity,
  calculateSlitSeparation,
  classifyInterference,
  type InterferenceKind,
  type Point,
} from "./interference";
export {
  calculateAmplification,
  calculatePeakAmplification,
  calculatePendulumFrequency,
  calculateResonantFrequency,
  simulateDrivenAmplitude,
} from "./resonance";
export {
  calculateDopplerFrequency,
  calculateRestFrequencyFromShift,
  calculateSourceSpeedFromShift,
} from "./doppler";
export {
  advanceDampedPendulum,
  calculateSwingAmplitude,
  pushPendulum,
  type PendulumState,
} from "./pendulumDynamics";
export { calculateClosedPipeFrequency, calculateJarFrequency, calculateWaterDepthForFrequency } from "./airColumn";
export {
  QUIET,
  calculateDetuningWindow,
  calculateRingTime,
  calculateSteadyEnvelope,
  calculateSteadySize,
  envelopeSize,
  stepEnvelope,
  type Envelope,
  type ResonatorSpec,
} from "./resonanceEnvelope";
export { addPhasors, calculateCancellingPhasor, calculatePropagationPhase, travellingDisplacement, type Phasor } from "./superposition";
export {
  AIR_SOUND_SPEED,
  SEAWATER_SOUND_SPEED,
  calculateAbsorptionLoss,
  calculateBeamHalfAngle,
  calculateSeawaterAbsorption,
  calculateSoundTravelTime,
  isInBeam,
  soundSpeedIn,
  type SoundMedium,
} from "./underwaterSound";
export { calculateLengthForSwings, calculatePatternPosition, calculateSwingsInTime } from "./pendulumWave";
