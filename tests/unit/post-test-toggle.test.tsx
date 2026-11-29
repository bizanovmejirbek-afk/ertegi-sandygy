import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

const a = vi.hoisted(() => ({ setPostTestAction: vi.fn() }));
vi.mock("@/app/mugalim/actions", () => a);

import { PostTestToggle } from "@/components/teacher/PostTestToggle";

beforeEach(() => a.setPostTestAction.mockReset());
afterEach(cleanup);

describe("PostTestToggle", () => {
  it("closed: state text and «Соңғы тестті ашу»; a click opens it", async () => {
    a.setPostTestAction.mockResolvedValue({ open: true });
    render(<PostTestToggle classId="c1" open={false} />);
    expect(screen.getByText("Соңғы тест жабық.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Соңғы тестті ашу" }));
    expect(await screen.findByText("Соңғы тест ашық.")).toBeTruthy();
    expect(a.setPostTestAction).toHaveBeenCalledWith("c1", true);
    expect(screen.getByRole("button", { name: "Соңғы тестті жабу" })).toBeTruthy();
  });

  it("open: «Соңғы тестті жабу»; an error is shown and the state is kept", async () => {
    a.setPostTestAction.mockResolvedValue({ error: "Бұл сынып сізге тиесілі емес." });
    render(<PostTestToggle classId="c1" open />);
    expect(screen.getByText("Соңғы тест ашық.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Соңғы тестті жабу" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Бұл сынып сізге тиесілі емес.");
    expect(a.setPostTestAction).toHaveBeenCalledWith("c1", false);
    expect(screen.getByText("Соңғы тест ашық.")).toBeTruthy();
  });
});
