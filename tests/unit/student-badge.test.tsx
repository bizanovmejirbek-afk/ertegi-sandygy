import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { StudentBadge } from "@/components/StudentBadge";

let men: { status: number; body: unknown };
const fetchMock = vi.fn(async (url: string) => {
  if (url === "/api/men") return new Response(JSON.stringify(men.body), { status: men.status });
  return new Response(JSON.stringify({ ok: true }), { status: 200 });
});

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  fetchMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("StudentBadge", () => {
  it("logged in with a saved name: «Айгерім С. (5Б-02) · Шығу»; «Шығу» logs out and clears es_name", async () => {
    men = { status: 200, body: { label: "5Б-02" } };
    localStorage.setItem("es_name", "Айгерім С.");
    sessionStorage.setItem("es_checked", "1");
    render(<StudentBadge />);
    expect((await screen.findByTestId("student-badge")).textContent).toBe("Айгерім С. (5Б-02) · Шығу");
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Шығу" }));
    expect(await screen.findByRole("link", { name: "Кіру" })).toBeTruthy();
    expect(localStorage.getItem("es_name")).toBeNull();
    expect(fetchMock).toHaveBeenCalledWith("/api/shygu", { method: "POST" });
  });

  it("without a name shows the label; asks «Сен …-сің бе?» once per browser session", async () => {
    men = { status: 200, body: { label: "5Б-02" } };
    render(<StudentBadge />);
    expect((await screen.findByTestId("student-badge")).textContent).toBe("5Б-02 · Шығу");
    fireEvent.click(screen.getByRole("button", { name: "Иә" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(sessionStorage.getItem("es_checked")).toBe("1");
  });

  it("401 → «Кіру» link to /kiru; 503 → nothing", async () => {
    men = { status: 401, body: {} };
    render(<StudentBadge />);
    expect((await screen.findByRole("link", { name: "Кіру" })).getAttribute("href")).toBe("/kiru");
    cleanup();
    men = { status: 503, body: { message: "Сынып бөлімі әлі қосылмаған." } };
    const { container } = render(<StudentBadge />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    await new Promise((r) => setTimeout(r, 0));
    expect(container.innerHTML).toBe("");
  });

  it("idle 30 min → calls /api/shygu and clears es_name", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      men = { status: 200, body: { label: "5Б-02" } };
      localStorage.setItem("es_name", "Айгерім С.");
      sessionStorage.setItem("es_checked", "1");
      render(<StudentBadge />);
      await screen.findByTestId("student-badge");
      vi.advanceTimersByTime(29 * 60_000);
      fireEvent.keyDown(window, { key: "a" });
      vi.advanceTimersByTime(29 * 60_000);
      expect(localStorage.getItem("es_name")).toBe("Айгерім С.");
      vi.advanceTimersByTime(60_001);
      expect(await screen.findByRole("link", { name: "Кіру" })).toBeTruthy();
      expect(localStorage.getItem("es_name")).toBeNull();
      expect(fetchMock).toHaveBeenCalledWith("/api/shygu", { method: "POST" });
    } finally {
      vi.useRealTimers();
    }
  });
});
