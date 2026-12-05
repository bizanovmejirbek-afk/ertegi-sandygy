import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { CatalogView } from "@/components/Catalog";
import { TaleCover } from "@/components/TaleCover";
import type { TaleSummary } from "@/lib/content";

afterEach(cleanup);

const tale = (over: Partial<TaleSummary>): TaleSummary => ({
  slug: "kz-a", people: "kz", title: "А", readingMinutes: 3, hiddenCount: 0, ...over,
});
const tales = [
  tale({ slug: "kz-a", people: "kz", title: "Қазақ ертегісі" }),
  tale({ slug: "uz-a", people: "uz", title: "Ўзбек эртаги", titleKk: "Өзбек ертегісі" }),
];
const covers = () => screen.queryAllByRole("link").filter((a) => a.getAttribute("href")?.startsWith("/ertegi/"));

describe("CatalogView", () => {
  it("covers load lazily: the 3D hero sits above them, so they must not compete with its poster", () => {
    const five = ["a", "b", "c", "d", "e"].map((x) => tale({ slug: `kz-${x}`, cover: { src: `/covers/kz-${x}.jpg`, credit: "" } }));
    const { container } = render(<CatalogView tales={five} active={null} />);
    const imgs = [...container.querySelectorAll("img")].map((i) => i.getAttribute("loading"));
    expect(imgs).toEqual(["lazy", "lazy", "lazy", "lazy", "lazy"]);
  });

  it("shows every tale and marks «Барлығы» without a filter", () => {
    render(<CatalogView tales={tales} active={null} />);
    expect(covers()).toHaveLength(2);
    expect(screen.getByRole("link", { name: "Барлығы" }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("link", { name: "Өзбек" }).getAttribute("href")).toBe("/?halyq=uz");
  });

  it("narrows to the active people and marks its chip", () => {
    render(<CatalogView tales={tales} active="uz" />);
    expect(covers().map((a) => a.getAttribute("href"))).toEqual(["/ertegi/uz-a"]);
    expect(screen.getByRole("link", { name: "Өзбек" }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("link", { name: "Барлығы" }).getAttribute("aria-current")).toBeNull();
  });

  it("says there are no tales yet, or none of this people yet", () => {
    render(<CatalogView tales={[]} active={null} />);
    expect(screen.getByText("Ертегілер әзірге жоқ.")).toBeTruthy();
    cleanup();
    render(<CatalogView tales={tales} active="tt" />);
    expect(screen.getByText("Бұл халықтың ертегілері әзірге жоқ.")).toBeTruthy();
    expect(screen.queryByText("Ертегілер әзірге жоқ.")).toBeNull();
  });
});

describe("TaleCover", () => {
  it("does not count hidden objects in phase 1", () => {
    render(<TaleCover tale={tale({ hiddenCount: 3 })} />);
    expect(screen.queryByText(/құпия/)).toBeNull();
  });

  it("shows the Kazakh title only when it is there and differs from the title", () => {
    render(<TaleCover tale={tales[1]} />);
    expect(screen.getByText("Өзбек ертегісі")).toBeTruthy();
    cleanup();
    render(<TaleCover tale={tale({ title: "Үги кыз", people: "tt" })} />);
    expect(screen.getByRole("link").textContent).not.toMatch(/Өгей/);
  });
});
