import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { StarRating } from "../../src/game-engine/components/StarRating";

describe("StarRating", () => {
  it("draws one symbol per star for a short game", () => {
    render(<StarRating max={3} stars={2} />);
    expect(screen.getByRole("img", { name: "2 of 3 stars" }).textContent).toBe("★★☆");
  });

  it("counts instead for a long game, so the row fits a phone", () => {
    render(<StarRating label="stars collected" max={54} stars={12} />);
    expect(screen.getByRole("img", { name: "12 of 54 stars collected" }).textContent).toBe("★ 12 / 54");
  });
});
