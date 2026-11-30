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
const layer = (c: HTMLElement, p: string) => c.querySelector<SVGElement>(`rect[data-people="${p}"]`)!;
const share = (c: HTMLElement, p: string) => layer(c, p).getAttribute("fill-opacity");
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
    for (const p of ["kz", "uz", "tt", "kg"]) expect(share(container, p)).toBe("1");
    expect(screen.queryByText(/Оқылды:/)).toBeNull();
  });

  it("fetch rejected: still fully coloured, no error text", async () => {
    stubMen("reject");
    const { container } = view();
    await waitFor(() => expect(fetch).toHaveBeenCalled());
    for (const p of ["kz", "uz", "tt", "kg"]) expect(share(container, p)).toBe("1");
    expect(container.textContent).not.toMatch(/қате|error/i);
  });

  it("logged in: opacity follows read/total and «Оқылды: 1/2» shows", async () => {
    stubMen({ status: 200, body: { read: ["kz-a"], lastTale: null } });
    const { container } = view();
    expect(await screen.findByText("Оқылды: 1/2")).toBeTruthy();
    expect(share(container, "kz")).toBe("0.5");
    expect(share(container, "uz")).toBe("0");
    expect(share(container, "kg")).toBe("1");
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

  it("one colour layer with one soft mask; lands reach past the picture edge so a fully read map has no grey rim", () => {
    stubMen("never");
    const { container } = view();
    const images = container.querySelectorAll("svg image");
    expect(images).toHaveLength(2);
    expect(images[1].getAttribute("mask")).toMatch(/^url\(#.+\)$/);
    const masks = container.querySelectorAll("mask");
    expect(masks).toHaveLength(1);
    const g = masks[0].querySelector("g[filter]")!;
    expect(g.querySelectorAll("rect[data-people]")).toHaveLength(4);
    expect(layer(container, "tt").getAttribute("x")).toBe("-200");
    expect(layer(container, "tt").getAttribute("y")).toBe("-200");
    expect(Number(layer(container, "kg").getAttribute("x")) + Number(layer(container, "kg").getAttribute("width"))).toBe(1700);
    expect(Number(layer(container, "kg").getAttribute("y")) + Number(layer(container, "kg").getAttribute("height"))).toBe(1200);
    // Inner edges meet exactly, so the blurred shares add up to 1 on the seams.
    expect(Number(layer(container, "tt").getAttribute("x")) + Number(layer(container, "tt").getAttribute("width"))).toBe(750);
    expect(layer(container, "kz").getAttribute("x")).toBe("750");
  });

  it("the grey base uses an SVG filter (works in Safari), not a CSS filter", () => {
    stubMen("never");
    const { container } = view();
    const base = container.querySelectorAll("svg image")[0];
    expect(base.getAttribute("filter")).toMatch(/^url\(#.+\)$/);
    expect((base as SVGElement).style.filter).toBe("");
    const id = base.getAttribute("filter")!.slice(5, -1);
    expect(container.querySelector(`filter[id="${id}"] feColorMatrix`)).toBeTruthy();
  });

  it("the progress line is in ink colour (people colours are too light for 14 px text)", async () => {
    stubMen({ status: 200, body: { read: ["kz-a"], lastTale: null } });
    view();
    const line = await screen.findByText("Оқылды: 1/2");
    expect(line.getAttribute("style")).toBeNull();
    expect(line.className).toContain("text-ink");
  });

  it("the picture is decorative", () => {
    stubMen("never");
    const { container } = view();
    expect(container.querySelector("svg[viewBox='0 0 1500 1000']")?.getAttribute("aria-hidden")).toBe("true");
  });
});
