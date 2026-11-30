export {
  ELECTRON,
  PROTON,
  advanceChargedParticleBoris,
  advanceChargedParticleRelativisticBoris,
  calculateParticleLorentzFactor,
  calculateRelativisticCyclotronFrequency,
  calculateRelativisticOrbitRadius,
  calculateRelativisticParticleKineticEnergy,
  calculateCyclotronAngularFrequency,
  calculateCyclotronFrequency,
  calculateCyclotronPeriod,
  calculateKineticEnergy,
  calculateLorentzForce,
  calculateOrbitRadius,
  calculateParallelSpeed,
  calculateParticleAcceleration,
  calculatePerpendicularSpeed,
  getParticleSpecies,
  type ChargedParticle,
  type ChargedParticleStepParameters,
  type ElectromagneticField,
  type ParticleSpecies,
} from "./chargedParticle";
export {
  calculateCurrent,
  calculateParallelResistance,
  calculatePower,
  calculateResistance,
  calculateSeriesResistance,
  calculateVoltage,
  solveSeriesParallelCircuit,
  type CircuitSolution,
  type ResistorReading,
  type SeriesParallelCircuit,
} from "./circuit";
export {
  calculateCoulombForceMagnitude,
  calculateDistanceFromForce,
  calculateElectricPotential,
  stepChargeInField,
  type MovingCharge,
  calculateElectricField,
  calculateElectricFieldFromCharge,
  calculateForceOnCharge,
  solveHangingSeparation,
  type PointCharge,
} from "./electrostatics";
export {
  calculateClassicalExtractionEnergy,
  calculateCyclotronFrequencyHz,
  calculateLorentzFactor,
  calculateRadiusForEnergy,
  calculateRelativisticExtractionEnergy,
  calculateResonantField,
  joulesToMegaelectronvolts,
} from "./accelerator";
export {
  COPPER_RESISTIVITY,
  IRON_SATURATION_TESLA,
  calculateCoilResistance,
  calculateHeatingPower,
  calculateMagneticPullForce,
  calculateSolenoidField,
} from "./electromagnet";
export {
  calculateEmfAtTime,
  calculateGeneratorOutput,
  calculatePeakEmf,
  type GeneratorDesign,
  type GeneratorOutput,
} from "./induction";
export {
  EARTH_FIELD_TESLA,
  calculateLongSolenoidField,
  calculateWireDistanceForField,
  calculateWireField,
} from "./fieldSources";
export { wireCity, type CityReading, type StreetReading } from "./streetLights";
export {
  calculateCoaxialDipoleEnergy, calculateCoaxialDipoleForce, calculateTrackMagnetEnergy, calculateTrackMagnetForce, type TrackMagnetMode,
} from "./magnetForce";
export {
  calculateApplianceResistance, calculateDynamoCurrent, calculateDynamoDecayRate, calculateDynamoVoltage, calculateLoadEnergy,
  calculateParallelLoad, pedalStroke, stepDynamo, type DynamoSpecification,
} from "./dynamo";
