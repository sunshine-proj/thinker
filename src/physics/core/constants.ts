/*
 * Measured constants are CODATA 2022 recommended values (NIST, May 2024); the
 * speed of light, elementary charge, Planck and Boltzmann constants and the
 * Avogadro constant are exact by the 2019 SI definition. Keep every value on
 * one release so derived quantities stay consistent.
 */
export const CODATA_RELEASE = "CODATA 2022";

/** Exact SI-defined speed of light, in meters per second. */
export const SPEED_OF_LIGHT = 299_792_458;
/** Standard gravitational acceleration, in meters per second squared. */
export const STANDARD_GRAVITY = 9.80665;
/** Newtonian gravitational constant, in cubic meters per kilogram per second squared. */
export const GRAVITATIONAL_CONSTANT = 6.6743e-11;
/** Positive elementary charge magnitude, in coulombs. */
export const ELEMENTARY_CHARGE = 1.602176634e-19;
/** Electron charge, in coulombs. */
export const ELECTRON_CHARGE = -ELEMENTARY_CHARGE;
/** Electron rest mass, in kilograms. */
export const ELECTRON_MASS = 9.1093837139e-31;
/** Muon mass, kg (CODATA 2022). */
export const MUON_MASS = 1.883531627e-28;
/** Proton rest mass, in kilograms. */
export const PROTON_MASS = 1.67262192595e-27;
/** Boltzmann constant, in joules per kelvin. */
export const BOLTZMANN_CONSTANT = 1.380649e-23;
/** Planck constant, in joule-seconds. */
export const PLANCK_CONSTANT = 6.62607015e-34;

/** Vacuum permittivity ε₀, in farads per meter. */
export const VACUUM_PERMITTIVITY = 8.8541878188e-12;
/** Coulomb constant k = 1 / (4π ε₀), in N·m²/C². */
export const COULOMB_CONSTANT = 1 / (4 * Math.PI * VACUUM_PERMITTIVITY);

/** Specific heat capacity of liquid water near room temperature, J/(kg·K). */
export const SPECIFIC_HEAT_WATER = 4186;
/** Specific heat capacity of ice near 0 °C, J/(kg·K). */
export const SPECIFIC_HEAT_ICE = 2090;
/** Latent heat of fusion of water, J/kg. */
export const LATENT_HEAT_FUSION_WATER = 3.34e5;
/** Latent heat of vaporization of water at 100 °C, J/kg. */
export const LATENT_HEAT_VAPORIZATION_WATER = 2.257e6;
/** Molar mass of water, kg/mol. */
export const WATER_MOLAR_MASS = 0.01801528;
/** Mean gravitational parameter GM of Earth, m³/s². */
export const EARTH_GRAVITATIONAL_PARAMETER = 3.986004418e14;
/** Mean radius of Earth, m. */
export const EARTH_MEAN_RADIUS = 6.371e6;
/** Surface gravity of the Moon, m/s². */
export const LUNAR_GRAVITY = 1.62;
/** Surface gravity of Mars at its equator, m/s² (NASA fact sheet). */
export const MARS_GRAVITY = 3.71;
/** Surface gravity of the asteroid 4 Vesta, m/s² (Dawn mission, mean value). */
export const VESTA_GRAVITY = 0.25;

/** Mass of Earth, kg. */
export const EARTH_MASS = 5.9722e24;
/** Gravitational parameter GM of the Sun, m³/s². */
export const SUN_GRAVITATIONAL_PARAMETER = 1.32712440018e20;
/** Astronomical unit (mean Earth–Sun distance), m. */
export const ASTRONOMICAL_UNIT = 1.495978707e11;
/** Julian year, s. */
export const JULIAN_YEAR = 365.25 * 86400;
/** Gravitational parameter GM of the Moon, m³/s². */
export const MOON_GRAVITATIONAL_PARAMETER = 4.9028e12;
/** Mean radius of the Moon, m. */
export const MOON_MEAN_RADIUS = 1.7374e6;
/** Molar gas constant R, J/(mol·K). */
export const MOLAR_GAS_CONSTANT = 8.314462618;
/** Mean molar mass of dry air, kg/mol. */
export const AIR_MOLAR_MASS = 0.0289647;
/** Adiabatic index of air (diatomic gas). */
export const AIR_ADIABATIC_INDEX = 1.4;

/** Neutron mass, kg. */
export const NEUTRON_MASS = 1.67492750056e-27;
/** Avogadro constant, 1/mol. */
export const AVOGADRO_CONSTANT = 6.02214076e23;
/** Density of fresh water near 4 °C, kg/m³. */
export const FRESH_WATER_DENSITY = 1000;
/** Refractive index of fresh water for yellow light (sodium D line, 589 nm) near 20 °C. */
export const WATER_REFRACTIVE_INDEX = 1.333;
/** Typical density of seawater, kg/m³. */
export const SEAWATER_DENSITY = 1025;
/** Standard atmospheric pressure, Pa. */
export const ATMOSPHERIC_PRESSURE = 101325;

/** Atomic mass unit, kg. */
export const ATOMIC_MASS_UNIT = 1.66053906892e-27;
/** Energy equivalent of one atomic mass unit, MeV. */
export const ATOMIC_MASS_UNIT_MEV = 931.49410372;
/** Density of dry air at sea level and 15 °C, kg/m³. */
export const AIR_DENSITY = 1.225;
/** Density of concrete, kg/m³. */
export const CONCRETE_DENSITY = 2400;
/** Density of steel, kg/m³. */
export const STEEL_DENSITY = 7850;

/** Stefan–Boltzmann constant σ, W/(m²·K⁴). */
export const STEFAN_BOLTZMANN_CONSTANT = 5.670374419e-8;

/** Vacuum permeability μ₀, in henries per meter. */
export const VACUUM_PERMEABILITY = 1.25663706127e-6;
/** Rydberg energy R∞hc (hydrogen ground-state binding energy for an infinitely heavy nucleus), eV. */
export const RYDBERG_ENERGY_EV = 13.605693122990;
/** Bohr radius a₀, m. */
export const BOHR_RADIUS = 5.29177210544e-11;
/** Muon mean lifetime at rest, s (Particle Data Group). */
export const MUON_MEAN_LIFETIME = 2.1969811e-6;
/** Earth's sidereal rotation period, s. */
export const EARTH_SIDEREAL_DAY = 86_164.0905;
/** Mean Earth–Moon distance (centre to centre), m. */
export const EARTH_MOON_DISTANCE = 3.844e8;
/** Molar mass of helium-4, kg/mol. */
export const HELIUM_MOLAR_MASS = 4.002602e-3;
/** Wien's displacement constant b, m·K. */
export const WIEN_DISPLACEMENT_CONSTANT = 2.897771955e-3;
/** IAU nominal solar luminosity, W. */
export const SOLAR_LUMINOSITY = 3.828e26;
/** IAU nominal solar radius, m. */
export const SOLAR_RADIUS = 6.957e8;
/** IAU nominal solar effective temperature, K. */
export const SOLAR_EFFECTIVE_TEMPERATURE = 5772;
/** Electron-volt in joules. */
export const ELECTRON_VOLT = ELEMENTARY_CHARGE;

export const PHYSICAL_CONSTANTS = Object.freeze({
  speedOfLight: SPEED_OF_LIGHT,
  standardGravity: STANDARD_GRAVITY,
  gravitationalConstant: GRAVITATIONAL_CONSTANT,
  elementaryCharge: ELEMENTARY_CHARGE,
  electronCharge: ELECTRON_CHARGE,
  electronMass: ELECTRON_MASS,
  protonMass: PROTON_MASS,
  boltzmannConstant: BOLTZMANN_CONSTANT,
  planckConstant: PLANCK_CONSTANT,
  vacuumPermittivity: VACUUM_PERMITTIVITY,
  coulombConstant: COULOMB_CONSTANT,
});
