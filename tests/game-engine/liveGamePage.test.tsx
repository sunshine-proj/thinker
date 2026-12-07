import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { LiveGamePage } from "../../src/game-engine/live/LiveGamePage";
import { basketballLive } from "../fixtures/basketballLive";

const renderLive = () => render(<MemoryRouter><LiveGamePage definition={basketballLive} /></MemoryRouter>);

describe("live game page", () => {
  it("renders levels and controls", async () => {
    renderLive();
    expect(await screen.findByRole("heading", { level: 1, name: "Basketball Challenge Live" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /^2\. / }));
    expect(screen.getByText(/Ready\. Press Start/)).toBeTruthy();
  });

  it("updates live sliders", async () => {
    renderLive();
    const [slider] = await screen.findAllByRole("slider");
    fireEvent.change(slider!, { target: { value: slider!.getAttribute("max") } });
    expect((slider as HTMLInputElement).value).toBe(slider!.getAttribute("max"));
  });
});
