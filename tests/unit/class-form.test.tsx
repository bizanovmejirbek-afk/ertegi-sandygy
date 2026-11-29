import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const r = vi.hoisted(() => ({ loadRoster: vi.fn(), saveRoster: vi.fn() }));
vi.mock("@/synyp/local-roster", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/synyp/local-roster")>()),
  loadRoster: r.loadRoster,
  saveRoster: r.saveRoster,
}));
const a = vi.hoisted(() => ({ createClassAction: vi.fn() }));
vi.mock("@/app/mugalim/actions", () => a);
const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

import { ClassForm } from "@/components/teacher/ClassForm";
import { LoginCards } from "@/components/teacher/LoginCards";

const NO_STORAGE =
  "Бұл браузер тізімді сақтай алмайды. Басқа браузерді қолданыңыз немесе тізімді файлға сақтаңыз.";
const CREATED = {
  classId: "c9", code: "ALMA-5B",
  secrets: [{ number: 1, secret: "бота-47" }, { number: 2, secret: "тай-21" }],
};

beforeEach(() => {
  r.loadRoster.mockReset();
  r.saveRoster.mockReset();
  r.saveRoster.mockResolvedValue(undefined);
  a.createClassAction.mockReset();
  push.mockReset();
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

const fill = (name: string, count: string) => {
  fireEvent.change(screen.getByLabelText("Сынып аты"), { target: { value: name } });
  fireEvent.change(screen.getByLabelText("Оқушылар саны"), { target: { value: count } });
  fireEvent.click(screen.getByRole("button", { name: "Сынып ашу" }));
};

describe("ClassForm", () => {
  it("sends only the class name and count, saves the secrets locally, then opens the class", async () => {
    a.createClassAction.mockResolvedValue(CREATED);
    render(<ClassForm />);
    fill(" 5Б ", "2");
    await waitFor(() => expect(push).toHaveBeenCalledWith("/mugalim/c9"));
    expect(a.createClassAction).toHaveBeenCalledWith(" 5Б ", 2);
    expect(r.saveRoster).toHaveBeenCalledWith(expect.objectContaining({
      classId: "c9", className: "5Б", code: "ALMA-5B", names: {}, secrets: { 1: "бота-47", 2: "тай-21" },
    }));
    expect(r.saveRoster.mock.invocationCallOrder[0]).toBeLessThan(push.mock.invocationCallOrder[0]);
  });

  it("stays busy after creating, so a second click cannot open a second class", async () => {
    a.createClassAction.mockResolvedValue(CREATED);
    render(<ClassForm />);
    fill("5Б", "2");
    await waitFor(() => expect(push).toHaveBeenCalled());
    const btn = screen.getByRole("button", { name: "Сынып ашу" }) as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    fireEvent.click(btn);
    expect(a.createClassAction).toHaveBeenCalledTimes(1);
  });

  it("shows the action's error", async () => {
    a.createClassAction.mockResolvedValue({ error: "Сынып аты 1–10 таңба, оқушылар саны 1–40 болуы керек." });
    render(<ClassForm />);
    fill("!!", "5"); // the browser's own min/max check comes first; the server has the last word
    expect((await screen.findByRole("alert")).textContent).toBe("Сынып аты 1–10 таңба, оқушылар саны 1–40 болуы керек.");
    expect(push).not.toHaveBeenCalled();
  });

  it("when the browser cannot save, shows the message and the secrets instead of losing them", async () => {
    a.createClassAction.mockResolvedValue(CREATED);
    r.saveRoster.mockRejectedValue(new Error("private mode"));
    render(<ClassForm />);
    fill("5Б", "2");
    expect((await screen.findByRole("alert")).textContent).toBe(NO_STORAGE);
    expect(screen.getByText("5Б-02")).toBeTruthy();
    expect(screen.getByText(/тай-21/)).toBeTruthy();
    expect(push).not.toHaveBeenCalled();
  });
});

describe("LoginCards", () => {
  const PROPS = { classId: "c1", className: "5Б", code: "ALMA-5B", count: 10 };

  it("prints one card per student with address, code, label, name and secret", async () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://ertegi.kz/");
    r.loadRoster.mockResolvedValue({
      classId: "c1", className: "5Б", code: "ALMA-5B",
      names: { 7: "Мира" }, secrets: { 7: "бота-47" }, savedAt: "2026-01-01T00:00:00.000Z",
    });
    const print = vi.spyOn(window, "print").mockImplementation(() => {});
    render(<LoginCards {...PROPS} />);
    const cards = await screen.findAllByTestId("login-card");
    expect(cards).toHaveLength(10);
    expect(screen.getAllByRole("list")).toHaveLength(2); // 8 per page
    const seventh = cards[6].textContent!;
    for (const part of ["ertegi.kz/kiru", "ALMA-5B", "5Б-07", "Мира", "бота-47"]) expect(seventh).toContain(part);
    expect(cards[0].textContent).toContain("—");
    fireEvent.click(screen.getByRole("button", { name: "Басып шығару" }));
    expect(print).toHaveBeenCalled();
  });

  it("without a roster shows the missing-roster message", async () => {
    r.loadRoster.mockResolvedValue(null);
    render(<LoginCards {...PROPS} />);
    expect(
      await screen.findByText("Бұл компьютерде оқушылардың аттары мен құпия сөздері жоқ. Тізімді файлдан жүктеңіз."),
    ).toBeTruthy();
    expect(screen.queryAllByTestId("login-card")).toHaveLength(0);
  });

  it("an IndexedDB failure shows the storage message", async () => {
    r.loadRoster.mockRejectedValue(new Error("blocked"));
    render(<LoginCards {...PROPS} />);
    expect((await screen.findByRole("alert")).textContent).toBe(NO_STORAGE);
  });
});
