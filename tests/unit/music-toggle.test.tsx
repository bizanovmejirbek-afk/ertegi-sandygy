import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MusicProvider } from "@/components/MusicProvider";
import { MusicToggle } from "@/components/MusicToggle";
import type { MusicEngine } from "@/lib/music/engine";

afterEach(cleanup);

function fakeEngine() {
  return {
    setOn: vi.fn(async () => {}),
    setNight: vi.fn(),
    suspend: vi.fn(),
    resume: vi.fn(),
    source: "none",
  } as unknown as MusicEngine;
}

describe("MusicToggle", () => {
  it("starts off, plays nothing on mount, and turns on with a click", () => {
    const engine = fakeEngine();
    render(
      <MusicProvider engine={engine}>
        <MusicToggle />
      </MusicProvider>,
    );
    const btn = screen.getByRole("button", { name: "Музыканы қосу" });
    expect(btn.getAttribute("aria-pressed")).toBe("false");
    expect(engine.setOn).not.toHaveBeenCalled();
    fireEvent.click(btn);
    const after = screen.getByRole("button", { name: "Музыканы өшіру" });
    expect(after.getAttribute("aria-pressed")).toBe("true");
    expect(engine.setOn).toHaveBeenCalledWith(true);
  });

  it("suspends the music when the tab is hidden and resumes when shown", () => {
    const engine = fakeEngine();
    render(
      <MusicProvider engine={engine}>
        <MusicToggle />
      </MusicProvider>,
    );
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    document.dispatchEvent(new Event("visibilitychange"));
    expect(engine.suspend).toHaveBeenCalled();
    Object.defineProperty(document, "hidden", { configurable: true, value: false });
    document.dispatchEvent(new Event("visibilitychange"));
    expect(engine.resume).toHaveBeenCalled();
  });

  it("follows the theme event", () => {
    const engine = fakeEngine();
    render(
      <MusicProvider engine={engine}>
        <MusicToggle />
      </MusicProvider>,
    );
    window.dispatchEvent(new CustomEvent("ertegi-theme", { detail: "night" }));
    expect(engine.setNight).toHaveBeenLastCalledWith(true);
  });
});
