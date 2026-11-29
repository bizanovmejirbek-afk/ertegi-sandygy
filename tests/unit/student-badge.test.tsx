import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { StudentBadge } from "@/components/StudentBadge";

const AIGERIM = JSON.stringify({ label: "5Б-02", name: "Айгерім С." });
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
    localStorage.setItem("es_name", AIGERIM);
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

  it("while «Сен …-сің бе?» is open the header shows only the label, never the saved name", async () => {
    men = { status: 200, body: { label: "5Б-02" } };
    localStorage.setItem("es_name", AIGERIM);
    render(<StudentBadge />);
    await screen.findByRole("dialog");
    expect(screen.getByTestId("student-badge").textContent).toBe("5Б-02 · Шығу");
    expect(document.body.textContent).not.toContain("Айгерім");
    fireEvent.click(screen.getByRole("button", { name: "Иә" }));
    expect(screen.getByTestId("student-badge").textContent).toBe("Айгерім С. (5Б-02) · Шығу");
  });

  it("a name saved for another label (or in the old plain form) is not shown", async () => {
    men = { status: 200, body: { label: "5Б-05" } };
    sessionStorage.setItem("es_checked", "1");
    localStorage.setItem("es_name", AIGERIM);
    render(<StudentBadge />);
    expect((await screen.findByTestId("student-badge")).textContent).toBe("5Б-05 · Шығу");
    cleanup();
    localStorage.setItem("es_name", "Айгерім С.");
    render(<StudentBadge />);
    expect((await screen.findByTestId("student-badge")).textContent).toBe("5Б-05 · Шығу");
  });

  it("«Тест» links to /test while a test is due (pre or post), not otherwise", async () => {
    sessionStorage.setItem("es_checked", "1");
    for (const due of ["pre", "post"]) {
      men = { status: 200, body: { label: "5Б-02", testDue: due } };
      render(<StudentBadge />);
      expect((await screen.findByRole("link", { name: "Тест" })).getAttribute("href")).toBe("/test");
      cleanup();
    }
    men = { status: 200, body: { label: "5Б-02", testDue: null } };
    render(<StudentBadge />);
    await screen.findByTestId("student-badge");
    expect(screen.queryByRole("link", { name: "Тест" })).toBeNull();
  });

  it("401 clears a leftover name (tab closed, session ran out on the server)", async () => {
    men = { status: 401, body: {} };
    localStorage.setItem("es_name", AIGERIM);
    localStorage.setItem("es_code", "ALMA-5B");
    render(<StudentBadge />);
    await screen.findByRole("link", { name: "Кіру" });
    expect(localStorage.getItem("es_name")).toBeNull();
    expect(localStorage.getItem("es_code")).toBe("ALMA-5B");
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
      localStorage.setItem("es_name", AIGERIM);
      sessionStorage.setItem("es_checked", "1");
      render(<StudentBadge />);
      await screen.findByTestId("student-badge");
      vi.advanceTimersByTime(29 * 60_000);
      fireEvent.keyDown(window, { key: "a" });
      vi.advanceTimersByTime(29 * 60_000);
      expect(localStorage.getItem("es_name")).toBe(AIGERIM);
      vi.advanceTimersByTime(60_001);
      expect(await screen.findByRole("link", { name: "Кіру" })).toBeTruthy();
      expect(localStorage.getItem("es_name")).toBeNull();
      expect(fetchMock).toHaveBeenCalledWith("/api/shygu", { method: "POST" });
    } finally {
      vi.useRealTimers();
    }
  });
});
