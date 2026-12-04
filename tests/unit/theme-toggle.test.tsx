import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ThemeToggle } from "@/components/ThemeToggle";

beforeEach(() => {
  localStorage.clear();
  delete document.documentElement.dataset.theme;
});
afterEach(cleanup);

describe("ThemeToggle", () => {
  it("switches to night and persists", () => {
    render(<ThemeToggle />);
    const btn = screen.getByRole("button", { name: "Түнгі режимге ауыстыру" });
    expect(btn.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(btn);
    expect(document.documentElement.dataset.theme).toBe("night");
    const after = screen.getByRole("button", { name: "Күндізгі режимге ауыстыру" });
    expect(after.getAttribute("aria-pressed")).toBe("true");
    expect(localStorage.getItem("ertegi-theme")).toBe("night");
  });
});
