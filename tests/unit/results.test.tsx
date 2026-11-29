import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { Roster } from "@/synyp/local-roster";

const r = vi.hoisted(() => ({ loadRoster: vi.fn() }));
vi.mock("@/synyp/local-roster", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/synyp/local-roster")>()),
  loadRoster: r.loadRoster,
}));

import { Results } from "@/components/teacher/Results";
import { resultsCsv, type StudentResult } from "@/components/teacher/results-csv";

const NOTE = "Тест сыныптың өз нәтижесін өлшейді, бақылау тобы жоқ.";
const RESULTS: StudentResult[] = [
  { number: 1, talesRead: 3, points: 40, words: 12, pre: { score: 4, total: 10 }, post: { score: 8, total: 10 } },
  { number: 2, talesRead: 0, points: 0, words: 0 },
  { number: 7, talesRead: 1, points: 10, words: 3, pre: { score: 6, total: 10 } },
];
const PROPS = { classId: "c1", className: "5Б", results: RESULTS };

const roster = (names: Record<number, string>): Roster => ({
  classId: "c1", className: "5Б", code: "ALMA-5B", names, secrets: {},
  savedAt: new Date().toISOString(),
});

const bodyRows = () => screen.getAllByRole("row").slice(1);
const cells = (tr: HTMLElement) => within(tr).getAllByRole("cell").map((c) => c.textContent);

beforeEach(() => {
  r.loadRoster.mockReset();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("Results table", () => {
  it("names from the roster, «—» and 0 for a child who never logged in, the averages row", async () => {
    r.loadRoster.mockResolvedValue(roster({ 1: "Айдар Н." }));
    render(<Results {...PROPS} />);
    expect(screen.getByRole("heading", { name: "Нәтижелер" })).toBeTruthy();
    expect(await screen.findByText("Айдар Н.")).toBeTruthy();
    const heads = screen.getAllByRole("columnheader").map((h) => h.textContent);
    expect(heads).toEqual(["Оқушы", "Оқыған ертегі", "Ұпай", "Сөз сандығы", "Алдын", "Соңынан"]);
    const [first, second, third, avg] = bodyRows();
    expect(cells(first)).toEqual(["Айдар Н.", "3", "40", "12", "4/10", "8/10"]);
    // No name in the roster for 2: the label; no activity: 0 and «—».
    expect(cells(second)).toEqual(["5Б-02", "0", "0", "0", "—", "—"]);
    expect(cells(third)).toEqual(["5Б-07", "1", "10", "3", "6/10", "—"]);
    // Means over all 3 students; tests over those who took them: pre (40+60)/2, post 80.
    expect(within(avg).getByRole("rowheader").textContent).toBe("Сынып орташасы");
    expect(cells(avg)).toEqual(["1,3", "16,7", "5", "50%", "80%"]);
  });

  it("chart: two bars with average % and how many took each, and the note", async () => {
    r.loadRoster.mockResolvedValue(null);
    render(<Results {...PROPS} />);
    const chart = screen.getByRole("img", { name: /Алдын.*Соңынан/ });
    expect(within(chart).getByText("Алдын")).toBeTruthy();
    expect(within(chart).getByText("Соңынан")).toBeTruthy();
    expect(within(chart).getByText("50%")).toBeTruthy();
    expect(within(chart).getByText("80%")).toBeTruthy();
    expect(within(chart).getByText("2 оқушы")).toBeTruthy();
    expect(within(chart).getByText("1 оқушы")).toBeTruthy();
    expect(screen.getByText(NOTE)).toBeTruthy();
    await waitFor(() => expect(r.loadRoster).toHaveBeenCalledWith("c1"));
  });

  it("no test taken by anyone: «—» averages and bars", async () => {
    r.loadRoster.mockResolvedValue(null);
    render(<Results {...PROPS} results={[{ number: 1, talesRead: 0, points: 0, words: 0 }]} />);
    const avg = bodyRows().at(-1)!;
    expect(cells(avg)).toEqual(["0", "0", "0", "—", "—"]);
    const chart = screen.getByRole("img", { name: /Алдын.*Соңынан/ });
    expect(within(chart).getAllByText("—")).toHaveLength(2);
    expect(within(chart).getAllByText("0 оқушы")).toHaveLength(2);
    await waitFor(() => expect(r.loadRoster).toHaveBeenCalled());
  });

  it("a roster that fails to load: labels, and the CSV still downloads with empty names", async () => {
    r.loadRoster.mockRejectedValue(new Error("idb broken"));
    const blobs: Blob[] = [];
    Object.assign(URL, { createObjectURL: (b: Blob) => (blobs.push(b), "blob:x"), revokeObjectURL: vi.fn() });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    render(<Results {...PROPS} />);
    await waitFor(() => expect(r.loadRoster).toHaveBeenCalled());
    expect(cells(bodyRows()[0])[0]).toBe("5Б-01");
    fireEvent.click(screen.getByRole("button", { name: "Excel/CSV файлына жүктеу" }));
    expect(click).toHaveBeenCalledTimes(1);
    expect((click.mock.contexts[0] as HTMLAnchorElement).download).toBe("natije-5B.csv");
    const text = await blobs[0].text();
    expect(text.split("\r\n")[1]).toBe(";5Б-01;3;40;12;4;8;10");
  });

  it("the CSV download carries the roster name", async () => {
    r.loadRoster.mockResolvedValue(roster({ 1: "Айдар Н." }));
    const blobs: Blob[] = [];
    Object.assign(URL, { createObjectURL: (b: Blob) => (blobs.push(b), "blob:x"), revokeObjectURL: vi.fn() });
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    render(<Results {...PROPS} />);
    await screen.findByText("Айдар Н.");
    fireEvent.click(screen.getByRole("button", { name: "Excel/CSV файлына жүктеу" }));
    const bytes = new Uint8Array(await blobs[0].arrayBuffer());
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    expect(await blobs[0].text()).toContain("Айдар Н.;5Б-01;3;40;12;4;8;10");
  });
});

describe("resultsCsv", () => {
  it("BOM, header, CRLF, semicolons, names from the roster, tests as plain numbers", () => {
    const csv = resultsCsv("5Б", RESULTS, { 1: "Айдар Н.", 7: "Ли; \"Бек\"\nА." });
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv.slice(1).split("\r\n")).toEqual([
      "Оқушы;Нөмір;Оқыған ертегі;Ұпай;Сөз сандығы;Алдын;Соңынан;Сұрақ саны",
      "Айдар Н.;5Б-01;3;40;12;4;8;10",
      ";5Б-02;0;0;0;;;",
      "\"Ли; \"\"Бек\"\"\nА.\";5Б-07;1;10;3;6;;10",
      "",
    ]);
    // No «4/10» cell anywhere: Excel would turn it into a date.
    expect(csv).not.toMatch(/\d\/\d/);
  });

  it("«Сұрақ саны» comes from the post-test when there is no pre-test", () => {
    const csv = resultsCsv("5Б", [{ number: 3, talesRead: 0, points: 0, words: 0, post: { score: 7, total: 12 } }], {});
    expect(csv.split("\r\n")[1]).toBe(";5Б-03;0;0;0;;7;12");
  });

  it("a name that Excel would run as a formula is kept as text with a leading apostrophe", () => {
    const names = { 1: "=HYPERLINK(\"x\")", 2: "+1", 3: "-Ә", 4: "@SUM", 5: "\tТаб", 6: "Ер-ан" };
    const rows = [1, 2, 3, 4, 5, 6].map((n) => ({ number: n, talesRead: 0, points: 0, words: 0 }));
    const lines = resultsCsv("5Б", rows, names).split("\r\n").slice(1, 7);
    expect(lines.map((l) => l.slice(0, l.indexOf(";5Б-")))).toEqual([
      "\"'=HYPERLINK(\"\"x\"\")\"", "'+1", "'-Ә", "'@SUM", "'\tТаб", "Ер-ан",
    ]);
  });
});
