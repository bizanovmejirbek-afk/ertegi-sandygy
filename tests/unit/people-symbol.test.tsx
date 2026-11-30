import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { PeopleSymbol } from "@/components/PeopleSymbol";
import { Header } from "@/components/Header";
import { PEOPLES } from "@/content/peoples";

afterEach(cleanup);

const LABELS = {
  kz: "Қазақ халқы",
  uz: "Өзбек халқы",
  tt: "Татар халқы",
  kg: "Қырғыз халқы",
} as const;

describe("PeopleSymbol", () => {
  it.each(Object.entries(LABELS))("%s has aria-label «%s»", (people, label) => {
    render(<PeopleSymbol people={people as keyof typeof LABELS} />);
    const img = screen.getByRole("img", { name: label });
    expect(img.tagName.toLowerCase()).toBe("svg");
  });

  it("all four share the same viewBox and the same size", () => {
    const { container } = render(
      <>
        {PEOPLES.map((p) => (
          <PeopleSymbol key={p} people={p} size={40} />
        ))}
      </>,
    );
    const svgs = Array.from(container.querySelectorAll("svg"));
    expect(svgs).toHaveLength(4);
    const viewBoxes = new Set(svgs.map((s) => s.getAttribute("viewBox")));
    expect(viewBoxes.size).toBe(1);
    expect([...viewBoxes][0]).toBeTruthy();
    for (const s of svgs) {
      expect(s.getAttribute("width")).toBe("40");
      expect(s.getAttribute("height")).toBe("40");
    }
  });
});

describe("Header", () => {
  it("shows the logo and the «Ертегілер» and «Ертегі әлемі» nav links while /api/men has not answered", () => {
    vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
    render(<Header />);
    vi.unstubAllGlobals();
    expect(screen.getByText("Ертегі сандығы")).toBeTruthy();
    const nav = screen.getByRole("navigation");
    const links = nav.querySelectorAll("a");
    expect(links).toHaveLength(2);
    expect(links[0].textContent).toBe("Ертегілер");
    expect(links[0].getAttribute("href")).toBe("/");
    expect(links[1].textContent).toBe("Ертегі әлемі");
    expect(links[1].getAttribute("href")).toBe("/alem");
  });
});
