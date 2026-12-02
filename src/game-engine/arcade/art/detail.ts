import type { DetailLevel } from "../frameMonitor";

/**
 * The art kit's detail level, set by the arcade shell when its frame monitor finds the device slow
 * (ROADMAP task 216). Low detail keeps everything a game needs to be played and understood, and leaves out
 * decoration: fewer stars, no light rays or bubbles under water, coarser hills and at most
 * `LOW_DETAIL_PARTICLES` particles, drawn as plain dots. Only one arcade game runs at a time, so one
 * setting for the page is enough.
 */
let current: DetailLevel = "full";

export const LOW_DETAIL_PARTICLES = 24;

export const artDetail = (): DetailLevel => current;

export function setArtDetail(level: DetailLevel): void {
  current = level;
}
