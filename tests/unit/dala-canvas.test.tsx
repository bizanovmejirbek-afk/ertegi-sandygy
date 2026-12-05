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

  it("does not fall back on unmount, though dispose() loses the WebGL context (forceContextLoss)", async () => {
    let canvas: HTMLCanvasElement | null = null;
    let connectedAtDispose: boolean | null = null;
    const handle = {
      setNight: vi.fn(),
      playIntro: vi.fn(),
      pause: vi.fn(),
      resume: vi.fn(),
      // Like scene.ts: the renderer forces a context loss, which fires "webglcontextlost" on the canvas.
      dispose: vi.fn(() => {
        connectedAtDispose = canvas!.isConnected;
        canvas!.dispatchEvent(new Event("webglcontextlost"));
      }),
    };
    vi.doMock("@/components/dala/scene", () => ({
      createScene: vi.fn((c: HTMLCanvasElement) => {
        canvas = c;
        return handle;
      }),
    }));
    const { DalaCanvas } = await import("@/components/dala/DalaCanvas");
    const onFallback = vi.fn();
    const { unmount } = render(<DalaCanvas skipIntro onFallback={onFallback} />);
    unmount();
    expect(handle.dispose).toHaveBeenCalledTimes(1);
    // scene.ts forces the loss only for a detached canvas: on a real unmount it is already off the page.
    expect(connectedAtDispose).toBe(false);
    expect(onFallback).not.toHaveBeenCalled();
  });

  it("in Strict Mode the remount reuses a still-attached canvas (so scene.ts must not lose its context then)", async () => {
    const { StrictMode } = await import("react");
    const seen: boolean[] = [];
    let canvas: HTMLCanvasElement | null = null;
    const handle = {
      setNight: vi.fn(),
      playIntro: vi.fn(),
      pause: vi.fn(),
      resume: vi.fn(),
      dispose: vi.fn(() => seen.push(canvas!.isConnected)),
    };
    const createScene = vi.fn((c: HTMLCanvasElement) => {
      canvas = c;
      return handle;
    });
    vi.doMock("@/components/dala/scene", () => ({ createScene }));
    const { DalaCanvas } = await import("@/components/dala/DalaCanvas");
    const { unmount } = render(
      <StrictMode>
        <DalaCanvas skipIntro onFallback={vi.fn()} />
      </StrictMode>,
    );
    expect(createScene).toHaveBeenCalledTimes(2);
    expect(createScene.mock.calls[0][0]).toBe(createScene.mock.calls[1][0]);
    unmount();
    expect(seen).toEqual([true, false]);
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
