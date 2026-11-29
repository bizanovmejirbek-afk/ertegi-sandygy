import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { TestRunner } from "@/components/game/TestRunner";
import TestPage from "@/app/test/page";

type Reply = { status: number; body: unknown };
let routes: Record<string, Reply | ((init?: RequestInit) => Reply)>;
const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
  const r = routes[url];
  const reply = typeof r === "function" ? r(init) : (r ?? { status: 404, body: {} });
  return new Response(JSON.stringify(reply.body), { status: reply.status });
});
const posts = () => fetchMock.mock.calls.filter(([u, init]) => u === "/api/test" && init?.method === "POST");

beforeEach(() => {
  routes = {};
  fetchMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const QUESTIONS = Array.from({ length: 3 }, (_, i) => ({
  id: `v1-0${i + 1}`,
  text: `Өзбекше *сөз${i + 1}* қазақша қалай?`,
  options: ["а", "ә", "б", "в"],
}));
const due = (kind: "pre" | "post" = "pre"): Reply => ({
  status: 200,
  body: { due: kind, version: "v1", questions: QUESTIONS, token: "tok.sig" },
});

const group = () => screen.getByRole("group", { name: /^Сұрақ \d+\/\d+$/ });
const next = () => screen.getByRole("button", { name: "Келесі" });

describe("TestRunner", () => {
  it("intro, one question per screen with «Сұрақ n/N», sends display positions, ends with the thank-you line", async () => {
    routes["/api/test"] = (init) => (init?.method === "POST" ? { status: 200, body: { ok: true } } : due());
    render(<TestRunner />);
    expect(await screen.findByText("Бұл тест ұпай бермейді. Білетініңді белгіле.")).toBeTruthy();
    expect(group().getAttribute("aria-label")).toBe("Сұрақ 1/3");
    expect(within(group()).getByText("Сұрақ 1/3")).toBeTruthy();
    // the asked word is emphasized, without the asterisks
    expect(within(group()).getByText("сөз1").tagName).toBe("STRONG");
    expect(group().textContent).not.toContain("*");
    expect((next() as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(within(group()).getByRole("button", { name: "б" }));
    expect(within(group()).getByRole("button", { name: "б" }).getAttribute("aria-pressed")).toBe("true");
    // the choice can still change before «Келесі»
    fireEvent.click(within(group()).getByRole("button", { name: "ә" }));
    expect(within(group()).getByRole("button", { name: "б" }).getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(next());

    expect(group().getAttribute("aria-label")).toBe("Сұрақ 2/3");
    expect((next() as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(within(group()).getByRole("button", { name: "а" }));
    fireEvent.click(next());
    expect(group().getAttribute("aria-label")).toBe("Сұрақ 3/3");
    expect(posts()).toHaveLength(0);
    fireEvent.click(within(group()).getByRole("button", { name: "в" }));
    fireEvent.click(next());

    expect(await screen.findByText("Рақмет! Тест аяқталды.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Ертегілерге →" }).getAttribute("href")).toBe("/");
    expect(posts()).toHaveLength(1);
    expect(JSON.parse(String(posts()[0][1]!.body))).toEqual({ kind: "pre", token: "tok.sig", choices: [1, 0, 3] });
    // no score anywhere
    expect(document.body.textContent).not.toMatch(/\d+\/3|ұпай:/);
  });

  it("nothing due: «Қазір тапсыратын тест жоқ.»", async () => {
    routes["/api/test"] = { status: 200, body: { due: null, version: "v1" } };
    render(<TestRunner />);
    expect(await screen.findByText("Қазір тапсыратын тест жоқ.")).toBeTruthy();
    expect(screen.queryByRole("group")).toBeNull();
  });

  it("logged out: the class login line", async () => {
    routes["/api/test"] = { status: 401, body: { message: "Ұпай жинау үшін сыныпқа кір." } };
    render(<TestRunner />);
    const link = await screen.findByRole("link", { name: "Ұпай жинау үшін сыныпқа кір." });
    expect(link.getAttribute("href")).toBe("/kiru");
  });

  it("a 409 on submit shows the server message instead of the thank-you line", async () => {
    routes["/api/test"] = (init) =>
      init?.method === "POST" ? { status: 409, body: { message: "Сен бұл тестті тапсырдың." } } : due("post");
    render(<TestRunner />);
    for (let i = 0; i < 3; i++) {
      fireEvent.click(within(await screen.findByRole("group")).getByRole("button", { name: "а" }));
      fireEvent.click(next());
    }
    expect(await screen.findByText("Сен бұл тестті тапсырдың.")).toBeTruthy();
    expect(screen.queryByText("Рақмет! Тест аяқталды.")).toBeNull();
    expect(JSON.parse(String(posts()[0][1]!.body)).kind).toBe("post");
  });

  it("a network failure on submit can be retried", async () => {
    let fail = true;
    routes["/api/test"] = (init) => {
      if (init?.method !== "POST") return due();
      if (fail) throw new Error("offline");
      return { status: 200, body: { ok: true } };
    };
    render(<TestRunner />);
    for (let i = 0; i < 3; i++) {
      fireEvent.click(within(await screen.findByRole("group")).getByRole("button", { name: "а" }));
      fireEvent.click(next());
    }
    expect(await screen.findByText("Бір нәрсе дұрыс болмады. Қайталап көр.")).toBeTruthy();
    fail = false;
    await waitFor(() => expect((next() as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(next());
    expect(await screen.findByText("Рақмет! Тест аяқталды.")).toBeTruthy();
  });
});

describe("/test page", () => {
  it("is a static shell with the heading and the runner", async () => {
    routes["/api/test"] = { status: 200, body: { due: null, version: "v1" } };
    render(<TestPage />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Тест");
    expect(await screen.findByText("Қазір тапсыратын тест жоқ.")).toBeTruthy();
  });
});
