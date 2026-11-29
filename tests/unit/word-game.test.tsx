import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { WordGame, type ChestWord } from "@/components/game/WordGame";
import { WordChest } from "@/components/game/WordChest";
import { ContinueReading, MenProvider, ReadMark } from "@/components/game/MenProvider";
import SandyqPage from "@/app/sandyq/page";

// ---- fetch mock -----------------------------------------------------------------------------

type Reply = { status: number; body: unknown };
let routes: Record<string, Reply | ((init?: RequestInit) => Reply | Promise<Reply>)>;
const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
  const r = routes[url];
  const reply = typeof r === "function" ? await r(init) : (r ?? { status: 404, body: {} });
  return new Response(JSON.stringify(reply.body), { status: reply.status });
});
const posts = (url: string) => fetchMock.mock.calls.filter(([u, init]) => u === url && init?.method === "POST");
const bodyOf = (url: string, n = 0) => JSON.parse(String(posts(url)[n][1]!.body)) as unknown;

beforeEach(() => {
  routes = {};
  fetchMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const W1: ChestWord = {
  lemmaId: "uz:чол",
  lemma: "чол",
  kk: "шал",
  people: "uz",
  learned: false,
  options: ["ат", "шал", "су", "тау"],
};
const W2: ChestWord = {
  lemmaId: "tt:су",
  lemma: "су",
  kk: "су",
  people: "tt",
  learned: true,
  options: ["нан", "ат", "шал", "су"],
};
const award = (o: { correct: boolean; rightKk: string; points: number; badges?: string[] }): Reply => ({
  status: 200,
  body: { total: 0, badges: [], ...o },
});

const card = () => screen.getByRole("group", { name: /^Сөз \d+\/\d+$/ });

// ---- WordGame -------------------------------------------------------------------------------

describe("WordGame", () => {
  it("shows one word at a time with its 4 Kazakh options, the right one among them", () => {
    render(<WordGame words={[W1, W2]} />);
    const c = card();
    expect(c.getAttribute("aria-label")).toBe("Сөз 1/2");
    expect(within(c).getByText("чол")).toBeTruthy();
    const buttons = within(c).getAllByRole("button");
    expect(buttons.map((b) => b.textContent)).toEqual(["ат", "шал", "су", "тау"]);
    expect(screen.queryByText("су", { selector: "[lang]" })).toBeNull();
  });

  it("posts the choice; «Дұрыс! +2» only when the server gave 2 points", async () => {
    routes["/api/sandyq/jauap"] = award({
      correct: true,
      rightKk: "шал",
      points: 2,
    });
    const onAnswer = vi.fn();
    render(<WordGame words={[W1, W2]} onAnswer={onAnswer} />);
    fireEvent.click(within(card()).getByRole("button", { name: "шал" }));
    expect(await within(card()).findByText("Дұрыс! +2")).toBeTruthy();
    expect(bodyOf("/api/sandyq/jauap")).toEqual({
      lemmaId: "uz:чол",
      choice: "шал",
    });
    expect(onAnswer).toHaveBeenCalledWith("uz:чол", true);
    for (const b of within(card()).getAllByRole("button", {
      name: /^(ат|шал|су|тау)$/,
    })) {
      expect((b as HTMLButtonElement).disabled).toBe(true);
    }
  });

  it("says «Дұрыс!» without points when the word was already awarded", async () => {
    routes["/api/sandyq/jauap"] = award({
      correct: true,
      rightKk: "шал",
      points: 0,
    });
    render(<WordGame words={[W1]} />);
    fireEvent.click(within(card()).getByRole("button", { name: "шал" }));
    expect(await within(card()).findByText("Дұрыс!")).toBeTruthy();
    expect(within(card()).queryByText(/\+2/)).toBeNull();
  });

  it("shows the right answer from the server after a wrong one", async () => {
    routes["/api/sandyq/jauap"] = award({
      correct: false,
      rightKk: "шал",
      points: 0,
    });
    const onAnswer = vi.fn();
    render(<WordGame words={[W1]} onAnswer={onAnswer} />);
    fireEvent.click(within(card()).getByRole("button", { name: "ат" }));
    expect(await within(card()).findByText("Дұрыс жауап: шал")).toBeTruthy();
    expect(onAnswer).toHaveBeenCalledWith("uz:чол", false);
  });

  it("disables the options while the answer is on its way", async () => {
    let release!: () => void;
    routes["/api/sandyq/jauap"] = () =>
      new Promise<Reply>((ok) => {
        release = () => ok(award({ correct: true, rightKk: "шал", points: 2 }));
      });
    render(<WordGame words={[W1]} />);
    fireEvent.click(within(card()).getByRole("button", { name: "шал" }));
    await waitFor(() =>
      expect(
        (
          within(card()).getByRole("button", {
            name: "ат",
          }) as HTMLButtonElement
        ).disabled,
      ).toBe(true),
    );
    fireEvent.click(within(card()).getByRole("button", { name: "ат" }));
    expect(posts("/api/sandyq/jauap")).toHaveLength(1);
    release();
    expect(await within(card()).findByText("Дұрыс! +2")).toBeTruthy();
  });

  it("goes on with «Келесі» and ends with the score line", async () => {
    routes["/api/sandyq/jauap"] = (init) => {
      const { lemmaId } = JSON.parse(String(init!.body)) as { lemmaId: string };
      return lemmaId === "uz:чол"
        ? award({ correct: true, rightKk: "шал", points: 2 })
        : award({ correct: false, rightKk: "су", points: 0 });
    };
    render(<WordGame words={[W1, W2]} />);
    fireEvent.click(within(card()).getByRole("button", { name: "шал" }));
    fireEvent.click(await screen.findByRole("button", { name: "Келесі" }));
    expect(card().getAttribute("aria-label")).toBe("Сөз 2/2");
    expect(within(card()).getByText("су", { selector: "[lang]" })).toBeTruthy();
    fireEvent.click(within(card()).getByRole("button", { name: "нан" }));
    expect(await within(card()).findByText("Дұрыс жауап: су")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Келесі" }));
    expect(await screen.findByText("Ойын бітті: 1/2 дұрыс")).toBeTruthy();
  });

  it("shows a new badge from the result", async () => {
    routes["/api/sandyq/jauap"] = award({
      correct: true,
      rightKk: "шал",
      points: 2,
      badges: ["soz-anshysy"],
    });
    render(<WordGame words={[W1]} />);
    fireEvent.click(within(card()).getByRole("button", { name: "шал" }));
    expect(await screen.findByText("Жаңа белгіше: Сөз аңшысы!")).toBeTruthy();
  });

  it("401 → logged out; 409 → its message; other errors → the general line, and the child can retry", async () => {
    const onLoggedOut = vi.fn();
    routes["/api/sandyq/jauap"] = {
      status: 401,
      body: { message: "Ұпай жинау үшін сыныпқа кір." },
    };
    render(<WordGame words={[W1]} onLoggedOut={onLoggedOut} />);
    fireEvent.click(within(card()).getByRole("button", { name: "шал" }));
    await waitFor(() => expect(onLoggedOut).toHaveBeenCalled());
    cleanup();

    routes["/api/sandyq/jauap"] = {
      status: 409,
      body: { message: "Алдымен ертегіні аш." },
    };
    render(<WordGame words={[W1]} />);
    fireEvent.click(within(card()).getByRole("button", { name: "шал" }));
    expect(await screen.findByText("Алдымен ертегіні аш.")).toBeTruthy();
    cleanup();

    routes["/api/sandyq/jauap"] = { status: 500, body: { message: "boom" } };
    render(<WordGame words={[W1]} />);
    fireEvent.click(within(card()).getByRole("button", { name: "шал" }));
    expect(await screen.findByText("Бір нәрсе дұрыс болмады. Қайталап көр.")).toBeTruthy();
    expect(screen.queryByText("boom")).toBeNull();
    const again = within(card()).getByRole("button", {
      name: "шал",
    }) as HTMLButtonElement;
    expect(again.disabled).toBe(false);
    routes["/api/sandyq/jauap"] = award({
      correct: true,
      rightKk: "шал",
      points: 2,
    });
    fireEvent.click(again);
    expect(await within(card()).findByText("Дұрыс! +2")).toBeTruthy();
  });
});

// ---- WordChest and /sandyq ------------------------------------------------------------------

describe("/sandyq", () => {
  it("has the title «Сөз сандығым»", () => {
    routes["/api/sandyq"] = { status: 200, body: { words: [] } };
    render(<SandyqPage />);
    expect(screen.getByRole("heading", { level: 1, name: "Сөз сандығым" })).toBeTruthy();
  });

  it("empty chest says how to fill it", async () => {
    routes["/api/sandyq"] = { status: 200, body: { words: [] } };
    render(<WordChest />);
    expect(
      await screen.findByText("Сандық әзірге бос. Ертегі оқып, сөзді басып, «🧺 Сандыққа» батырмасын бас."),
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Ойнау" })).toBeNull();
  });

  it("logged out: the login line links to /kiru", async () => {
    routes["/api/sandyq"] = {
      status: 401,
      body: { message: "Ұпай жинау үшін сыныпқа кір." },
    };
    render(<WordChest />);
    const link = await screen.findByRole("link", {
      name: "Ұпай жинау үшін сыныпқа кір.",
    });
    expect(link.getAttribute("href")).toBe("/kiru");
  });

  it("lists the words (original, Kazakh, people, ✓ when learned) and plays them", async () => {
    routes["/api/sandyq"] = { status: 200, body: { words: [W1, W2] } };
    routes["/api/sandyq/jauap"] = award({
      correct: true,
      rightKk: "шал",
      points: 2,
    });
    render(<WordChest />);
    const list = await screen.findByRole("list", { name: "Сандықтағы сөздер" });
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0].textContent).toContain("чол");
    expect(items[0].textContent).toContain("шал");
    expect(within(items[0]).getByRole("img", { name: "Өзбек халқы" })).toBeTruthy();
    expect(within(items[0]).queryByLabelText("үйренілді")).toBeNull();
    expect(within(items[1]).getByLabelText("үйренілді")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Ойнау" }));
    expect(card()).toBeTruthy();
    expect(screen.queryByRole("list", { name: "Сандықтағы сөздер" })).toBeNull();
  });

  it("a learned word gets its ✓ after a right answer", async () => {
    routes["/api/sandyq"] = { status: 200, body: { words: [W1] } };
    routes["/api/sandyq/jauap"] = award({
      correct: true,
      rightKk: "шал",
      points: 2,
    });
    render(<WordChest />);
    fireEvent.click(await screen.findByRole("button", { name: "Ойнау" }));
    fireEvent.click(within(card()).getByRole("button", { name: "шал" }));
    fireEvent.click(await screen.findByRole("button", { name: "Келесі" }));
    expect(await screen.findByText("Ойын бітті: 1/1 дұрыс")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Сандыққа қайту" }));
    const list = screen.getByRole("list", { name: "Сандықтағы сөздер" });
    expect(within(list).getByLabelText("үйренілді")).toBeTruthy();
  });
});

// ---- home: «Жалғастыру» and «✓ оқылды» -----------------------------------------------------

const TITLES = { "kz-a": "Ұр, тоқпағым, ұр!", "uz-b": "Ур, тўқмоқ" };
function Home() {
  return (
    <MenProvider>
      <ContinueReading titles={TITLES} />
      <ReadMark slug="kz-a" />
      <ReadMark slug="uz-b" />
    </MenProvider>
  );
}
const men = (body: object): Reply => ({
  status: 200,
  body: { label: "5Б-02", points: 0, badges: [], ...body },
});

describe("home", () => {
  it("logged in: «Жалғастыру: {title} →» and «✓ оқылды» on read tales", async () => {
    routes["/api/men"] = men({ lastTale: { slug: "uz-b" }, read: ["kz-a"] });
    render(<Home />);
    const link = await screen.findByRole("link", {
      name: "Жалғастыру: Ур, тўқмоқ →",
    });
    expect(link.getAttribute("href")).toBe("/ertegi/uz-b");
    expect(screen.getAllByText("✓ оқылды")).toHaveLength(1);
    expect(fetchMock.mock.calls.filter(([u]) => u === "/api/men")).toHaveLength(1);
  });

  it("no unfinished tale, or an unknown slug: no strip", async () => {
    routes["/api/men"] = men({ lastTale: null, read: [] });
    render(<Home />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(screen.queryByRole("link")).toBeNull();
    cleanup();
    routes["/api/men"] = men({ lastTale: { slug: "gone" }, read: [] });
    render(<Home />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole("link")).toBeNull();
  });

  it.each([401, 503])("renders nothing on %i", async (status) => {
    routes["/api/men"] = { status, body: { message: "x" } };
    const { container } = render(<Home />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 0));
    expect(container.textContent).toBe("");
  });

  it("outside a MenProvider the read mark is nothing (catalog tests, static render)", () => {
    const { container } = render(<ReadMark slug="kz-a" />);
    expect(container.textContent).toBe("");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
