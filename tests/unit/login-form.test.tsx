import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { LoginForm } from "@/components/LoginForm";
import { WhoAreYou } from "@/components/WhoAreYou";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

type Reply = { status?: number; body: unknown };
let replies: Record<string, Reply>;
let calls: { url: string; body?: unknown }[];

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  push.mockReset();
  calls = [];
  replies = {
    "/api/kiru/synyp": { body: { name: "5Б", studentCount: 3 } },
    "/api/kiru": { body: { ok: true, label: "5Б-02" } },
    "/api/test": { body: { due: null, version: "v1" } },
  };
  vi.stubGlobal("fetch", vi.fn(async (input: string, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    const r = replies[url.split("?")[0]];
    if (!r) throw new Error(`unexpected ${url}`);
    return new Response(JSON.stringify(r.body), { status: r.status ?? 200 });
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

describe("LoginForm", () => {
  it("code → number → secret → name, saves es_name and goes home", async () => {
    render(<LoginForm />);
    expect(screen.getByRole("heading", { name: "Сынып коды" })).toBeTruthy();
    type("Сынып коды", " alma-5b ");
    click("Әрі қарай");

    expect(await screen.findByRole("heading", { name: "Нөміріңді таңда" })).toBeTruthy();
    expect(calls[0].url).toBe("/api/kiru/synyp?code=ALMA-5B");
    for (const l of ["5Б-01", "5Б-02", "5Б-03"]) expect(screen.getByRole("button", { name: l })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "5Б-04" })).toBeNull();
    click("5Б-02");

    expect(screen.getByRole("heading", { name: "Құпия сөз" })).toBeTruthy();
    type("Құпия сөз", "бота-47");
    click("Кіру");

    expect(await screen.findByRole("heading", { name: "Атың кім?" })).toBeTruthy();
    expect(calls[1]).toEqual({ url: "/api/kiru", body: { code: "ALMA-5B", number: 2, secret: "бота-47" } });
    expect(localStorage.getItem("es_code")).toBe("ALMA-5B");
    expect(localStorage.getItem("es_number")).toBe("2");
    expect(sessionStorage.getItem("es_checked")).toBe("1");

    type("Атың кім?", " Айгерім С. ");
    click("Сақтау");
    expect(JSON.parse(localStorage.getItem("es_name")!)).toEqual({ label: "5Б-02", name: "Айгерім С." });
    await waitFor(() => expect(push).toHaveBeenCalledWith("/"));
    expect(calls.at(-1)!.url).toBe("/api/test");
  });

  async function toNameStep() {
    render(<LoginForm />);
    type("Сынып коды", "ALMA-5B");
    click("Әрі қарай");
    fireEvent.click(await screen.findByRole("button", { name: "5Б-02" }));
    type("Құпия сөз", "бота-47");
    click("Кіру");
    await screen.findByRole("heading", { name: "Атың кім?" });
  }

  it("goes to /test when the pre-test is due", async () => {
    replies["/api/test"] = { body: { due: "pre", version: "v1", questions: [], token: "t" } };
    await toNameStep();
    click("Сақтау");
    await waitFor(() => expect(push).toHaveBeenCalledWith("/test"));
    expect(push).toHaveBeenCalledTimes(1);
  });

  it("goes to /test when the post-test is due", async () => {
    replies["/api/test"] = { body: { due: "post", version: "v1", questions: [], token: "t" } };
    await toNameStep();
    click("Сақтау");
    await waitFor(() => expect(push).toHaveBeenCalledWith("/test"));
    expect(push).toHaveBeenCalledTimes(1);
  });

  it("goes home when no test is due, or the check fails", async () => {
    await toNameStep();
    click("Сақтау");
    await waitFor(() => expect(push).toHaveBeenCalledWith("/"));
    cleanup();
    localStorage.clear();
    push.mockReset();
    replies["/api/test"] = { status: 503, body: { message: "x" } };
    await toNameStep();
    click("Сақтау");
    await waitFor(() => expect(push).toHaveBeenCalledWith("/"));
  });

  it("a name saved for another student is not prefilled and is replaced", async () => {
    localStorage.setItem("es_name", JSON.stringify({ label: "5Б-01", name: "Асқар" }));
    replies["/api/kiru"] = { body: { ok: true, label: "5Б-02" } };
    render(<LoginForm />);
    type("Сынып коды", "ALMA-5B");
    click("Әрі қарай");
    fireEvent.click(await screen.findByRole("button", { name: "5Б-02" }));
    type("Құпия сөз", "бота-47");
    click("Кіру");
    await screen.findByRole("heading", { name: "Атың кім?" });
    expect((screen.getByLabelText("Атың кім?") as HTMLInputElement).value).toBe("");
    click("Сақтау");
    expect(localStorage.getItem("es_name")).toBeNull();
  });

  it("a name saved for the same student is prefilled", async () => {
    localStorage.setItem("es_name", JSON.stringify({ label: "5Б-02", name: "Айгерім С." }));
    render(<LoginForm />);
    type("Сынып коды", "ALMA-5B");
    click("Әрі қарай");
    fireEvent.click(await screen.findByRole("button", { name: "5Б-02" }));
    type("Құпия сөз", "бота-47");
    click("Кіру");
    await screen.findByRole("heading", { name: "Атың кім?" });
    expect((screen.getByLabelText("Атың кім?") as HTMLInputElement).value).toBe("Айгерім С.");
  });

  it("shows the exact locked message", async () => {
    replies["/api/kiru"] = {
      body: { ok: false, reason: "locked", message: "Тым көп қате. 10 минуттан кейін қайталап көр." },
    };
    render(<LoginForm />);
    type("Сынып коды", "ALMA-5B");
    click("Әрі қарай");
    fireEvent.click(await screen.findByRole("button", { name: "5Б-03" }));
    type("Құпия сөз", "тай-11");
    click("Кіру");
    expect((await screen.findByRole("alert")).textContent).toBe("Тым көп қате. 10 минуттан кейін қайталап көр.");
    expect(screen.getByRole("heading", { name: "Құпия сөз" })).toBeTruthy();
    expect(localStorage.getItem("es_name")).toBeNull();
  });

  it("unknown class code shows the route message", async () => {
    replies["/api/kiru/synyp"] = { status: 404, body: { message: "Мұндай сынып коды жоқ." } };
    render(<LoginForm />);
    type("Сынып коды", "NOPE");
    click("Әрі қарай");
    expect((await screen.findByRole("alert")).textContent).toBe("Мұндай сынып коды жоқ.");
    expect(screen.getByRole("heading", { name: "Сынып коды" })).toBeTruthy();
  });

  it("with es_code / es_number saved it opens on step 3, «Артқа» goes to the numbers", async () => {
    localStorage.setItem("es_code", "ALMA-5B");
    localStorage.setItem("es_number", "2");
    render(<LoginForm />);
    expect(await screen.findByRole("heading", { name: "Құпия сөз" })).toBeTruthy();
    expect(await screen.findByText("5Б-02")).toBeTruthy();
    click("Артқа");
    expect(screen.getByRole("heading", { name: "Нөміріңді таңда" })).toBeTruthy();
    click("Артқа");
    expect(screen.getByRole("heading", { name: "Сынып коды" })).toBeTruthy();
  });
});

describe("WhoAreYou", () => {
  it("is a modal dialog with focus on «Иә»; Esc means «Иә»", () => {
    const yes = vi.fn();
    const no = vi.fn();
    render(<WhoAreYou label="5Б-02" onYes={yes} onNo={no} />);
    const d = screen.getByRole("dialog", { name: "Сен 5Б-02-сің бе?" });
    expect(d.getAttribute("aria-modal")).toBe("true");
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Иә" }));
    fireEvent.keyDown(d, { key: "Escape" });
    expect(yes).toHaveBeenCalledTimes(1);
    click("Жоқ");
    expect(no).toHaveBeenCalledTimes(1);
  });
});
