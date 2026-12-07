import { createRandom, emitParticles, stepParticles, type Particle } from "../../../game-engine/arcade/art/motion";
import type { ArcadeRules } from "../../../game-engine/arcade/arcadeTypes";
import { CASE_TRIES, addSound, caseStars, caseVerdict, createCase, stepCase, type CaseState } from "../../../game-engine/play3d/tuneCase";
import type { SoundEffect } from "../../../services/audio/arcadeAudio";
import { FURNACES, furnaceOf } from "./furnace";

/**
 * Star Furnace (ROADMAP task 313). Drag the core hotter or colder and ignite it. Fusion starts only because protons
 * tunnel through the barrier between them, so the rate climbs very steeply with temperature (src/physics/nuclear).
 */
export const STAGE_CORE = Object.freeze({ x: 480, y: 290 });

export interface FurnaceState {
  readonly lab: CaseState;
  /** Seconds since the last test, for the picture. */
  readonly since: number;
  readonly fx: readonly Particle[];
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

export const starFurnace: ArcadeRules<FurnaceState> = {
  id: "star-furnace",
  title: "Star Furnace",
  worldId: "nuclear",
  host: "nova",
  theme: "night",
  music: "night",
  howToPlay: "Drag up or across to make the core hotter (arrow keys: Left and Right finely, Up and Down faster), then press Ignite! (Space or Enter). The last three levels fire, heat and burn deuterium–tritium fuel the same way.",
  levels: FURNACES.map((entry) => ({ id: entry.id, title: entry.title, goal: entry.goal })),
  actions: [
    { id: "less", label: "Cooler", keys: ["ArrowLeft", "a", "A"], hold: true },
    { id: "more", label: "Hotter", keys: ["ArrowRight", "d", "D"], hold: true },
    { id: "down", label: "Much cooler", keys: ["ArrowDown"], hold: true },
    { id: "up", label: "Much hotter", keys: ["ArrowUp"], hold: true },
    { id: "ignite", label: "Ignite!", keys: [" ", "Enter"], touchButton: true },
  ],
  timing: { fixedTimeStepSeconds: 1 / 60 },
  create: (level) => ({ lab: createCase(furnaceOf(level)), since: 0, fx: [], events: [] }),
  step(state, input, dt, level) {
    const entry = furnaceOf(level);
    const { next, tested } = stepCase(entry, state.lab, input, dt, "ignite");
    let { events, fx } = state;
    if (tested) {
      const ok = next.judged!.ok;
      events = addSound(events, ok ? "win" : "lose");
      fx = emitParticles(fx, { x: STAGE_CORE.x, y: STAGE_CORE.y, count: ok ? 30 : 8, speed: ok ? 260 : 80, spread: Math.PI * 2, life: 1, size: 6, colours: [entry.colour, "#ffffff"], shape: "spark" }, createRandom(next.shots * 7919 + level));
    }
    return { lab: next, since: tested ? 0 : state.since + dt, fx: stepParticles(fx, dt, 0, 1), events };
  },
  verdict: (state, level) => caseVerdict(furnaceOf(level), state.lab),
  stars: (state) => caseStars(state.lab),
  hud: (state) => ({ lives: CASE_TRIES - state.lab.shots, maxLives: CASE_TRIES }),
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const entry = furnaceOf(level);
    return `${entry.goal} Set to ${entry.text(state.lab.tune.values.value)}. ${CASE_TRIES - state.lab.shots} tries left.`;
  },
  science: {
    idea: "Two nuclei are both positive, so they push each other away: there is an energy wall between them. In the Sun's core the protons have hundreds of times too little energy to get over it, yet now and then one slips through by quantum tunnelling. Hotter protons tunnel far more often, so the fusion rate climbs very steeply with temperature.",
    formula: "rate ∝ τ² e^(−τ), τ = 3 (E_G / 4kT)^⅓.  Barrier U = 1.44 MeV·fm Z₁Z₂ / r.  Energy kT; E = Q × number of reactions.",
    explain: (state, level) => furnaceOf(level).explain(state.lab.tune.values.value),
    assumptions: "The stars fuse hydrogen by the proton–proton reaction only, with the same density and amount of hydrogen, so only the temperature changes their rate (Gamow tunnelling factor, E_G ≈ 490 keV, Sun's core at 15.7 million K). The barrier level treats the nuclei as touching spheres thrown head-on, without tunnelling.",
  },
};
