import { circuitRig } from "../../../game-engine/play3d/three/mechanics";
import { createPlaneView, type Kit } from "../../../game-engine/play3d/three/plane";
import { planToStage } from "../../../game-engine/play3d/stageRules";
import type { ViewOptions } from "../../../game-engine/play3d/types";
import { socketPoints } from "../../../game-engine/play3d/mechanics/circuit";
import { remaining } from "../../../game-engine/play3d/mechanics/build";
import { specOf, traySpot, type BuilderState } from "./rules";

function buildScene(kit: Kit, level: number) {
  kit.field("#cfa87a");
  const spec = specOf(level);
  const rig = circuitRig(kit, spec);
  const build = { slots: [], parts: spec.parts, reach: 0 };
  const sockets = socketPoints(spec).map((point) => {
    const at = planToStage("floor", point);
    const note = kit.label("", 15);
    note.at(at.x, at.y + 44, 30);
    return note;
  });
  const tray = spec.parts.map((part, i) => {
    const spot = traySpot(spec.parts.length, i);
    kit.place(kit.box(part.colour, 56, 30, 16), spot.x, spot.y - 6, 8);
    const label = kit.label("", 17);
    label.at(spot.x, spot.y + 24, 30);
    const chosen = kit.ring(kit.flat("#1d2440"), 42, 3);
    kit.place(chosen, spot.x, spot.y - 6, 4);
    return { part, label, chosen };
  });

  return ({ current: state }: { current: BuilderState }) => {
    const judged = state.judged;
    rig(state.build, judged?.reading ?? null);
    sockets.forEach((note, i) => {
      const flow = judged?.reading.sockets[i];
      note.set(judged?.hot.includes(i) ? `Overheated! ${flow!.watts.toFixed(2)} W` : flow && flow.watts > 0 ? `${flow.volts.toFixed(1)} V · ${flow.watts.toFixed(2)} W` : "");
    });
    tray.forEach(({ part, label, chosen }, i) => {
      label.set(`${part.label} × ${remaining(build, state.build, part.id)}`);
      chosen.visible = state.build.part === i;
    });
  };
}

export const createBuilderView = (options: ViewOptions) => createPlaneView<BuilderState>(options, { plane: "floor", theme: "lab", build: buildScene, events: (state) => state.events });
