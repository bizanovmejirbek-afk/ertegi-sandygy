import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { GameProvider } from "@/components/game/GameProvider";
import { EndOfTale } from "@/components/game/EndOfTale";
import { TaleText } from "@/components/TaleText";
import { tokenize } from "@/content/tokenize";
import type { Glossary, Hidden, Paragraph, QuizItem, Secret } from "@/content/schema";

// ---- fixtures -------------------------------------------------------------------------------

const para = (text: string, link?: (w: string) => string | undefined): Paragraph => ({
  tokens: tokenize(text).map((t) => {
    const id = t.w && link ? link(t.t.toLowerCase()) : undefined;
    return id ? { ...t, lemmaId: id } : t;
  }),
});

const paragraphs = [
  para("Бір шал мен кемпір болыпты.", (w) => (w === "шал" ? "kz:шал" : w === "кемпір" ? "kz:кемпір" : undefined)),
  para("Шал тұзақ құрыпты."),
];
const short = [para("Қысқаша: бір шал болыпты.")];
const glossary: Glossary = {
  "kz:шал": {
    id: "kz:шал", lemma: "шал", people: "kz", kind: "word", kk: "шал", uz: "чол", tt: "", kg: "чал",
    meaningKk: "Қарт ер адам.", cognate: true, key: true, verified: true,
  },
  // Not checked by the team: the page gets only its kk (see publicEntry).
  "kz:кемпір": {
    id: "kz:кемпір", lemma: "кемпір", people: "kz", kind: "word", kk: "кемпір", uz: "", tt: "", kg: "",
    meaningKk: "", cognate: false, key: false, verified: false,
  },
};
// Token 2 of paragraph 0 is «шал» (0 «Бір», 1 « », 2 «шал»).
const hidden: Hidden[] = [{ id: "h-tuzaq", para: 0, after: 2, icon: "🪶", nameKk: "қауырсын" }];
const secrets: Secret[] = [{ id: "s-1", para: 1, after: 0, toSlug: "tt-ugi-kyz" }];
const quiz: QuizItem[] = [
  { id: "q1", q: "Шал не құрыпты?", options: ["Тұзақ", "Үй", "Арба"], answer: 0 },
  { id: "q2", q: "Кім болыпты?", options: ["Бала", "Шал мен кемпір"], answer: 1 },
];

// ---- fetch mock -----------------------------------------------------------------------------

type Reply = { status: number; body: unknown };
let men: Reply;
let oqu: Reply;
let routes: Record<string, Reply>;
const fetchMock = vi.fn(async (url: string, _init?: RequestInit) => {
  const r = url === "/api/men" ? men : url.startsWith("/api/oqu?") ? oqu : (routes[url] ?? { status: 200, body: { ok: true } });
  return new Response(JSON.stringify(r.body), { status: r.status });
});
const posts = (url: string) => fetchMock.mock.calls.filter(([u, init]) => u === url && init?.method === "POST");
const bodyOf = (url: string, n = 0) => JSON.parse(String(posts(url)[n][1]!.body)) as unknown;

beforeEach(() => {
  men = { status: 200, body: { label: "5Б-02", points: 0, badges: [] } };
  oqu = { status: 200, body: { started: true, readDone: false, finds: [], quiz: [], chest: [] } };
  routes = {};
  fetchMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const NEXT = { slug: "kz-twin", title: "Егіз ертегі" };
const TARGETS = { "tt-ugi-kyz": "Үги кыз" };

function Reader({ withShort = false }: { withShort?: boolean }) {
  return (
    <GameProvider slug="kz-test" secrets={secrets} next={NEXT} secretTargets={TARGETS}>
      <TaleText
        people="kz"
        paragraphs={paragraphs}
        short={withShort ? short : undefined}
        units={[]}
        glossary={glossary}
        hidden={hidden}
        secrets={secrets}
      />
      {/* As on the tale page: the answer key stays out of the static HTML. */}
      <EndOfTale quiz={quiz.map(({ answer: _answer, ...q }) => q)} />
    </GameProvider>
  );
}

const ready = () => screen.findByRole("button", { name: "Оқып болдым" });

// ---- tests ----------------------------------------------------------------------------------

describe("hidden objects and secrets", () => {
  it("places the hidden object right after its token and the secret after its own", async () => {
    render(<Reader />);
    const obj = await screen.findByRole("button", { name: "қауырсын" });
    const prev = obj.previousElementSibling as HTMLElement;
    expect(prev.dataset.i).toBe("2");
    expect(prev.textContent).toBe("шал");
    expect(obj.closest("[data-p]")!.getAttribute("data-p")).toBe("0");
    const mark = screen.getByRole("button", { name: "Құпия белгі" });
    expect((mark.previousElementSibling as HTMLElement).textContent).toBe("Шал");
    expect(mark.closest("[data-p]")!.getAttribute("data-p")).toBe("1");
    // Logged in: the reading timer is started on the server.
    await waitFor(() => expect(bodyOf("/api/oqu/bastau")).toEqual({ slug: "kz-test" }));
  });

  it("logged out: no markers, no quiz, a quiet login line; nothing is posted", async () => {
    men = { status: 401, body: { message: "unauthorized" } };
    render(<Reader />);
    const link = await screen.findByRole("link", { name: "Ұпай жинау үшін сыныпқа кір." });
    expect(link.getAttribute("href")).toBe("/kiru");
    expect(screen.queryByRole("button", { name: "қауырсын" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Құпия белгі" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Оқып болдым" })).toBeNull();
    expect(screen.queryByText("Сөздерді сандықта ойна →")).toBeNull();
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === "POST")).toBe(false);
    // The next tale is still offered.
    expect(screen.getByRole("link", { name: "Келесі ертегі: Егіз ертегі →" }).getAttribute("href")).toBe(
      "/ertegi/kz-twin",
    );
  });

  it("short version shows no markers", async () => {
    render(<Reader withShort />);
    await ready();
    expect(screen.queryByRole("button", { name: "қауырсын" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Толық мәтін" }));
    expect(screen.getByRole("button", { name: "қауырсын" })).toBeTruthy();
  });

  it("clicking a hidden object posts once and shows the toast; it stays found", async () => {
    routes["/api/tabu"] = { status: 200, body: { points: 5, total: 5, badges: ["zerek-koz"] } };
    render(<Reader />);
    const obj = await screen.findByRole("button", { name: "қауырсын" });
    await ready();
    fireEvent.click(obj);
    const toast = await screen.findByRole("status");
    await waitFor(() => expect(toast.textContent).toContain("+5 ұпай! Сен қауырсын таптың"));
    expect(toast.textContent).toContain("Жаңа белгіше: Зерек көз!");
    expect(obj.getAttribute("data-found")).toBe("true");
    fireEvent.click(obj);
    await act(async () => {});
    expect(posts("/api/tabu")).toHaveLength(1);
    expect(bodyOf("/api/tabu")).toEqual({ slug: "kz-test", kind: "hidden", id: "h-tuzaq" });
  });

  it("a hidden object found earlier is shown as found", async () => {
    oqu = { status: 200, body: { started: true, readDone: false, finds: ["h-tuzaq"], quiz: [], chest: [] } };
    render(<Reader />);
    const obj = await screen.findByRole("button", { name: "қауырсын" });
    await waitFor(() => expect(obj.getAttribute("data-found")).toBe("true"));
  });

  it("the toast disappears after 3 seconds", async () => {
    routes["/api/tabu"] = { status: 200, body: { points: 5, total: 5, badges: [] } };
    render(<Reader />);
    const obj = await screen.findByRole("button", { name: "қауырсын" });
    await ready();
    // Fake time only: with shouldAdvanceTime a slow run let real time pass the 3 s mark before the
    // first assertion, so the toast was already gone (flaky under load).
    vi.useFakeTimers();
    fireEvent.click(obj);
    for (let i = 0; i < 20 && !screen.getByRole("status").textContent; i++) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1);
      });
    }
    expect(screen.getByRole("status").textContent).toContain("қауырсын");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3100);
    });
    expect(screen.getByRole("status").textContent).toBe("");
  });

  it("a secret shows «Жаңа ертегі ашылды!» and becomes the next tale, without navigation", async () => {
    routes["/api/tabu"] = { status: 200, body: { points: 5, total: 5, badges: [], opened: "tt-ugi-kyz" } };
    render(<Reader />);
    const mark = await screen.findByRole("button", { name: "Құпия белгі" });
    await ready();
    fireEvent.click(mark);
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("Жаңа ертегі ашылды!"));
    expect(screen.getByRole("link", { name: "Келесі ертегі: Үги кыз →" }).getAttribute("href")).toBe(
      "/ertegi/tt-ugi-kyz",
    );
    expect(bodyOf("/api/tabu")).toEqual({ slug: "kz-test", kind: "secret", id: "s-1" });
  });

  it("a secret found earlier makes its tale the next one on load", async () => {
    oqu = { status: 200, body: { started: true, readDone: false, finds: ["s-1"], quiz: [], chest: [] } };
    render(<Reader />);
    expect(await screen.findByRole("link", { name: "Келесі ертегі: Үги кыз →" })).toBeTruthy();
  });

  it("409 shows its Kazakh message; a 500 shows the generic one; 401 logs out", async () => {
    routes["/api/tabu"] = { status: 409, body: { message: "Алдымен ертегіні аш." } };
    render(<Reader />);
    const obj = await screen.findByRole("button", { name: "қауырсын" });
    await ready();
    fireEvent.click(obj);
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("Алдымен ертегіні аш."));
    expect(obj.getAttribute("data-found")).toBe("false");

    routes["/api/tabu"] = { status: 500, body: { message: "boom internal" } };
    fireEvent.click(obj);
    await waitFor(() =>
      expect(screen.getByRole("status").textContent).toBe("Бір нәрсе дұрыс болмады. Қайталап көр."),
    );

    routes["/api/tabu"] = { status: 401, body: { message: "Ұпай жинау үшін сыныпқа кір." } };
    fireEvent.click(obj);
    await waitFor(() => expect(screen.queryByRole("button", { name: "қауырсын" })).toBeNull());
    expect(screen.getByRole("link", { name: "Ұпай жинау үшін сыныпқа кір." })).toBeTruthy();
  });
});

describe("end of tale", () => {
  it("«Оқып болдым» → +10 toast, then the questions; a wrong answer shows the right one", async () => {
    routes["/api/oqu/bitti"] = { status: 200, body: { points: 10, total: 10, badges: [] } };
    routes["/api/tapsyrma"] = { status: 200, body: { correct: false, rightIndex: 0, points: 0, total: 10, badges: [] } };
    render(<Reader />);
    expect(screen.queryByText("Сұрақ 1/2")).toBeNull();
    fireEvent.click(await ready());
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("+10 ұпай!"));
    expect(screen.queryByRole("button", { name: "Оқып болдым" })).toBeNull();
    const q1 = screen.getByRole("group", { name: "Сұрақ 1/2" });
    expect(within(q1).getByText("Шал не құрыпты?")).toBeTruthy();
    expect(screen.getByRole("group", { name: "Сұрақ 2/2" })).toBeTruthy();
    fireEvent.click(within(q1).getByRole("button", { name: "Үй" }));
    expect(await within(q1).findByText("Дұрыс жауап: Тұзақ")).toBeTruthy();
    expect(bodyOf("/api/tapsyrma")).toEqual({ slug: "kz-test", id: "q1", choice: 1 });
    // Answered: the options are locked.
    expect((within(q1).getByRole("button", { name: "Арба" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole("link", { name: "Сөздерді сандықта ойна →" }).getAttribute("href")).toBe("/sandyq");
  });

  it("a right answer shows «Дұрыс!» and +3", async () => {
    oqu = { status: 200, body: { started: true, readDone: true, finds: [], quiz: [], chest: [] } };
    routes["/api/tapsyrma"] = { status: 200, body: { correct: true, rightIndex: 1, points: 3, total: 13, badges: [] } };
    render(<Reader />);
    const q2 = await screen.findByRole("group", { name: "Сұрақ 2/2" });
    expect(screen.queryByRole("button", { name: "Оқып болдым" })).toBeNull();
    fireEvent.click(within(q2).getByRole("button", { name: "Шал мен кемпір" }));
    expect(await within(q2).findByText("Дұрыс!")).toBeTruthy();
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("+3 ұпай!"));
  });

  it("too early: the server's message is shown and the button stays", async () => {
    routes["/api/oqu/bitti"] = {
      status: 200,
      body: { points: 0, total: 0, badges: [], message: "Ертегіні соңына дейін оқы." },
    };
    render(<Reader />);
    fireEvent.click(await ready());
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("Ертегіні соңына дейін оқы."));
    expect(screen.getByRole("button", { name: "Оқып болдым" })).toBeTruthy();
    // The questions open only once the tale is read to the end.
    expect(screen.queryByRole("group", { name: "Сұрақ 1/2" })).toBeNull();
  });

  it("questions answered earlier show as answered", async () => {
    oqu = {
      status: 200,
      body: {
        started: true,
        readDone: true,
        finds: [],
        quiz: [{ id: "q1", firstCorrect: true, rightIndex: 0 }, { id: "q2", firstCorrect: false, rightIndex: 1 }],
        chest: [],
      },
    };
    render(<Reader />);
    const q1 = await screen.findByRole("group", { name: "Сұрақ 1/2" });
    expect(within(q1).getByText("Дұрыс!")).toBeTruthy();
    const q2 = screen.getByRole("group", { name: "Сұрақ 2/2" });
    expect(within(q2).getByText("Дұрыс жауап: Шал мен кемпір")).toBeTruthy();
    expect((within(q2).getByRole("button", { name: "Бала" }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe("pre-test due", () => {
  it("shows «Алдымен тестті тапсыр.» with «Тестке өту →» instead of the game; reading stays", async () => {
    men = { status: 200, body: { label: "5Б-02", points: 0, badges: [], testDue: "pre" } };
    const { container } = render(<Reader />);
    expect(await screen.findByText("Алдымен тестті тапсыр.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Тестке өту →" }).getAttribute("href")).toBe("/test");
    expect(screen.queryByRole("button", { name: "қауырсын" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Құпия белгі" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Оқып болдым" })).toBeNull();
    expect(screen.queryByText("Сөздерді сандықта ойна →")).toBeNull();
    expect(screen.queryByRole("link", { name: "Ұпай жинау үшін сыныпқа кір." })).toBeNull();
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === "POST")).toBe(false);
    // The tale and its word popup still work, without the chest button.
    expect(container.querySelector('[data-p="1"]')!.textContent).toContain("Шал тұзақ құрыпты.");
    fireEvent.click(container.querySelector<HTMLElement>('[data-p="0"] button[data-i="2"]')!);
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).queryByRole("button", { name: /Сандыққа/ })).toBeNull();
  });

  it("a due post-test does not close the game", async () => {
    men = { status: 200, body: { label: "5Б-02", points: 0, badges: [], testDue: "post" } };
    render(<Reader />);
    await ready();
    expect(screen.queryByText("Алдымен тестті тапсыр.")).toBeNull();
  });
});

describe("word popup chest button", () => {
  it("an unverified word has no «Сандыққа»", async () => {
    const { container } = render(<Reader />);
    await ready();
    fireEvent.click(container.querySelector<HTMLElement>('[data-p="0"] button[data-i="6"]')!);
    const dialog = await screen.findByRole("dialog", { name: "кемпір" });
    expect(within(dialog).queryByRole("button", { name: /Сандыққа/ })).toBeNull();
  });

  it("«Сандыққа» posts the lemma and turns into «Сандыққа салынды»", async () => {
    routes["/api/sandyq"] = { status: 200, body: { points: 0, total: 0, badges: [] } };
    const { container } = render(<Reader />);
    await ready();
    fireEvent.click(container.querySelector<HTMLElement>('[data-p="0"] button[data-i="2"]')!);
    const dialog = await screen.findByRole("dialog");
    const chest = within(dialog).getByRole("button", { name: "Сандыққа" });
    // No emoji icon: plain text plus a decorative svg chest.
    expect(chest.textContent).toBe("Сандыққа");
    expect(chest.querySelector("svg[aria-hidden='true']")).not.toBeNull();
    fireEvent.click(chest);
    const done = await within(dialog).findByRole("button", { name: "Сандыққа салынды" });
    expect((done as HTMLButtonElement).disabled).toBe(true);
    expect(bodyOf("/api/sandyq")).toEqual({ lemmaId: "kz:шал" });
  });

  it("a word already in the chest is shown as put in; logged out shows no button", async () => {
    oqu = { status: 200, body: { started: true, readDone: false, finds: [], quiz: [], chest: ["kz:шал"] } };
    const { container, unmount } = render(<Reader />);
    await ready();
    fireEvent.click(container.querySelector<HTMLElement>('[data-p="0"] button[data-i="2"]')!);
    const dialog = await screen.findByRole("dialog");
    await waitFor(() =>
      expect((within(dialog).getByRole("button", { name: "Сандыққа салынды" }) as HTMLButtonElement).disabled).toBe(true),
    );
    unmount();

    men = { status: 401, body: {} };
    const r2 = render(<Reader />);
    await screen.findByRole("link", { name: "Ұпай жинау үшін сыныпқа кір." });
    fireEvent.click(r2.container.querySelector<HTMLElement>('[data-p="0"] button[data-i="2"]')!);
    const d2 = await screen.findByRole("dialog");
    expect(within(d2).queryByRole("button", { name: /Сандыққа/ })).toBeNull();
  });
});
