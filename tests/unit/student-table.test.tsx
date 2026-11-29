import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { Roster } from "@/synyp/local-roster";

const r = vi.hoisted(() => ({ loadRoster: vi.fn(), saveRoster: vi.fn() }));
vi.mock("@/synyp/local-roster", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/synyp/local-roster")>()),
  loadRoster: r.loadRoster,
  saveRoster: r.saveRoster,
}));
const a = vi.hoisted(() => ({ resetSecretAction: vi.fn(), logoutAllAction: vi.fn() }));
vi.mock("@/app/mugalim/actions", () => a);

import { StudentTable } from "@/components/teacher/StudentTable";

const STUDENTS = [1, 2, 3].map((n) => ({ id: `s${n}`, number: n }));
const PROPS = { classId: "c1", className: "5Б", code: "ALMA-5B", students: STUDENTS };
const MISSING = "Бұл компьютерде оқушылардың аттары мен құпия сөздері жоқ. Тізімді файлдан жүктеңіз.";
const NO_STORAGE =
  "Бұл браузер тізімді сақтай алмайды. Басқа браузерді қолданыңыз немесе тізімді файлға сақтаңыз.";
const BACKUP = "Тізімнің көшірмесін файлға сақтап қойыңыз: балалардың аты тек осы компьютерде.";

const roster = (over: Partial<Roster> = {}): Roster => ({
  classId: "c1", className: "5Б", code: "ALMA-5B",
  names: { 1: "Айдар Н." }, secrets: { 1: "бота-47" },
  savedAt: new Date().toISOString(), exportedAt: new Date().toISOString(),
  ...over,
});

const rows = () => screen.getAllByRole("row").slice(1);
const lastSaved = (): Roster => r.saveRoster.mock.calls.at(-1)![0];

beforeEach(() => {
  r.loadRoster.mockReset();
  r.saveRoster.mockReset();
  r.saveRoster.mockResolvedValue(undefined);
  a.resetSecretAction.mockReset();
  a.logoutAllAction.mockReset();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("StudentTable", () => {
  it("renders labels 5Б-01… with names and secrets from the roster, «—» when missing", async () => {
    r.loadRoster.mockResolvedValue(roster());
    render(<StudentTable {...PROPS} />);
    expect(await screen.findByDisplayValue("Айдар Н.")).toBeTruthy();
    expect(r.loadRoster).toHaveBeenCalledWith("c1");
    expect(rows().map((tr) => within(tr).getAllByRole("cell")[0].textContent)).toEqual(["5Б-01", "5Б-02", "5Б-03"]);
    expect(within(rows()[0]).getByText("бота-47")).toBeTruthy();
    expect(within(rows()[1]).getByText("—")).toBeTruthy();
    expect(screen.getByText("ALMA-5B")).toBeTruthy();
    expect(screen.queryByText(BACKUP)).toBeNull();
    const input = screen.getByLabelText("5Б-02 — аты") as HTMLInputElement;
    expect(input.placeholder).toBe("Аты, тегінің бірінші әрпі");
  });

  it("typing a name calls saveRoster with it", async () => {
    r.loadRoster.mockResolvedValue(roster());
    render(<StudentTable {...PROPS} />);
    await screen.findByDisplayValue("Айдар Н.");
    const input = screen.getByLabelText("5Б-02 — аты");
    fireEvent.change(input, { target: { value: "Дана С." } });
    fireEvent.blur(input);
    await waitFor(() => expect(r.saveRoster).toHaveBeenCalled());
    expect(lastSaved()).toMatchObject({ classId: "c1", names: { 1: "Айдар Н.", 2: "Дана С." }, secrets: { 1: "бота-47" } });
  });

  it("shows numbers and the import button when no local list", async () => {
    r.loadRoster.mockResolvedValue(null);
    render(<StudentTable {...PROPS} />);
    expect(await screen.findByText(MISSING)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Тізімді файлдан жүктеу" })).toBeTruthy();
    expect(rows().map((tr) => within(tr).getAllByRole("cell")[0].textContent)).toEqual(["5Б-01", "5Б-02", "5Б-03"]);
    for (const tr of rows()) expect(within(tr).getByText("—")).toBeTruthy();
    expect((screen.getByLabelText("5Б-01 — аты") as HTMLInputElement).value).toBe("");
  });

  it("reset shows the new secret and saves it", async () => {
    r.loadRoster.mockResolvedValue(roster());
    a.resetSecretAction.mockResolvedValue({ number: 2, secret: "тиын-33" });
    render(<StudentTable {...PROPS} />);
    await screen.findByDisplayValue("Айдар Н.");
    fireEvent.click(within(rows()[1]).getByRole("button", { name: "Құпия сөзді жаңарту" }));
    expect(await within(rows()[1]).findByText("тиын-33")).toBeTruthy();
    expect(a.resetSecretAction).toHaveBeenCalledWith("s2");
    await waitFor(() => expect(r.saveRoster).toHaveBeenCalled());
    expect(lastSaved().secrets).toEqual({ 1: "бота-47", 2: "тиын-33" });
    expect(lastSaved().names).toEqual({ 1: "Айдар Н." });
  });

  it("shows the action's error when the reset is refused", async () => {
    r.loadRoster.mockResolvedValue(roster());
    a.resetSecretAction.mockResolvedValue({ error: "Бұл сынып сізге тиесілі емес." });
    render(<StudentTable {...PROPS} />);
    await screen.findByDisplayValue("Айдар Н.");
    fireEvent.click(within(rows()[0]).getByRole("button", { name: "Құпия сөзді жаңарту" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Бұл сынып сізге тиесілі емес.");
    expect(r.saveRoster).not.toHaveBeenCalled();
    expect(within(rows()[0]).getByText("бота-47")).toBeTruthy();
  });

  it("an IndexedDB failure shows the message, keeps the table and never writes", async () => {
    r.loadRoster.mockRejectedValue(new Error("private mode"));
    render(<StudentTable {...PROPS} />);
    expect((await screen.findByRole("alert")).textContent).toBe(NO_STORAGE);
    expect(rows()).toHaveLength(3);
    const input = screen.getByLabelText("5Б-01 — аты") as HTMLInputElement;
    expect(input.disabled).toBe(true);
    for (const b of screen.getAllByRole("button", { name: "Құпия сөзді жаңарту" })) {
      expect((b as HTMLButtonElement).disabled).toBe(true);
    }
    for (const name of ["Тізімді файлдан жүктеу", "Тізімді файлға сақтау"]) {
      expect((screen.getByRole("button", { name }) as HTMLButtonElement).disabled).toBe(true);
    }
    fireEvent.change(input, { target: { value: "Айдар" } });
    fireEvent.blur(input);
    fireEvent.click(screen.getAllByRole("button", { name: "Құпия сөзді жаңарту" })[0]);
    await new Promise((res) => setTimeout(res, 700)); // past the save debounce
    expect(r.saveRoster).not.toHaveBeenCalled();
    expect(a.resetSecretAction).not.toHaveBeenCalled();
  });

  it("while the stored list is loading nothing can be changed", async () => {
    let finish!: (v: Roster | null) => void;
    r.loadRoster.mockReturnValue(new Promise((res) => (finish = res)));
    render(<StudentTable {...PROPS} />);
    const resetBtn = within(rows()[0]).getByRole("button", { name: "Құпия сөзді жаңарту" }) as HTMLButtonElement;
    expect(resetBtn.disabled).toBe(true);
    expect((screen.getByLabelText("5Б-01 — аты") as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Тізімді файлдан жүктеу" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(resetBtn);
    expect(a.resetSecretAction).not.toHaveBeenCalled();
    finish(roster());
    expect(await screen.findByDisplayValue("Айдар Н.")).toBeTruthy();
    expect(resetBtn.disabled).toBe(false);
    expect(r.saveRoster).not.toHaveBeenCalled();
  });

  it("with no stored list, typing a name starts a fresh roster for this class", async () => {
    r.loadRoster.mockResolvedValue(null);
    render(<StudentTable {...PROPS} />);
    await screen.findByText(MISSING);
    const input = screen.getByLabelText("5Б-02 — аты");
    fireEvent.change(input, { target: { value: "Дана" } });
    fireEvent.blur(input);
    await waitFor(() => expect(r.saveRoster).toHaveBeenCalledTimes(1));
    expect(lastSaved()).toMatchObject({
      classId: "c1", className: "5Б", code: "ALMA-5B", names: { 2: "Дана" }, secrets: {},
    });
  });

  it("a failing save shows the storage message", async () => {
    r.loadRoster.mockResolvedValue(roster());
    r.saveRoster.mockRejectedValue(new Error("quota"));
    render(<StudentTable {...PROPS} />);
    await screen.findByDisplayValue("Айдар Н.");
    const input = screen.getByLabelText("5Б-03 — аты");
    fireEvent.change(input, { target: { value: "Ерлан" } });
    fireEvent.blur(input);
    expect((await screen.findByRole("alert")).textContent).toBe(NO_STORAGE);
  });

  it("shows the backup banner when the list was never saved to a file", async () => {
    r.loadRoster.mockResolvedValue(roster({ exportedAt: undefined }));
    render(<StudentTable {...PROPS} />);
    expect(await screen.findByText(BACKUP)).toBeTruthy();
  });

  it("export downloads the file and saves exportedAt", async () => {
    r.loadRoster.mockResolvedValue(roster({ exportedAt: undefined }));
    const createObjectURL = vi.fn(() => "blob:x");
    const revokeObjectURL = vi.fn();
    Object.assign(URL, { createObjectURL, revokeObjectURL });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    render(<StudentTable {...PROPS} />);
    await screen.findByText(BACKUP);
    fireEvent.click(screen.getByRole("button", { name: "Тізімді файлға сақтау" }));
    await waitFor(() => expect(r.saveRoster).toHaveBeenCalled());
    expect(click).toHaveBeenCalled();
    expect((click.mock.contexts[0] as HTMLAnchorElement).download).toBe("synyp-5B.json");
    expect(lastSaved().exportedAt).toBeTruthy();
    await waitFor(() => expect(screen.queryByText(BACKUP)).toBeNull());
  });

  describe("import", () => {
    const input = () => screen.getByLabelText("Тізім файлы") as HTMLInputElement;
    const pick = (file: File) => fireEvent.change(input(), { target: { files: [file] } });

    it("rejects a file over 1 MB before reading it", async () => {
      r.loadRoster.mockResolvedValue(null);
      render(<StudentTable {...PROPS} />);
      await screen.findByText(MISSING);
      const big = new File(["x"], "big.json");
      Object.defineProperty(big, "size", { value: 1024 * 1024 + 1 });
      const text = vi.fn();
      Object.defineProperty(big, "text", { value: text });
      pick(big);
      expect((await screen.findByRole("alert")).textContent).toBe("Файл тым үлкен.");
      expect(text).not.toHaveBeenCalled();
      expect(r.saveRoster).not.toHaveBeenCalled();
    });

    it("shows the rosterFromFile message for another class", async () => {
      r.loadRoster.mockResolvedValue(null);
      render(<StudentTable {...PROPS} />);
      await screen.findByText(MISSING);
      pick(new File([JSON.stringify(roster({ classId: "other" }))], "x.json"));
      expect((await screen.findByRole("alert")).textContent).toBe("Бұл файл басқа сыныпқа арналған.");
      expect(r.saveRoster).not.toHaveBeenCalled();
    });

    it("saves a good file and refreshes the table", async () => {
      r.loadRoster.mockResolvedValue(null);
      render(<StudentTable {...PROPS} />);
      await screen.findByText(MISSING);
      pick(new File([JSON.stringify(roster({ names: { 3: "Мира" }, secrets: { 3: "тай-21" } }))], "x.json"));
      expect(await screen.findByDisplayValue("Мира")).toBeTruthy();
      expect(within(rows()[2]).getByText("тай-21")).toBeTruthy();
      expect(lastSaved()).toMatchObject({ classId: "c1", names: { 3: "Мира" } });
      expect(screen.queryByText(MISSING)).toBeNull();
    });
  });

  it("«Барлық құрылғылардан шығару» asks first and then logs the class out", async () => {
    r.loadRoster.mockResolvedValue(roster());
    a.logoutAllAction.mockResolvedValue({ ok: true });
    const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
    render(<StudentTable {...PROPS} />);
    await screen.findByDisplayValue("Айдар Н.");
    const btn = screen.getByRole("button", { name: "Барлық құрылғылардан шығару" });
    fireEvent.click(btn);
    expect(confirm).toHaveBeenCalledWith("Сыныптағы барлық оқушы сайттан шығады. Жалғастырамыз ба?");
    expect(a.logoutAllAction).not.toHaveBeenCalled();
    fireEvent.click(btn);
    await waitFor(() => expect(a.logoutAllAction).toHaveBeenCalledWith("c1"));
    expect(await screen.findByRole("status")).toBeTruthy();
  });

  it("links to the login cards", async () => {
    r.loadRoster.mockResolvedValue(roster());
    render(<StudentTable {...PROPS} />);
    await screen.findByDisplayValue("Айдар Н.");
    const link = screen.getByRole("link", { name: "Кіру карточкаларын басып шығару" });
    expect(link.getAttribute("href")).toBe("/mugalim/c1/kartochka");
  });
});
