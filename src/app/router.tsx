import { lazy } from "react";
import { createBrowserRouter, Navigate, Outlet, useParams, useSearchParams } from "react-router-dom";
import { AppShell } from "../components/layout/AppShell";
import { HomePage } from "../features/home/HomePage";
import { NotFoundPage } from "./NotFoundPage";
import { CONVERTED_GAMES, MERGED_WORLD_LINKS } from "../game-engine/progression/mergedGames";

const ExperimentsIndexPage = lazy(() => import("../features/experiments/ExperimentsIndexPage").then((module) => ({ default: module.ExperimentsIndexPage })));
const PhysicsWorldsPage = lazy(() => import("../features/physics-worlds/PhysicsWorldsPage").then((module) => ({ default: module.PhysicsWorldsPage })));
const ProfilePage = lazy(() => import("../features/profile/ProfilePage").then((module) => ({ default: module.ProfilePage })));
// Pages are loaded on demand so the first visit downloads only the shell and the page being opened.
const ElectronTrajectoryLabPage = lazy(() => import("../features/experiments/ElectronTrajectoryLabPage").then((module) => ({ default: module.ElectronTrajectoryLabPage })));
const ProjectileMasterPage = lazy(() => import("../features/games/projectile-master/ProjectileMasterPage").then((module) => ({ default: module.ProjectileMasterPage })));
const BalanceChallengePage = lazy(() => import("../features/games/balance-challenge/BalanceChallengePage").then((module) => ({ default: module.BalanceChallengePage })));
const CircuitBuilderPage = lazy(() => import("../features/games/circuit-builder/CircuitBuilderPage").then((module) => ({ default: module.CircuitBuilderPage })));
const AchievementsPage = lazy(() => import("../features/achievements/AchievementsPage").then((module) => ({ default: module.AchievementsPage })));
const ChallengesPage = lazy(() => import("../features/challenges/ChallengesPage").then((module) => ({ default: module.ChallengesPage })));
const BridgeBuilderPage = lazy(() => import("../features/games/bridge-builder/BridgeBuilderPage").then((module) => ({ default: module.BridgeBuilderPage })));
const ElectricDetectivePage = lazy(() => import("../features/games/electric-detective/ElectricDetectivePage").then((module) => ({ default: module.ElectricDetectivePage })));
const LaserMazePage = lazy(() => import("../features/games/laser-maze/LaserMazePage").then((module) => ({ default: module.LaserMazePage })));
const IceMeltingPage = lazy(() => import("../features/games/ice-melting/IceMeltingPage").then((module) => ({ default: module.IceMeltingPage })));
const TemperatureControlPage = lazy(() => import("../features/games/temperature-control/TemperatureControlPage").then((module) => ({ default: module.TemperatureControlPage })));
const OrbitSimulatorPage = lazy(() => import("../features/games/orbit-simulator/OrbitSimulatorPage").then((module) => ({ default: module.OrbitSimulatorPage })));
const RollerCoasterPage = lazy(() => import("../features/games/roller-coaster/RollerCoasterPage").then((module) => ({ default: module.RollerCoasterPage })));
const PowerPlantPage = lazy(() => import("../features/games/power-plant/PowerPlantPage").then((module) => ({ default: module.PowerPlantPage })));
const MaterialDetectivePage = lazy(() => import("../features/games/material-detective/MaterialDetectivePage").then((module) => ({ default: module.MaterialDetectivePage })));
const SolarCookerPage = lazy(() => import("../features/games/solar-cooker/SolarCookerPage").then((module) => ({ default: module.SolarCookerPage })));
const RainbowCreatorPage = lazy(() => import("../features/games/rainbow-creator/RainbowCreatorPage").then((module) => ({ default: module.RainbowCreatorPage })));
const MicroscopeBuilderPage = lazy(() => import("../features/games/microscope-builder/MicroscopeBuilderPage").then((module) => ({ default: module.MicroscopeBuilderPage })));
const VirtualGuitarPage = lazy(() => import("../features/games/virtual-guitar/VirtualGuitarPage").then((module) => ({ default: module.VirtualGuitarPage })));
const EchoExplorerPage = lazy(() => import("../features/games/echo-explorer/EchoExplorerPage").then((module) => ({ default: module.EchoExplorerPage })));
const PlanetDesignerPage = lazy(() => import("../features/games/planet-designer/PlanetDesignerPage").then((module) => ({ default: module.PlanetDesignerPage })));
const SolarSystemBuilderPage = lazy(() => import("../features/games/solar-system-builder/SolarSystemBuilderPage").then((module) => ({ default: module.SolarSystemBuilderPage })));
const BlackHoleExplorerPage = lazy(() => import("../features/games/black-hole-explorer/BlackHoleExplorerPage").then((module) => ({ default: module.BlackHoleExplorerPage })));
const AtomBuilderPage = lazy(() => import("../features/games/atom-builder/AtomBuilderPage").then((module) => ({ default: module.AtomBuilderPage })));
const ParticleDetectivePage = lazy(() => import("../features/games/particle-detective/ParticleDetectivePage").then((module) => ({ default: module.ParticleDetectivePage })));
const WaveOrParticlePage = lazy(() => import("../features/games/wave-or-particle/WaveOrParticlePage").then((module) => ({ default: module.WaveOrParticlePage })));
const QuantumPuzzlePage = lazy(() => import("../features/games/quantum-puzzle/QuantumPuzzlePage").then((module) => ({ default: module.QuantumPuzzlePage })));
const ShipDesignerPage = lazy(() => import("../features/games/ship-designer/ShipDesignerPage").then((module) => ({ default: module.ShipDesignerPage })));
const WaterPressurePage = lazy(() => import("../features/games/water-pressure/WaterPressurePage").then((module) => ({ default: module.WaterPressurePage })));
const FlightSimulatorPage = lazy(() => import("../features/games/flight-simulator/FlightSimulatorPage").then((module) => ({ default: module.FlightSimulatorPage })));
const PipePuzzlePage = lazy(() => import("../features/games/pipe-puzzle/PipePuzzlePage").then((module) => ({ default: module.PipePuzzlePage })));
const FloatingChallengePage = lazy(() => import("../features/games/floating-challenge/FloatingChallengePage").then((module) => ({ default: module.FloatingChallengePage })));
const NuclearPuzzlePage = lazy(() => import("../features/games/nuclear-puzzle/NuclearPuzzlePage").then((module) => ({ default: module.NuclearPuzzlePage })));
const HalfLifeChallengePage = lazy(() => import("../features/games/half-life-challenge/HalfLifeChallengePage").then((module) => ({ default: module.HalfLifeChallengePage })));
const FusionSimulatorPage = lazy(() => import("../features/games/fusion-simulator/FusionSimulatorPage").then((module) => ({ default: module.FusionSimulatorPage })));
const EnergyDetectivePage = lazy(() => import("../features/games/energy-detective/EnergyDetectivePage").then((module) => ({ default: module.EnergyDetectivePage })));
const IsotopeExplorerPage = lazy(() => import("../features/games/isotope-explorer/IsotopeExplorerPage").then((module) => ({ default: module.IsotopeExplorerPage })));
const BicyclePhysicsPage = lazy(() => import("../features/games/bicycle-physics/BicyclePhysicsPage").then((module) => ({ default: module.BicyclePhysicsPage })));
const BasketballChallengePage = lazy(() => import("../features/games/basketball-challenge/BasketballChallengePage").then((module) => ({ default: module.BasketballChallengePage })));
const TennisPhysicsPage = lazy(() => import("../features/games/tennis-physics/TennisPhysicsPage").then((module) => ({ default: module.TennisPhysicsPage })));
const CarSafetyEngineerPage = lazy(() => import("../features/games/car-safety-engineer/CarSafetyEngineerPage").then((module) => ({ default: module.CarSafetyEngineerPage })));
const SmartphoneDetectivePage = lazy(() => import("../features/games/smartphone-detective/SmartphoneDetectivePage").then((module) => ({ default: module.SmartphoneDetectivePage })));
const AmusementParkPhysicsPage = lazy(() => import("../features/games/amusement-park-physics/AmusementParkPhysicsPage").then((module) => ({ default: module.AmusementParkPhysicsPage })));
const MirrorIllusionsPage = lazy(() => import("../features/games/mirror-illusions/MirrorIllusionsPage").then((module) => ({ default: module.MirrorIllusionsPage })));
const IcePuckPilotPage = lazy(() => import("../features/games/ice-puck-pilot/IcePuckPilotPage").then((module) => ({ default: module.IcePuckPilotPage })));
const SledSlopePage = lazy(() => import("../features/games/sled-slope/SledSlopePage").then((module) => ({ default: module.SledSlopePage })));
const CartColliderPage = lazy(() => import("../features/games/cart-collider/CartColliderPage").then((module) => ({ default: module.CartColliderPage })));
const RollingRacePage = lazy(() => import("../features/games/rolling-race/RollingRacePage").then((module) => ({ default: module.RollingRacePage })));
const EntropyShufflePage = lazy(() => import("../features/games/entropy-shuffle/EntropyShufflePage").then((module) => ({ default: module.EntropyShufflePage })));
const ResonanceSwingPage = lazy(() => import("../features/games/resonance-swing/ResonanceSwingPage").then((module) => ({ default: module.ResonanceSwingPage })));
const DopplerChasePage = lazy(() => import("../features/games/doppler-chase/DopplerChasePage").then((module) => ({ default: module.DopplerChasePage })));
const StarClassifierPage = lazy(() => import("../features/games/star-classifier/StarClassifierPage").then((module) => ({ default: module.StarClassifierPage })));
const HoneyDropRacePage = lazy(() => import("../features/games/honey-drop-race/HoneyDropRacePage").then((module) => ({ default: module.HoneyDropRacePage })));
const ReactorOperatorPage = lazy(() => import("../features/games/reactor-operator/ReactorOperatorPage").then((module) => ({ default: module.ReactorOperatorPage })));
const LiveGameRoute = lazy(() => import("../features/live-games/LiveGameRoute").then((module) => ({ default: module.LiveGameRoute })));
const ThoughtExperimentsPage = lazy(() => import("../features/thought-experiments/ThoughtExperimentsPage").then((module) => ({ default: module.ThoughtExperimentsPage })));
const ThoughtExperimentRoute = lazy(() => import("../features/thought-experiments/ThoughtExperimentRoute").then((module) => ({ default: module.ThoughtExperimentRoute })));
const GamesHubPage = lazy(() => import("../features/arcade/GamesHubPage").then((module) => ({ default: module.GamesHubPage })));
const ArcadeGameRoute = lazy(() => import("../features/arcade-games/ArcadeGameRoute").then((module) => ({ default: module.ArcadeGameRoute })));
const KnowledgeBasePage = lazy(() => import("../features/knowledge-base/KnowledgeBasePage").then((module) => ({ default: module.KnowledgeBasePage })));
const KnowledgeEntryPage = lazy(() => import("../features/knowledge-base/KnowledgeEntryPage").then((module) => ({ default: module.KnowledgeEntryPage })));
const LabRoute = lazy(() => import("../features/experiments/labs/LabRoute").then((module) => ({ default: module.LabRoute })));

function ElectronTrajectoryLabRoute() {
  const [searchParams] = useSearchParams();
  return (
    <ElectronTrajectoryLabPage
      savedExperimentId={searchParams.get("saved") ?? undefined}
    />
  );
}

/** A playground game's old world address: it now lives in the Games arcade. */
function MovedGame() {
  const { gameId = "" } = useParams();
  return <Navigate replace to={`/games/${gameId}`} />;
}

export const router = createBrowserRouter([
  {
    element: <AppShell />,
    children: [
      { index: true, element: <HomePage /> },
      { path: "games", element: <GamesHubPage /> },
      { path: "games/:gameId", element: <ArcadeGameRoute /> },
      { path: "worlds", element: <PhysicsWorldsPage /> },
      {
        path: "worlds/mechanics/projectile-master",
        element: <ProjectileMasterPage />,
      },
      {
        path: "worlds/mechanics/balance-challenge",
        element: <BalanceChallengePage />,
      },
      {
        path: "worlds/mechanics/bridge-builder",
        element: <BridgeBuilderPage />,
      },
      {
        path: "worlds/electromagnetism/circuit-builder",
        element: <CircuitBuilderPage />,
      },
      {
        path: "worlds/electromagnetism/electric-detective",
        element: <ElectricDetectivePage />,
      },
      {
        path: "worlds/optics/laser-maze",
        element: <LaserMazePage />,
      },
      {
        path: "worlds/thermodynamics/ice-melting",
        element: <IceMeltingPage />,
      },
      {
        path: "worlds/thermodynamics/temperature-control",
        element: <TemperatureControlPage />,
      },
      {
        path: "worlds/astronomy/orbit-simulator",
        element: <OrbitSimulatorPage />,
      },
      {
        path: "worlds/mechanics/roller-coaster",
        element: <RollerCoasterPage />,
      },
      {
        path: "worlds/electromagnetism/power-plant",
        element: <PowerPlantPage />,
      },
      {
        path: "worlds/thermodynamics/material-detective",
        element: <MaterialDetectivePage />,
      },
      {
        path: "worlds/thermodynamics/solar-cooker",
        element: <SolarCookerPage />,
      },
      {
        path: "worlds/optics/rainbow-creator",
        element: <RainbowCreatorPage />,
      },
      {
        path: "worlds/optics/mirror-illusions",
        element: <MirrorIllusionsPage />,
      },
      {
        path: "worlds/optics/microscope-builder",
        element: <MicroscopeBuilderPage />,
      },
      {
        path: "worlds/waves/virtual-guitar",
        element: <VirtualGuitarPage />,
      },
      {
        path: "worlds/waves/echo-explorer",
        element: <EchoExplorerPage />,
      },
      {
        path: "worlds/astronomy/planet-designer",
        element: <PlanetDesignerPage />,
      },
      {
        path: "worlds/astronomy/solar-system-builder",
        element: <SolarSystemBuilderPage />,
      },
      {
        path: "worlds/astronomy/black-hole-explorer",
        element: <BlackHoleExplorerPage />,
      },
      {
        path: "worlds/modern-physics/atom-builder",
        element: <AtomBuilderPage />,
      },
      {
        path: "worlds/modern-physics/particle-detective",
        element: <ParticleDetectivePage />,
      },
      {
        path: "worlds/modern-physics/wave-or-particle",
        element: <WaveOrParticlePage />,
      },
      {
        path: "worlds/modern-physics/quantum-puzzle",
        element: <QuantumPuzzlePage />,
      },
      {
        path: "worlds/fluids/ship-designer",
        element: <ShipDesignerPage />,
      },
      {
        path: "worlds/fluids/water-pressure",
        element: <WaterPressurePage />,
      },
      {
        path: "worlds/fluids/flight-simulator",
        element: <FlightSimulatorPage />,
      },
      {
        path: "worlds/fluids/pipe-puzzle",
        element: <PipePuzzlePage />,
      },
      {
        path: "worlds/fluids/floating-challenge",
        element: <FloatingChallengePage />,
      },
      {
        path: "worlds/nuclear/nuclear-puzzle",
        element: <NuclearPuzzlePage />,
      },
      {
        path: "worlds/nuclear/half-life-challenge",
        element: <HalfLifeChallengePage />,
      },
      {
        path: "worlds/nuclear/fusion-simulator",
        element: <FusionSimulatorPage />,
      },
      {
        path: "worlds/nuclear/energy-detective",
        element: <EnergyDetectivePage />,
      },
      {
        path: "worlds/nuclear/isotope-explorer",
        element: <IsotopeExplorerPage />,
      },
      {
        path: "worlds/everyday/bicycle-physics",
        element: <BicyclePhysicsPage />,
      },
      {
        path: "worlds/everyday/basketball-challenge",
        element: <BasketballChallengePage />,
      },
      {
        path: "worlds/everyday/tennis-physics",
        element: <TennisPhysicsPage />,
      },
      {
        path: "worlds/everyday/car-safety-engineer",
        element: <CarSafetyEngineerPage />,
      },
      {
        path: "worlds/everyday/smartphone-detective",
        element: <SmartphoneDetectivePage />,
      },
      {
        path: "worlds/everyday/amusement-park-physics",
        element: <AmusementParkPhysicsPage />,
      },
      {
        path: "worlds/mechanics/ice-puck-pilot",
        element: <IcePuckPilotPage />,
      },
      {
        path: "worlds/mechanics/sled-slope",
        element: <SledSlopePage />,
      },
      {
        path: "worlds/mechanics/cart-collider",
        element: <CartColliderPage />,
      },
      {
        path: "worlds/mechanics/rolling-race",
        element: <RollingRacePage />,
      },
      {
        path: "worlds/thermodynamics/entropy-shuffle",
        element: <EntropyShufflePage />,
      },
      {
        path: "worlds/waves/resonance-swing",
        element: <ResonanceSwingPage />,
      },
      {
        path: "worlds/waves/doppler-chase",
        element: <DopplerChasePage />,
      },
      {
        path: "worlds/astronomy/star-classifier",
        element: <StarClassifierPage />,
      },
      {
        path: "worlds/fluids/honey-drop-race",
        element: <HoneyDropRacePage />,
      },
      {
        path: "worlds/nuclear/reactor-operator",
        element: <ReactorOperatorPage />,
      },
      // Games merged into a Version 2 game (ROADMAP task 278): old links lead to the replacement.
      ...MERGED_WORLD_LINKS.map(([path, to]) => ({ path, element: <Navigate replace to={`/games/${to}`} /> })),
      // Games that became experiments (ROADMAP task 279).
      ...Object.entries(CONVERTED_GAMES).map(([id, game]) => ({ path: `worlds/${game.world}/${id}`, element: <Navigate replace to={`/experiments/${game.lab}`} /> })),
      { path: "worlds/:worldId/:gameId/live", element: <LiveGameRoute /> },
      // Phase 9 playground games moved into the arcade (ROADMAP task 213); old links forward to /games/<id>.
      { path: "worlds/:worldId/:gameId", element: <MovedGame /> },
      {
        path: "experiments",
        element: <Outlet />,
        children: [
          { index: true, element: <ExperimentsIndexPage /> },
          { path: "gravity-comparison", element: <LabRoute labId="gravity-comparison" /> },
          { path: "friction", element: <LabRoute labId="friction-surfaces" /> },
          { path: "projectile-motion", element: <LabRoute labId="projectile-motion-lab" /> },
          { path: "magnetic-field", element: <LabRoute labId="magnetic-field-strength" /> },
          { path: "heat-transfer", element: <LabRoute labId="heat-transfer-modes" /> },
          { path: "lens-focal-length", element: <LabRoute labId="lens-focal-length" /> },
          { path: "wave-interference", element: <LabRoute labId="wave-interference-lab" /> },
          { path: "orbital-motion", element: <LabRoute labId="orbital-motion-lab" /> },
          { path: "motion-graphs", element: <LabRoute labId="motion-graphs-lab" /> },
          { path: "work-power", element: <LabRoute labId="work-power-lab" /> },
          { path: "particle-accelerator", element: <LabRoute labId="particle-accelerator-lab" /> },
          { path: "vision", element: <LabRoute labId="vision-lab" /> },
          { path: "thin-film", element: <LabRoute labId="thin-film-lab" /> },
          { path: "diffraction", element: <LabRoute labId="diffraction-lab" /> },
          { path: "heat-pump", element: <LabRoute labId="heat-pump-lab" /> },
          { path: "heat-engine", element: <LabRoute labId="heat-engine-lab" /> },
          { path: "thermal-expansion", element: <LabRoute labId="thermal-expansion-lab" /> },
          { path: "relativity", element: <LabRoute labId="relativity-lab" /> },
          { path: "sound-synthesis", element: <LabRoute labId="sound-synthesis-lab" /> },
          { path: "string-wave", element: <LabRoute labId="string-wave-lab" /> },
          { path: "spectrum", element: <LabRoute labId="spectrum-lab" /> },
          { path: "photoelectric", element: <LabRoute labId="photoelectric-effect-lab" /> },
          { path: "half-life", element: <LabRoute labId="half-life-lab" /> },
          { path: "tunnelling", element: <LabRoute labId="tunnelling-lab" /> },
          { path: "dam", element: <LabRoute labId="dam-lab" /> },
          { path: "kitchen-heat", element: <LabRoute labId="kitchen-heat-lab" /> },
          {
            path: "electron-trajectory",
            element: <ElectronTrajectoryLabRoute />,
          },
        ],
      },
      { path: "challenges", element: <ChallengesPage /> },
      {
        path: "thought-experiments",
        element: <Outlet />,
        children: [
          { index: true, element: <ThoughtExperimentsPage /> },
          { path: ":experimentId", element: <ThoughtExperimentRoute /> },
        ],
      },
      {
        path: "knowledge",
        element: <Outlet />,
        children: [
          { index: true, element: <KnowledgeBasePage /> },
          { path: ":topicId", element: <KnowledgeEntryPage /> },
        ],
      },
      { path: "achievements", element: <AchievementsPage /> },
      { path: "profile", element: <ProfilePage /> },
      { path: "*", element: <NotFoundPage /> },
    ],
  },
]);
