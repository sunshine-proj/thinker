/**
 * Topics without a Games arcade game (ROADMAP 10.12), and the games that teach them instead.
 *
 * This is a deliberate list: a test checks that it names exactly the PRD topics that no arcade game is tagged
 * with, so adding an arcade game for one of them (or dropping a topic from a game) means updating this file.
 * The reasons are written for the children who meet them in the Games hub.
 */
export interface ArcadeGap {
  readonly topicId: string;
  /** Why there is no arcade game, in one or two plain sentences. */
  readonly reason: string;
  /** Catalog ids of the classic or playground games that teach the topic. */
  readonly games: readonly string[];
}

export const ARCADE_GAPS: readonly ArcadeGap[] = Object.freeze([
  {
    topicId: "thermal-expansion",
    reason: "Things only grow by millimetres when they warm up, so an action game would have to fake it. Railway Gap Engineer shows the real sizes.",
    games: ["railway-gap-engineer"],
  },
  { topicId: "doppler-effect", reason: "Doppler Chase already turns it into a game in Physics Worlds, so a copy in the arcade would teach nothing new.", games: ["doppler-chase"] },
  {
    topicId: "optical-interference",
    reason: "Soap Bubble Colours shows how light waves add up in a thin film. Double-Slit Paintball shows the same adding-up of waves, but with electrons.",
    games: ["soap-bubble-colours"],
  },
  { topicId: "household-physics", reason: "Kitchen Scientist covers the physics around the house. The new everyday games went to sport, transport, sensors and building.", games: ["kitchen-scientist"] },
]);

export const findArcadeGap = (topicId: string): ArcadeGap | undefined => ARCADE_GAPS.find((gap) => gap.topicId === topicId);
