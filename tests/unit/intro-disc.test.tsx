import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

const start = vi.fn();
vi.mock("@/components/MusicProvider", () => ({ useMusic: () => ({ on: false, toggle: vi.fn(), start }) }));

import { IntroDisc } from "@/components/IntroDisc";
import { INTRO_INIT_SCRIPT, INTRO_KEY } from "@/lib/intro-script";

beforeEach(() => {
  sessionStorage.clear();
  delete document.documentElement.dataset.intro;
  start.mockClear();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("IntroDisc", () => {
  it("uses the session key ertegi-intro", () => {
    expect(INTRO_KEY).toBe("ertegi-intro");
  });

  it("shows the title and both buttons on the first visit of the session", () => {
    render(<IntroDisc onEnter={vi.fn()} />);
    expect(screen.getByText("ЕРТЕГІ САНДЫҒЫ")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Бастау" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Дыбыссыз бастау" })).toBeTruthy();
  });

  it("«Бастау» starts the music once, remembers the intro and tells the hero", () => {
    const onEnter = vi.fn();
    render(<IntroDisc onEnter={onEnter} />);
    fireEvent.click(screen.getByRole("button", { name: "Бастау" }));
    expect(start).toHaveBeenCalledTimes(1);
    expect(sessionStorage.getItem(INTRO_KEY)).toBeTruthy();
    expect(document.documentElement.dataset.intro).toBe("seen");
    expect(onEnter).toHaveBeenCalledTimes(1);
    // The buttons are gone at once: no second start() from a double click.
    expect(screen.queryByRole("button", { name: "Бастау" })).toBeNull();
  });

  it("«Дыбыссыз бастау» enters without music", () => {
    const onEnter = vi.fn();
    render(<IntroDisc onEnter={onEnter} />);
    fireEvent.click(screen.getByRole("button", { name: "Дыбыссыз бастау" }));
    expect(start).not.toHaveBeenCalled();
    expect(sessionStorage.getItem(INTRO_KEY)).toBeTruthy();
    expect(onEnter).toHaveBeenCalledTimes(1);
  });

  it("renders nothing when the intro was already seen in this session", () => {
    sessionStorage.setItem(INTRO_KEY, "1");
    const { container } = render(<IntroDisc onEnter={vi.fn()} />);
    expect(container.innerHTML).toBe("");
    expect(screen.queryByText("ЕРТЕГІ САНДЫҒЫ")).toBeNull();
  });

  it("is not a modal: no dialog role, no Escape handling", () => {
    const add = vi.spyOn(document, "addEventListener");
    const addWin = vi.spyOn(window, "addEventListener");
    const onEnter = vi.fn();
    const { container } = render(<IntroDisc onEnter={onEnter} />);
    expect(container.querySelector('[role="dialog"], [aria-modal]')).toBeNull();
    const keyListeners = [...add.mock.calls, ...addWin.mock.calls].filter(([type]) => String(type).startsWith("key"));
    expect(keyListeners).toEqual([]);
    fireEvent.keyDown(screen.getByRole("button", { name: "Бастау" }), { key: "Escape" });
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.getByRole("button", { name: "Бастау" })).toBeTruthy();
    expect(onEnter).not.toHaveBeenCalled();
    expect(start).not.toHaveBeenCalled();
  });
});

describe("intro init script", () => {
  function run(storage: { getItem(k: string): string | null }) {
    const doc = { documentElement: { dataset: {} as Record<string, string> } };
    new Function("document", "sessionStorage", INTRO_INIT_SCRIPT)(doc, storage);
    return doc.documentElement.dataset.intro;
  }
  it("marks a first visit «show» and a returning one «seen» before paint", () => {
    expect(run({ getItem: () => null })).toBe("show");
    expect(run({ getItem: (k) => (k === "ertegi-intro" ? "1" : null) })).toBe("seen");
  });
  it("shows no disc when storage is blocked", () => {
    expect(
      run({
        getItem: () => {
          throw new Error("blocked");
        },
      }),
    ).toBe("seen");
  });
});
