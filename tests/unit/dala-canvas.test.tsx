import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.doUnmock("@/components/dala/scene");
  vi.resetModules();
});

describe("DalaCanvas", () => {
  it("calls onFallback once when WebGL is not available", async () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    const { DalaCanvas } = await import("@/components/dala/DalaCanvas");
    const onFallback = vi.fn();
    const { container } = render(<DalaCanvas skipIntro onFallback={onFallback} />);
    expect(onFallback).toHaveBeenCalledTimes(1);
    expect(container.querySelector("canvas")?.getAttribute("aria-hidden")).toBe("true");
    // No grain layer of its own: the site-wide body::after grain already covers the scene (a second one darkened it).
    expect(container.firstElementChild?.children.length).toBe(1);
  });

  it("calls onFallback when the WebGL context is lost after mount", async () => {
    const handle = { setNight: vi.fn(), playIntro: vi.fn(), pause: vi.fn(), resume: vi.fn(), dispose: vi.fn() };
    vi.doMock("@/components/dala/scene", () => ({ createScene: vi.fn(() => handle) }));
    const { DalaCanvas } = await import("@/components/dala/DalaCanvas");
    const onFallback = vi.fn();
    const { container } = render(<DalaCanvas skipIntro onFallback={onFallback} />);
    expect(onFallback).not.toHaveBeenCalled();
    container.querySelector("canvas")!.dispatchEvent(new Event("webglcontextlost"));
    expect(onFallback).toHaveBeenCalledTimes(1);
    expect(handle.dispose).toHaveBeenCalled();
  });

  it("follows the theme event and flies the camera in when skipIntro turns true after mount", async () => {
    const handle = { setNight: vi.fn(), playIntro: vi.fn(), pause: vi.fn(), resume: vi.fn(), dispose: vi.fn() };
    const createScene = vi.fn((_c: HTMLCanvasElement, _o: { night: boolean; skipIntro: boolean }) => handle);
    vi.doMock("@/components/dala/scene", () => ({ createScene }));
    const { DalaCanvas } = await import("@/components/dala/DalaCanvas");
    const { setTheme } = await import("@/lib/theme");
    document.documentElement.dataset.theme = "day";
    const onFallback = vi.fn();
    const { rerender, unmount } = render(<DalaCanvas skipIntro={false} onFallback={onFallback} />);
    expect(createScene).toHaveBeenCalledTimes(1);
    expect(createScene.mock.calls[0][1]).toMatchObject({ night: false, skipIntro: false });
    setTheme("night");
    expect(handle.setNight).toHaveBeenLastCalledWith(true);
    rerender(<DalaCanvas skipIntro onFallback={onFallback} />);
    expect(handle.playIntro).toHaveBeenCalledTimes(1);
    expect(createScene).toHaveBeenCalledTimes(1);
    unmount();
    expect(handle.dispose).toHaveBeenCalledTimes(1);
    setTheme("day");
    expect(handle.setNight).toHaveBeenCalledTimes(1);
    delete document.documentElement.dataset.theme;
    localStorage.clear();
  });

  it("pauses when the tab is hidden or the canvas leaves the viewport, resumes when both are back", async () => {
    const handle = { setNight: vi.fn(), playIntro: vi.fn(), pause: vi.fn(), resume: vi.fn(), dispose: vi.fn() };
    vi.doMock("@/components/dala/scene", () => ({ createScene: vi.fn(() => handle) }));
    let ioCallback: (entries: { isIntersecting: boolean }[]) => void = () => {};
    const disconnect = vi.fn();
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(cb: typeof ioCallback) {
          ioCallback = cb;
        }
        observe() {}
        disconnect = disconnect;
      },
    );
    let hidden = false;
    vi.spyOn(document, "hidden", "get").mockImplementation(() => hidden);
    const { DalaCanvas } = await import("@/components/dala/DalaCanvas");
    const { unmount } = render(<DalaCanvas skipIntro onFallback={vi.fn()} />);
    handle.pause.mockClear();
    handle.resume.mockClear();

    hidden = true;
    document.dispatchEvent(new Event("visibilitychange"));
    expect(handle.pause).toHaveBeenCalledTimes(1);
    hidden = false;
    document.dispatchEvent(new Event("visibilitychange"));
    expect(handle.resume).toHaveBeenCalledTimes(1);

    ioCallback([{ isIntersecting: false }]);
    expect(handle.pause).toHaveBeenCalledTimes(2);
    hidden = true;
    document.dispatchEvent(new Event("visibilitychange"));
    ioCallback([{ isIntersecting: true }]);
    expect(handle.resume).toHaveBeenCalledTimes(1);
    hidden = false;
    document.dispatchEvent(new Event("visibilitychange"));
    expect(handle.resume).toHaveBeenCalledTimes(2);

    unmount();
    expect(disconnect).toHaveBeenCalled();
  });
});
