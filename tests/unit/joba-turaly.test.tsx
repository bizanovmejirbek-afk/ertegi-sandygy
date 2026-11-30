import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import JobaTuralyPage from "@/app/joba-turaly/page";

afterEach(cleanup);

describe("«Жоба туралы»", () => {
  it("has the h1 and the seven sections in order", () => {
    render(<JobaTuralyPage />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Жоба туралы");
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
      "Жоба не туралы",
      "Әдістеме",
      "Қалай тексеріледі",
      "Ерекшелігі",
      "БҰҰ тұрақты даму мақсаттары",
      "ЖИ қалай қолданылды",
      "Төрт халық",
    ]);
  });

  it("names the research title, goals №4 and №8", () => {
    const { container } = render(<JobaTuralyPage />);
    const text = container.textContent ?? "";
    expect(text).toContain("Қазіргі таңда мектеп оқушыларына қазақ тілін үйретудің тиімді жолдары");
    expect(text).toContain("№4 Сапалы білім");
    expect(text).toContain("№8 Лайықты жұмыс және экономикалық өсу");
  });

  it("the peoples table has four rows in kz, uz, tt, kg order", () => {
    render(<JobaTuralyPage />);
    const rows = within(screen.getByRole("table")).getAllByRole("row").slice(1);
    expect(rows.map((r) => within(r).getAllByRole("cell")[0].textContent)).toEqual(["Қазақ", "Өзбек", "Татар", "Қырғыз"]);
  });

  it("says «халық», never the word «ел»", () => {
    const { container } = render(<JobaTuralyPage />);
    expect(container.textContent).toMatch(/халық/i);
    expect(container.textContent).not.toMatch(/(^|[\s«(])ел([\s».,)!?]|$)/i);
  });
});
