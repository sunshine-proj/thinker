import type { LabDefinition } from "../labTypes";
import { diffractionLab, particleAcceleratorLab, thinFilmLab, visionLab } from "./fieldLabs";
import { heatEngineLab, heatPumpLab, kitchenHeatLab, thermalExpansionLab } from "./heatLabs";
import { motionGraphsLab, workPowerLab } from "./mechanicsLabs";
import { halfLifeLab, photoelectricEffectLab, relativityLab, tunnellingLab } from "./modernLabs";
import { damLab, soundSynthesisLab, spectrumLab, stringWaveLab } from "./waveAndFluidLabs";

/** Experiments that replaced calculation-centred games (ROADMAP task 279, docs/GAME_INVENTORY.md "Convert"). */
export const CONVERTED_LABS: readonly LabDefinition[] = Object.freeze([
  motionGraphsLab, workPowerLab, particleAcceleratorLab, visionLab, thinFilmLab, diffractionLab, heatPumpLab, heatEngineLab, thermalExpansionLab,
  kitchenHeatLab, relativityLab, photoelectricEffectLab, halfLifeLab, tunnellingLab, spectrumLab, stringWaveLab, soundSynthesisLab, damLab,
]);
