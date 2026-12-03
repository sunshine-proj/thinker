import type { MatchSetup } from "../types";

/** Two sides taking turns (ROADMAP task 241). Side 0 is the learner (or player 1); side 1 the computer or player 2. */
export type Side = 0 | 1;

export const otherSide = (side: Side): Side => (side === 0 ? 1 : 0);

/** What to call a side on screen. */
export function sideName(match: MatchSetup | null, side: Side): string {
  if (match?.opponent === "player") return side === 0 ? "Player 1" : "Player 2";
  return side === 0 ? "You" : "Computer";
}

export const isComputer = (match: MatchSetup | null, side: Side): boolean => side === 1 && match?.opponent !== "player";

/** "Your turn", "Computer's turn", "Player 2's turn". */
export function turnText(match: MatchSetup | null, side: Side): string {
  const name = sideName(match, side);
  return name === "You" ? "Your turn" : `${name}'s turn`;
}
