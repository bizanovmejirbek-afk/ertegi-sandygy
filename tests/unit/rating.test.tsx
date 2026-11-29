import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Rating } from "@/components/game/Rating";
import { StudentBadge } from "@/components/StudentBadge";
import { KEYS, local } from "@/components/student-storage";
import SynypPage from "@/app/synyp/page";

type Reply = { status: number; body: unknown };
let routes: Record<string, Reply>;
const fetchMock = vi.fn(async (url: string) => {
  const r = routes[url] ?? { status: 404, body: {} };
  return new Response(JSON.stringify(r.body), { status: r.status });
});
beforeEach(() => {
  routes = {};
  fetchMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const board = (me: { label: string; points: number; place: number }, top: unknown[]): Reply => ({
  status: 200,
  body: { me, top },
});
const MEN: Reply = {
  status: 200,
  body: { badges: ["egizder"], secrets: [{ toSlug: "uz-ur", title: "Ур, Туқмоқ!" }] },
};

describe("Rating", () => {
  it("shows the own name only on the own row, ТОП-10, place, badges, secrets", async () => {
    local.set(KEYS.name, JSON.stringify({ label: "5Б-07", name: "Айгерім С." }));
    routes["/api/reiting?period=week"] = board({ label: "5Б-07", points: 12, place: 2 }, [
      { label: "5Б-01", points: 20, badges: ["soz-anshysy"] },
      { label: "5Б-07", points: 12, badges: [] },
      { label: "5Б-09", points: 0, badges: [] },
    ]);
    routes["/api/synyp/men"] = MEN;
    render(<Rating />);
    expect(await screen.findByText("Менің орным: 2")).toBeTruthy();
    const list = screen.getByRole("list", { name: "ТОП-10" });
    const rows = within(list).getAllByRole("listitem");
    expect(rows).toHaveLength(3);
    expect(rows[0].textContent).toContain("5Б-01");
    expect(rows[0].textContent).not.toContain("Айгерім");
    expect(rows[0].textContent).toContain("Сөз аңшысы");
    expect(rows[1].textContent).toContain("Айгерім С. (5Б-07)");
    expect(rows[2].textContent).toContain("5Б-09");
    expect(rows[2].textContent).toContain("0 ұпай");
    expect(screen.getByRole("heading", { name: "Құпия кітабым" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Ур, Туқмоқ!" }).getAttribute("href")).toBe("/ertegi/uz-ur");
  });

  it("a name saved for another label is not shown", async () => {
    local.set(KEYS.name, JSON.stringify({ label: "5Б-01", name: "Басқа" }));
    routes["/api/reiting?period=week"] = board({ label: "5Б-07", points: 0, place: 1 }, [
      { label: "5Б-07", points: 0, badges: [] },
    ]);
    routes["/api/synyp/men"] = MEN;
    render(<Rating />);
    await screen.findByText("Менің орным: 1");
    expect(screen.queryByText(/Басқа/)).toBeNull();
    expect(screen.getAllByText("5Б-07").length).toBeGreaterThan(0);
  });

  it("a child who never logged in is a 0-point row; own row below the top when outside it", async () => {
    const top = Array.from({ length: 10 }, (_, i) => ({
      label: `5Б-${String(i + 1).padStart(2, "0")}`,
      points: 10 - i,
      badges: [],
    }));
    routes["/api/reiting?period=week"] = board({ label: "5Б-12", points: 0, place: 12 }, top);
    routes["/api/synyp/men"] = { status: 200, body: { badges: [], secrets: [] } };
    render(<Rating />);
    await screen.findByText("Менің орным: 12");
    const mine = screen.getByRole("list", { name: "Менің қатарым" });
    expect(mine.textContent).toContain("5Б-12");
    expect(mine.textContent).toContain("0 ұпай");
    expect(screen.getByText("Әзірге құпия табылған жоқ.")).toBeTruthy();
  });

  it("greys unearned badges with their rule and the toggle switches the period", async () => {
    routes["/api/reiting?period=week"] = board({ label: "5Б-01", points: 1, place: 1 }, [
      { label: "5Б-01", points: 1, badges: [] },
    ]);
    routes["/api/reiting?period=all"] = board({ label: "5Б-01", points: 9, place: 1 }, [
      { label: "5Б-01", points: 9, badges: [] },
    ]);
    routes["/api/synyp/men"] = MEN;
    render(<Rating />);
    await screen.findByText("Менің орным: 1");
    const items = screen.getAllByRole("listitem").filter((li) => li.hasAttribute("data-earned"));
    expect(items).toHaveLength(5);
    const got = items.find((li) => li.textContent?.includes("Егіздерді тапқан"))!;
    expect(got.getAttribute("data-earned")).toBe("true");
    const grey = items.find((li) => li.textContent?.includes("Зерек көз"))!;
    expect(grey.getAttribute("data-earned")).toBe("false");
    expect(grey.textContent).toContain("Бір ертегідегі барлық жасырын нысанды тап");
    expect(screen.getByRole("button", { name: "Осы апта" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Барлығы" }));
    await waitFor(() => expect(screen.getByText("9 ұпай")).toBeTruthy());
  });

  it("401 shows the login link, 503 the server line, other errors the general line", async () => {
    routes["/api/reiting?period=week"] = { status: 401, body: { message: "x" } };
    routes["/api/synyp/men"] = { status: 401, body: { message: "x" } };
    render(<Rating />);
    expect((await screen.findByRole("link", { name: "Ұпай жинау үшін сыныпқа кір." })).getAttribute("href")).toBe(
      "/kiru",
    );
    cleanup();
    routes["/api/reiting?period=week"] = { status: 503, body: { message: "Қызмет қосылмаған." } };
    routes["/api/synyp/men"] = { status: 500, body: {} };
    render(<Rating />);
    expect(await screen.findByText("Қызмет қосылмаған.")).toBeTruthy();
    expect((await screen.findAllByText("Бір нәрсе дұрыс болмады. Қайталап көр.")).length).toBeGreaterThan(0);
  });

  it("the page has the title «Сыныбым»", () => {
    routes["/api/reiting?period=week"] = { status: 401, body: {} };
    routes["/api/synyp/men"] = { status: 401, body: {} };
    render(<SynypPage />);
    expect(screen.getByRole("heading", { level: 1, name: "Сыныбым" })).toBeTruthy();
  });
});

describe("header nav links", () => {
  it("«Сандық» and «Сыныбым» only when logged in, from the one /api/men call", async () => {
    routes["/api/men"] = { status: 200, body: { label: "5Б-01" } };
    render(<StudentBadge />);
    expect((await screen.findByRole("link", { name: "Сандық" })).getAttribute("href")).toBe("/sandyq");
    expect(screen.getByRole("link", { name: "Сыныбым" }).getAttribute("href")).toBe("/synyp");
    expect(fetchMock.mock.calls.filter(([u]) => u === "/api/men")).toHaveLength(1);
    cleanup();
    routes["/api/men"] = { status: 401, body: {} };
    render(<StudentBadge />);
    await screen.findByRole("link", { name: "Кіру" });
    expect(screen.queryByRole("link", { name: "Сыныбым" })).toBeNull();
  });
});
