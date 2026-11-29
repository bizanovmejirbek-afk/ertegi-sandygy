import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Uki } from "../../src/components/game/Uki";

type Reply = { status: number; body: unknown };
let replies: Record<string, Reply[]> = {};
const posts: unknown[] = [];

function mockFetch() {
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method === "POST") posts.push(JSON.parse(String(init.body)));
    const key = `${init?.method ?? "GET"} ${url}`;
    const r = replies[key]?.shift() ?? { status: 500, body: {} };
    return new Response(JSON.stringify(r.body), { status: r.status, headers: { "content-type": "application/json" } });
  }));
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  replies = {};
  posts.length = 0;
});

const TEXT = "Түлкі ләйлекті қонаққа шақырды.";

describe("<Uki>", () => {
  it("shows nothing when the owl is disabled", async () => {
    replies["GET /api/uki"] = [{ status: 200, body: { enabled: false, left: 0 } }];
    mockFetch();
    const { container } = render(<Uki slug="kz-test" readDone />);
    await waitFor(() => expect(fetch).toHaveBeenCalled());
    expect(container.textContent).toBe("");
  });

  it("shows nothing for a tale that is not finished, and does not even ask the server", async () => {
    mockFetch();
    const { container } = render(<Uki slug="kz-test" readDone={false} />);
    expect(container.textContent).toBe("");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("sends only {slug, text}, shows the answer as plain text and updates the tries left", async () => {
    replies["GET /api/uki"] = [{ status: 200, body: { enabled: true, left: 5 } }];
    replies["POST /api/uki"] = [{ status: 200, body: { text: "Жарайсың! <b>мықты</b>", left: 4 } }];
    mockFetch();
    render(<Uki slug="kz-test" readDone />);
    const box = await screen.findByLabelText("Менің мәтінім");
    expect(screen.getByText("Бүгін тағы 5 рет жібере аласың.")).toBeTruthy();
    expect(screen.getByText("Атыңды жазба. Жазғаның сақталмайды.")).toBeTruthy();
    expect(box.getAttribute("maxlength")).toBe("400");
    fireEvent.change(box, { target: { value: TEXT } });
    expect(screen.getByText(`${TEXT.length}/400`)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Ақылды үкіге жіберу" }));
    expect(await screen.findByText("Жарайсың! <b>мықты</b>")).toBeTruthy();
    expect(posts).toEqual([{ slug: "kz-test", text: TEXT }]);
    expect(screen.getByText("Бүгін тағы 4 рет жібере аласың.")).toBeTruthy();
    expect((box as HTMLTextAreaElement).value).toBe(TEXT);
  });

  it("on the limit shows the owl's message and stops sending", async () => {
    replies["GET /api/uki"] = [{ status: 200, body: { enabled: true, left: 1 } }];
    replies["POST /api/uki"] = [{ status: 429, body: { message: "Ақылды үкі демалып жатыр, ертең кел." } }];
    mockFetch();
    render(<Uki slug="kz-test" readDone />);
    fireEvent.change(await screen.findByLabelText("Менің мәтінім"), { target: { value: TEXT } });
    fireEvent.click(screen.getByRole("button", { name: "Ақылды үкіге жіберу" }));
    expect(await screen.findByText("Ақылды үкі демалып жатыр, ертең кел.")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Ақылды үкіге жіберу" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("a server error shows a Kazakh message, never raw text", async () => {
    replies["GET /api/uki"] = [{ status: 200, body: { enabled: true, left: 5 } }];
    replies["POST /api/uki"] = [{ status: 500, body: { message: "internal" } }];
    mockFetch();
    render(<Uki slug="kz-test" readDone />);
    fireEvent.change(await screen.findByLabelText("Менің мәтінім"), { target: { value: TEXT } });
    fireEvent.click(screen.getByRole("button", { name: "Ақылды үкіге жіберу" }));
    expect(await screen.findByText("Бір нәрсе дұрыс болмады. Қайталап көр.")).toBeTruthy();
    expect(screen.queryByText("internal")).toBeNull();
  });

  it("with no tries left shows «ертең кел» and a disabled button", async () => {
    replies["GET /api/uki"] = [{ status: 200, body: { enabled: true, left: 0 } }];
    mockFetch();
    render(<Uki slug="kz-test" readDone />);
    expect(await screen.findByText("Ақылды үкі демалып жатыр, ертең кел.")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Ақылды үкіге жіберу" }) as HTMLButtonElement).disabled).toBe(true);
  });
});
