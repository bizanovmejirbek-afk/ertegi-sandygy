import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { WordPopup } from "@/components/WordPopup";
import { TaleText } from "@/components/TaleText";
import { sozdikqorUrl } from "@/lib/sozdikqor";
import type { Glossary, GlossaryEntry, Paragraph } from "@/content/schema";

afterEach(cleanup);

const tuzoq: GlossaryEntry = {
  id: "uz:тузоқ",
  lemma: "тузоқ",
  people: "uz",
  kind: "word",
  kk: "тұзақ",
  uz: "тузоқ",
  tt: "тозак",
  kg: "тузак",
  meaningKk: "Аң мен құсты ұстауға арналған ілмек, тор.",
  cognate: true,
  key: true,
  verified: true,
};

const poylamoq: GlossaryEntry = {
  id: "uz:пойламоқ",
  lemma: "пойламоқ",
  people: "uz",
  kind: "word",
  kk: "тору",
  uz: "",
  tt: "",
  kg: "",
  meaningKk: "тексерілуде",
  cognate: false,
  key: false,
  verified: false,
};

describe("WordPopup", () => {
  it("verified entry: rows Қазақша, Қырғызша, Татарша, Өзбекше and a safe Sozdikqor link", () => {
    render(<WordPopup entry={tuzoq} surface="тузоқ" people="uz" onClose={() => {}} />);
    const dialog = screen.getByRole("dialog", { name: "тузоқ" });
    const rows = within(dialog)
      .getAllByRole("row")
      .map((r) => Array.from(r.querySelectorAll("th, td")).map((c) => c.textContent?.trim()));
    expect(rows).toEqual([
      ["Қазақша", "тұзақ"],
      ["Қырғызша", "тузак"],
      ["Татарша", "тозак"],
      ["Өзбекше", "тузоқ"],
    ]);
    expect(within(dialog).getByText(tuzoq.meaningKk)).toBeTruthy();
    const link = within(dialog).getByRole("link", { name: "Толығырақ → Сөздікқор" });
    expect(link.getAttribute("href")).toBe(sozdikqorUrl("тұзақ"));
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    expect(within(dialog).queryByText("тексерілуде")).toBeNull();
  });

  it("verified entry shows grammar note and proverb with their labels", () => {
    render(
      <WordPopup
        entry={{ ...tuzoq, grammarNote: "-ға жалғауы.", proverbKk: "Аңшы аңын торыр." }}
        surface="тузоққа"
        people="uz"
        onClose={() => {}}
      />,
    );
    const dialog = screen.getByRole("dialog", { name: "тузоққа" });
    expect(dialog.textContent).toContain("Байқадың ба? -ға жалғауы.");
    expect(dialog.textContent).toContain("Қазақша мақал: Аңшы аңын торыр.");
  });

  it("unverified entry: Kazakh equivalent, link and «тексерілуде», no table", () => {
    render(<WordPopup entry={poylamoq} surface="пойлаб" people="uz" onClose={() => {}} />);
    const dialog = screen.getByRole("dialog", { name: "пойлаб" });
    expect(within(dialog).getByText("тексерілуде")).toBeTruthy();
    expect(dialog.textContent).toContain("Қазақша: тору");
    expect(within(dialog).queryByText("Қырғызша")).toBeNull();
    expect(within(dialog).queryByRole("table")).toBeNull();
    const link = within(dialog).getByRole("link", { name: "Толығырақ → Сөздікқор" });
    expect(link.getAttribute("href")).toBe(sozdikqorUrl("тору"));
  });

  it("missing entry links to the lowercased surface word", () => {
    render(<WordPopup entry={null} surface="Пойлаб" people="uz" onClose={() => {}} />);
    const dialog = screen.getByRole("dialog", { name: "Пойлаб" });
    const link = within(dialog).getByRole("link", { name: "Толығырақ → Сөздікқор" });
    const href = link.getAttribute("href") ?? "";
    expect(decodeURIComponent(href)).toContain("q=пойлаб");
    expect(href).toBe(sozdikqorUrl("пойлаб"));
    expect(within(dialog).getByText("тексерілуде")).toBeTruthy();
    expect(dialog.textContent).not.toContain("Қазақша:");
  });

  it("empty kk: no «Қазақша:» line and the Sozdikqor link uses the lowercased word", () => {
    render(<WordPopup entry={{ ...poylamoq, kk: "" }} surface="Пойлаб" people="uz" onClose={() => {}} />);
    const dialog = screen.getByRole("dialog", { name: "Пойлаб" });
    expect(dialog.textContent).not.toContain("Қазақша:");
    const href = within(dialog).getByRole("link", { name: "Толығырақ → Сөздікқор" }).getAttribute("href");
    expect(href).toBe(sozdikqorUrl("пойлаб"));
  });

  it("title is a heading and Tab wraps inside the dialog", () => {
    render(<WordPopup entry={tuzoq} surface="тузоқ" people="uz" onClose={() => {}} />);
    const dialog = screen.getByRole("dialog", { name: "тузоқ" });
    expect(within(dialog).getByRole("heading", { name: "тузоқ" })).toBeTruthy();
    const close = within(dialog).getByRole("button", { name: "Жабу" });
    const link = within(dialog).getByRole("link", { name: "Толығырақ → Сөздікқор" });
    link.focus();
    expect(fireEvent.keyDown(document, { key: "Tab" })).toBe(false);
    expect(document.activeElement).toBe(close);
    expect(fireEvent.keyDown(document, { key: "Tab", shiftKey: true })).toBe(false);
    expect(document.activeElement).toBe(link);
  });

  it("«Жабу» and Escape call onClose", () => {
    const onClose = vi.fn();
    render(<WordPopup entry={tuzoq} surface="тузоқ" people="uz" onClose={onClose} />);
    fireEvent.click(screen.getByRole("button", { name: "Жабу" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});

/* ---------- TaleText ---------- */

const words = (text: string, ids: Record<string, string> = {}): Paragraph => ({
  // "Бир кун, катта" -> words and separators, lemmaIds by exact word.
  tokens: text
    .split(/([\s,.!?—]+)/)
    .filter(Boolean)
    .map((t) => (/^[\s,.!?—]+$/.test(t) ? { t, w: false } : { t, w: true, ...(ids[t] ? { lemmaId: ids[t] } : {}) })),
});

const phrase: GlossaryEntry = {
  ...tuzoq,
  id: "uz:кўз очиб юмгунча",
  lemma: "кўз очиб юмгунча",
  kind: "phrase",
  kk: "көзді ашып-жұмғанша",
  uz: "кўз очиб юмгунча",
  tt: "",
  kg: "",
  meaningKk: "Өте тез.",
  cognate: false,
  key: false,
};

describe("TaleText", () => {
  it("clicking any word inside a phrase unit opens the unit's entry", () => {
    const para = words("Чол кўз очиб юмгунча келди.");
    // tokens: 0 Чол, 1 " ", 2 кўз, 3 " ", 4 очиб, 5 " ", 6 юмгунча, 7 " ", 8 келди, 9 "."
    const glossary: Glossary = { [phrase.id]: phrase };
    const { container } = render(
      <TaleText
        people="uz"
        paragraphs={[para]}
        units={[{ id: "u1", para: 0, from: 2, to: 6, lemmaId: phrase.id }]}
        glossary={glossary}
      />,
    );
    const unit = container.querySelector("[data-unit]");
    expect(unit?.textContent).toBe("кўз очиб юмгунча");
    fireEvent.click(screen.getByRole("button", { name: "очиб" }));
    const dialog = screen.getByRole("dialog", { name: "кўз очиб юмгунча" });
    expect(dialog.textContent).toContain("көзді ашып-жұмғанша");
    expect(dialog.textContent).toContain("Өте тез.");
  });

  it("underlines verified key cognates, shows the legend and toggles a translation", () => {
    const para = { ...words("Бир кун тузоқ қўйибди.", { тузоқ: tuzoq.id }), kk: "Бір күні тұзақ құрыпты." };
    render(<TaleText people="uz" paragraphs={[para]} units={[]} glossary={{ [tuzoq.id]: tuzoq }} />);
    const word = screen.getByRole("button", { name: "тузоқ" });
    expect(word.className).toContain("tale-word-cognate");
    expect(screen.getByRole("button", { name: "Бир" }).className).not.toContain("tale-word-cognate");
    expect(screen.getByText("— қазақшаға ұқсас сөз")).toBeTruthy();
    expect(screen.queryByText("Бір күні тұзақ құрыпты.")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "қазақшасы" }));
    expect(screen.getByText("Бір күні тұзақ құрыпты.")).toBeTruthy();
  });

  it("kz tales get no translation buttons and no page toggle", () => {
    const para = { ...words("Ертеде бір шал болыпты."), kk: "Ертеде бір шал болыпты." };
    render(<TaleText people="kz" paragraphs={[para]} units={[]} glossary={{}} />);
    expect(screen.queryByRole("button", { name: "қазақшасы" })).toBeNull();
    expect(screen.queryByText("Барлығын қазақша көрсету")).toBeNull();
    expect(screen.queryByText("— қазақшаға ұқсас сөз")).toBeNull();
  });

  it("short version is the default; «Толық мәтін» switches to the full text", () => {
    render(
      <TaleText
        people="uz"
        paragraphs={[words("Узун матн бу.")]}
        short={[words("Қисқа.")]}
        units={[]}
        glossary={{}}
      />,
    );
    expect(screen.getByRole("button", { name: "Қисқа" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Узун" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Толық мәтін" }));
    expect(screen.getByRole("button", { name: "Узун" })).toBeTruthy();
  });
});
