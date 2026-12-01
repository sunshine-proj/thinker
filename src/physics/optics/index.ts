export {
  calculateCriticalAngleDegrees,
  calculateIncidenceAngleDegrees,
  calculateRefractionAngleDegrees,
  reflect,
  refract,
} from "./rayOptics";
export {
  AIR_INDEX,
  traceRay,
  type BlockElement,
  type MirrorElement,
  type OpticalElement,
  type OpticalScene,
  type TargetDisc,
  type TraceEvent,
  type TraceResult,
} from "./rayTracer";
export {
  calculateBlurDiameter,
  calculateConjugatePositions,
  calculateFocalLength,
  calculateImageDistance,
  calculateMagnification,
} from "./thinLens";
export {
  calculateDeviation,
  calculateMinimumDeviationIncidence,
  calculateRainbowAngle,
  calculateRefractionAngle,
  calculateWaterRefractiveIndex,
} from "./rainbow";
export {
  calculateCorrectionForFarPoint,
  calculateDefocus,
  calculateFarPoint,
  calculateNearPoint,
  calculateObjectVergence,
  type Eye,
} from "./vision";
export { calculateMirrorFocalLength, calculateMirrorImage, calculatePlaneMirrorCoverage } from "./mirrors";
export {
  NEAR_POINT_METERS,
  calculateEyepieceMagnification,
  calculateMicroscopeMagnification,
  calculateObjectiveMagnification,
  calculateResolutionLimit,
  calculateSpecimenDistance,
  calculateUsefulMagnificationLimit,
} from "./microscope";
export {
  calculateReinforcedWavelengths,
  calculateThinnestFilm,
  calculateTwoBeamFactor,
  hasOneInversion,
} from "./thinFilm";
export {
  calculateGratingAngle,
  calculateMinimumPosition,
  calculateSingleSlitIntensity,
  calculateSpacingFromAngle,
  calculateWavelengthFromGrating,
} from "./diffraction";
export { calculateCrownGlassIndex, calculatePrismDeviation } from "./prism";
export { calculateLampDistanceForShadow, calculatePenumbraWidth, calculateShadowSize } from "./shadows";
export { findApparentPosition, type ApparentPosition } from "./apparentDepth";
export {
  CONES,
  CONE_SHAPES,
  EQUAL_ENERGY_WHITE,
  SPECTRUM_WAVELENGTHS,
  addLights,
  applyFilters,
  calculateColourDifference,
  calculateConeSignals,
  coneSensitivity,
  edgeFilter,
  lampSpectrum,
  notchFilter,
  solveLampMix,
  spectrumFrom,
  type Cone,
  type ConeSignals,
  type Spectrum,
  type Transmission,
} from "./colourVision";
export {
  calculateApparentAngle,
  calculateBlurAngle,
  calculateExitPupil,
  calculateEyepieceVergence,
  calculateFocusSeparation,
  calculateObjectiveImageDistance,
  calculateRelativeSurfaceBrightness,
  calculateTelescopeMagnification,
  calculateViewDefocus,
  type ObserverEye,
  type TelescopeSetup,
} from "./telescope";
export {
  calculateImageCountFormula,
  countCopies,
  findMirrorImages,
  isInsideWedge,
  isSeamlessPattern,
  transformByImage,
  type MirrorImage,
  type MirrorPoint,
} from "./kaleidoscope";
