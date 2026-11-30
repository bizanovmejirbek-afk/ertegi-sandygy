import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { AlemMap } from "@/components/alem/AlemMap";
import { MenProvider } from "@/components/game/MenProvider";

const TALES = [
  { slug: "kz-a", people: "kz" as const, title: "Қазақ А" },
  { slug: "kz-b", people: "kz" as const, title: "Қазақ Б" },
  { slug: "uz-c", people: "uz" as const, title: "Ўзбек В" },
  { slug: "tt-d", people: "tt" as const, title: "Татар Г" },
];

function stubMen(reply: "never" | "reject" | { status: number; body: unknown }) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => {
      if (reply === "never") return new Promise(() => {});
      if (reply === "reject") throw new Error("offline");
      return new Response(JSON.stringify(reply.body), { status: reply.status });
    }),
  );
}

const view = () =>
  render(
    <MenProvider>
      <AlemMap tales={TALES} />
    </MenProvider>,
  );
const layer = (c: HTMLElement, p: string) => c.querySelector<SVGElement>(`[data-people="${p}"]`)!;
const landButtons = () => screen.getAllByRole("button");

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("<AlemMap>", () => {
  it("logged out: four land buttons in kz, uz, tt, kg order, every land fully coloured", async () => {
    stubMen({ status: 401, body: {} });
    const { container } = view();
    await waitFor(() => expect(fetch).toHaveBeenCalled());
    const names = landButtons().map((b) => b.textContent ?? "");
    expect(names[0].startsWith("Қазақ даласы")).toBe(true);
    expect(names[1].startsWith("Өзбектің бақ-қалалары")).toBe(true);
    expect(names[2].startsWith("Еділ бойы")).toBe(true);
    expect(names[3].startsWith("Ала-Тоо")).toBe(true);
    for (const p of ["kz", "uz", "tt", "kg"]) expect(layer(container, p).style.opacity).toBe("1");
    expect(screen.queryByText(/Оқылды:/)).toBeNull();
  });

  it("fetch rejected: still fully coloured, no error text", async () => {
    stubMen("reject");
    const { container } = view();
    await waitFor(() => expect(fetch).toHaveBeenCalled());
    for (const p of ["kz", "uz", "tt", "kg"]) expect(layer(container, p).style.opacity).toBe("1");
    expect(container.textContent).not.toMatch(/қате|error/i);
  });

  it("logged in: opacity follows read/total and «Оқылды: 1/2» shows", async () => {
    stubMen({ status: 200, body: { read: ["kz-a"], lastTale: null } });
    const { container } = view();
    expect(await screen.findByText("Оқылды: 1/2")).toBeTruthy();
    expect(layer(container, "kz").style.opacity).toBe("0.5");
    expect(layer(container, "uz").style.opacity).toBe("0");
    expect(layer(container, "kg").style.opacity).toBe("1");
  });

  it("a button opens that people's list with links and ✓ on read tales; aria-expanded follows; opening another closes it", async () => {
    stubMen({ status: 200, body: { read: ["kz-a"], lastTale: null } });
    view();
    await screen.findByText("Оқылды: 1/2");
    const [kz, uz] = landButtons();
    expect(kz.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(kz);
    expect(kz.getAttribute("aria-expanded")).toBe("true");
    const panel = document.getElementById(kz.getAttribute("aria-controls")!)!;
    const links = within(panel).getAllByRole("link");
    expect(links.map((a) => a.getAttribute("href"))).toEqual(["/ertegi/kz-a", "/ertegi/kz-b"]);
    expect(links[0].textContent).toContain("✓");
    expect(links[1].textContent).not.toContain("✓");
    fireEvent.click(uz);
    expect(kz.getAttribute("aria-expanded")).toBe("false");
    expect(uz.getAttribute("aria-expanded")).toBe("true");
    expect(screen.queryByRole("link", { name: /Қазақ А/ })).toBeNull();
    expect(screen.getByRole("link", { name: /Ўзбек В/ })).toBeTruthy();
  });

  it("a people with no tales shows «Әзірге ертегі жоқ.»", async () => {
    stubMen({ status: 401, body: {} });
    view();
    fireEvent.click(landButtons()[3]);
    expect(screen.getByText("Әзірге ертегі жоқ.")).toBeTruthy();
  });

  it("the picture is decorative", () => {
    stubMen("never");
    const { container } = view();
    expect(container.querySelector("svg[viewBox='0 0 1500 1000']")?.getAttribute("aria-hidden")).toBe("true");
  });
});
