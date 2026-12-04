import { lazy } from "react";
import { createBrowserRouter, Navigate, Outlet, useParams, useSearchParams } from "react-router-dom";
import { AppShell } from "../components/layout/AppShell";
import { HomePage } from "../features/home/HomePage";
import { NotFoundPage } from "./NotFoundPage";
import { retiredWorldLinks } from "../game-engine/progression/migration";

const ExperimentsIndexPage = lazy(() => import("../features/experiments/ExperimentsIndexPage").then((module) => ({ default: module.ExperimentsIndexPage })));
const PhysicsWorldsPage = lazy(() => import("../features/physics-worlds/PhysicsWorldsPage").then((module) => ({ default: module.PhysicsWorldsPage })));
const ProfilePage = lazy(() => import("../features/profile/ProfilePage").then((module) => ({ default: module.ProfilePage })));
// Pages are loaded on demand so the first visit downloads only the shell and the page being opened.
const ElectronTrajectoryLabPage = lazy(() => import("../features/experiments/ElectronTrajectoryLabPage").then((module) => ({ default: module.ElectronTrajectoryLabPage })));
const AchievementsPage = lazy(() => import("../features/achievements/AchievementsPage").then((module) => ({ default: module.AchievementsPage })));
const ChallengesPage = lazy(() => import("../features/challenges/ChallengesPage").then((module) => ({ default: module.ChallengesPage })));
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
        path: "worlds/fluids/honey-drop-race",
        element: <HoneyDropRacePage />,
      },
      {
        path: "worlds/nuclear/reactor-operator",
        element: <ReactorOperatorPage />,
      },
      // Games merged into another game or turned into experiments (ROADMAP tasks 278, 279): old links lead on.
      ...retiredWorldLinks().map(([path, to]) => ({ path, element: <Navigate replace to={to} /> })),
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
