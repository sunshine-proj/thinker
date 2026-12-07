import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BicyclePhysicsPage } from "../../src/features/games/bicycle-physics/BicyclePhysicsPage";
import { useProgressStore } from "../../src/store/progressStore";

/** Lets the page finish checking for a saved game before the learner interacts. */
async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

describe("resuming an unfinished game", () => {
  it("offers to resume a Bicycle Physics game with the saved round", async () => {
    const first = render(<BicyclePhysicsPage />);
    await settle();
    fireEvent.click(screen.getByRole("button", { name: "Start game" }));
    fireEvent.change(screen.getByRole("spinbutton", { name: /prediction/i }), { target: { value: "22" } });
    fireEvent.change(screen.getByRole("slider", { name: /Rear sprocket teeth/ }), { target: { value: "22" } });
    fireEvent.click(screen.getByRole("button", { name: "Start riding" }));
    fireEvent.click(screen.getByRole("button", { name: "Next stage" }));
    first.unmount();

    await waitFor(async () => {
      expect(await useProgressStore.getState().loadSession("bicycle-physics")).not.toBeNull();
    });

    render(<BicyclePhysicsPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Resume saved game" }));

    expect(screen.getByText("Up the hill")).toBeTruthy();
    expect(screen.getByText("Game paused. Resume when you are ready to continue.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Resume saved game" })).toBeNull();
    expect(screen.getByText(/1 \/ 3 stages/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Resume game" }));
    expect(screen.getByText("Playing")).toBeTruthy();
  });

  it("starts fresh and forgets the saved game", async () => {
    const first = render(<BicyclePhysicsPage />);
    await settle();
    fireEvent.click(screen.getByRole("button", { name: "Start game" }));
    first.unmount();
    await waitFor(async () => {
      expect(await useProgressStore.getState().loadSession("bicycle-physics")).not.toBeNull();
    });

    render(<BicyclePhysicsPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Start fresh" }));

    await waitFor(async () => {
      expect(await useProgressStore.getState().loadSession("bicycle-physics")).toBeNull();
    });
    expect(screen.getByRole("button", { name: "Start game" })).toBeTruthy();
  });

  it("ignores a corrupt save instead of crashing", async () => {
    await useProgressStore.getState().saveSession("bicycle-physics", {
      roundIndex: 99,
      status: "playing",
    });

    render(<BicyclePhysicsPage />);

    await waitFor(async () => {
      expect(await useProgressStore.getState().loadSession("bicycle-physics")).toBeNull();
    });
    expect(screen.queryByRole("button", { name: "Resume saved game" })).toBeNull();
    expect(screen.getByRole("button", { name: "Start game" })).toBeTruthy();
  });

  it("does not keep a finished game as resumable", async () => {
    const first = render(<BicyclePhysicsPage />);
    await settle();
    fireEvent.click(screen.getByRole("button", { name: "Start game" }));
    fireEvent.click(screen.getByRole("button", { name: "Restart" }));
    first.unmount();

    await waitFor(async () => {
      expect(await useProgressStore.getState().loadSession("bicycle-physics")).toBeNull();
    });
  });
});
