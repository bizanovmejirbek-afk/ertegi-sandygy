import { describe, it, expect, beforeAll } from "vitest";
import { mkdtempSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import ExcelJS from "exceljs";
import { tokenize } from "../../src/content/tokenize";
import type { DraftGlossary, DraftTale } from "../../scripts/prepare/prepare-tale";
import { exportTale, exportGlossary } from "../../scripts/review/export";
import { readTaleReview, readGlossaryReview, parseYes } from "../../scripts/review/read";

const tok = (text: string, people = "kg") =>
  tokenize(text).map((t) => (t.w ? { ...t, lemmaId: `${people}:${t.t.toLowerCase()}` } : t));

// The draft already has the fix applied to the paragraph text (as prepareTale produces it).
function fixture(): DraftTale {
  const p0 = "Бир бар экен, бир жок экен.";
  const p1 = "Ақылды келін айтты: «Мен барам».";
  return {
    slug: "kg-akyldy-kelin",
    people: "kg",
    title: "Акылдуу келин",
    titleKk: "Ақылды келін",
    titleSuggestion: "Акылдуу келин (ұсыныс)",
    readingMinutes: 1,
    paragraphs: [
      { text: p0, tokens: tok(p0), kk: "Бар екен, жоқ екен." },
      { text: p1, tokens: tok(p1), kk: "Ақылды келін: «Мен барамын»." },
    ],
    short: ["Қысқаша бір.", "Қысқаша екі."],
    units: [{ id: "u0", para: 1, from: 0, to: 2, lemmaId: "kg:ақылды келін" }],
    hidden: [{ id: "h0", para: 0, after: 2, icon: "🌙", nameKk: "Ай" }],
    secrets: [{ id: "s0", para: 1, after: 0, toSlug: "kg-chynybek" }],
    quiz: [
      { id: "q0", q: "Кім айтты?", options: ["Келін", "Ата", "Бала"], answer: 0 },
      { id: "q1", q: "Не айтты?", options: ["Барам", "Келмеймін"], answer: 1 },
    ],
    know: [{ query: "келін", textKk: "Келін туралы." }],
    fixes: [{ para: 1, original: "Акылдуу келин", fixed: "Ақылды келін", reason: "Қате аударма" }],
    warnings: ["тест ескертуі"],
  };
}

const glossary: DraftGlossary = {
  "kg:келин": {
    id: "kg:келин", lemma: "келин", people: "kg", kind: "word",
    kk: "келін", uz: "келин", tt: "килен", kg: "келин", meaningKk: "Үйдің жаңа мүшесі", cognate: true, key: false,
  },
  "kg:акыл": {
    id: "kg:акыл", lemma: "акыл", people: "kg", kind: "proverb",
    kk: "ақыл", uz: "ақл", tt: "акыл", kg: "акыл", meaningKk: "Ой", cognate: false, key: true,
    grammarNote: "Ескерту", proverbKk: "Ақыл — алтын",
  },
};

function setGeneral(ws: ExcelJS.Worksheet, label: string, value: ExcelJS.CellValue) {
  let done = false;
  ws.eachRow((row) => {
    if (!done && row.getCell(1).value === label) {
      row.getCell(2).value = value;
      done = true;
    }
  });
  if (!done) throw new Error(`no «${label}» row`);
}

async function edit(file: string, change: (wb: ExcelJS.Workbook) => void) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(file);
  change(wb);
  await wb.xlsx.writeFile(file);
}

let dir: string;
beforeAll(() => {
  dir = mkdtempSync(path.join(tmpdir(), "review-"));
});

describe("parseYes", () => {
  it.each([true, "TRUE", 1, "1", "иә", "Иә", "ИӘ", "yes"])("%j is yes", (v) => expect(parseYes(v)).toBe(true));
  it.each([false, 0, "", null, undefined, "жоқ"])("%j is no", (v) => expect(parseYes(v)).toBe(false));
});

describe("tale workbook", () => {
  it("round-trips with every verified flag false", async () => {
    const draft = fixture();
    const file = path.join(dir, "rt.xlsx");
    await exportTale(draft, file);
    const r = await readTaleReview(file, draft);
    expect(r.paragraphs.map((p) => p.text)).toEqual(draft.paragraphs.map((p) => p.text));
    expect(r.paragraphs.map((p) => p.kk)).toEqual(draft.paragraphs.map((p) => p.kk));
    expect(r.paragraphs[0].tokens).toEqual(draft.paragraphs[0].tokens);
    expect(r.quiz.map(({ q, options, answer }) => ({ q, options, answer }))).toEqual(
      draft.quiz.map(({ q, options, answer }) => ({ q, options, answer })),
    );
    expect(r.short).toEqual(draft.short);
    expect(r.hidden[0]).toMatchObject({ para: 0, after: 2, icon: "🌙", nameKk: "Ай" });
    expect(r.secrets[0]).toMatchObject({ para: 1, after: 0, toSlug: "kg-chynybek" });
    expect(r.know[0]).toMatchObject({ query: "келін", textKk: "Келін туралы.", image: "", credit: "" });
    expect(r.units).toEqual(draft.units);
    expect(r.title).toBe("Акылдуу келин");
    expect(r.titleKk).toBe("Ақылды келін");
    expect(r.titleKkVerified).toBe(false);
    expect(r.cover).toBeUndefined();
    expect(r.warning).toBeFalsy();
    expect(r.paragraphs.every((p) => p.kkVerified === false)).toBe(true);
    expect(r.shortVerified).toBe(false);
    for (const list of [r.quiz, r.hidden, r.secrets, r.know]) expect(list.every((x) => x.verified === false)).toBe(true);
    expect(r.fixes).toHaveLength(1);
    expect(r.fixes[0].accepted).toBe(true);
  });

  it("uses the Kazakh sheet names, headers, warning rows and fix fill", async () => {
    const file = path.join(dir, "layout.xlsx");
    await exportTale(fixture(), file);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(file);
    expect(wb.worksheets.map((w) => w.name)).toEqual([
      "Жалпы", "Мәтін", "Қысқа нұсқа", "Тапсырмалар", "Жасырын", "Біліп ал", "Түзетулер",
    ]);
    expect(wb.getWorksheet("Мәтін")!.getRow(1).values).toEqual([undefined, "№", "Түпнұсқа", "Қазақша аударма", "Тексерілді"]);
    const g = wb.getWorksheet("Жалпы")!;
    expect(g.getColumn(1).values.slice(1)).toEqual([
      "Атауы", "ЖИ ұсынған атау", "Атауы қазақша", "Атауы қазақша тексерілді", "Ескерту",
      "Мұқаба файлы", "Мұқаба авторы", "Қысқа нұсқа тексерілді", "Ескерту ЖИ: тест ескертуі",
    ]);
    // «Атауы» is the source title; the AI suggestion sits in its own read-only row.
    expect(g.getCell("B1").value).toBe("Акылдуу келин");
    expect(g.getCell("B2").value).toBe("Акылдуу келин (ұсыныс)");
    expect(g.getCell("B2").font?.italic).toBe(true);
    expect(wb.getWorksheet("Жасырын")!.getRow(1).values).toEqual([
      undefined, "Түрі (нысан/құпия)", "Абзац №", "Сөзден кейін №", "Сөз", "Белгі", "Аты / Қай ертегіге", "Тексерілді",
    ]);
    const fixRow = wb.getWorksheet("Түзетулер")!.getRow(2);
    expect(fixRow.getCell(5).value).toBe("иә");
    expect((fixRow.getCell(1).fill as ExcelJS.FillPattern).fgColor?.argb).toBe("FFFFF3C4");
  });

  it("keeps team edits: flags, edited translation, rejected fix restores the original", async () => {
    const draft = fixture();
    const file = path.join(dir, "edit.xlsx");
    await exportTale(draft, file);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(file);
    const text = wb.getWorksheet("Мәтін")!;
    text.getRow(3).getCell(4).value = true;
    text.getRow(3).getCell(3).value = "Түзетілген аударма.";
    text.getRow(2).getCell(4).value = "TRUE";
    wb.getWorksheet("Тапсырмалар")!.getRow(2).getCell(4).value = 1;
    wb.getWorksheet("Түзетулер")!.getRow(2).getCell(5).value = "жоқ";
    await wb.xlsx.writeFile(file);

    const r = await readTaleReview(file, draft);
    expect(r.paragraphs.map((p) => p.kkVerified)).toEqual([true, true]);
    expect(r.paragraphs[1].kk).toBe("Түзетілген аударма.");
    expect(r.quiz.map((q) => q.verified)).toEqual([true, false]);
    expect(r.fixes[0].accepted).toBe(false);
    expect(r.paragraphs[1].text).toBe("Акылдуу келин айтты: «Мен барам».");
    expect(r.paragraphs[1].tokens.map((t) => t.t).join("")).toBe(r.paragraphs[1].text);
    expect(r.paragraphs[1].tokens.filter((t) => t.w && t.lemmaId).map((t) => t.t)).toEqual(["айтты", "Мен", "барам"]);
    expect(r.paragraphs[1].tokens.slice(0, 3).every((t) => !t.lemmaId)).toBe(true);
    expect(r.units.every((u) => r.paragraphs[u.para].tokens[u.from]?.w)).toBe(true);
  });

  it("composes two rejected fixes in one paragraph", async () => {
    const p = "Ақылды келін айтты: «Мен жақсы барам тезірек».";
    const draft = fixture();
    draft.paragraphs[1] = { text: p, tokens: tok(p), kk: "x" };
    draft.fixes = [
      { para: 1, original: "Акылдуу келин", fixed: "Ақылды келін", reason: "а" },
      { para: 1, original: "бардым", fixed: "барам", reason: "б" },
    ];
    const ti = (w: string) => draft.paragraphs[1].tokens.findIndex((t) => t.t === w);
    draft.units = [{ id: "u0", para: 1, from: ti("тезірек"), to: ti("тезірек"), lemmaId: "kg:тезірек" }];
    draft.hidden = [{ id: "h0", para: 1, after: ti("тезірек"), icon: "🌙", nameKk: "Ай" }];
    const file = path.join(dir, "two.xlsx");
    await exportTale(draft, file);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(file);
    const fx = wb.getWorksheet("Түзетулер")!;
    fx.getRow(2).getCell(5).value = "жоқ";
    fx.getRow(3).getCell(5).value = "жоқ";
    await wb.xlsx.writeFile(file);
    const r = await readTaleReview(file, draft);
    expect(r.paragraphs[1].text).toBe("Акылдуу келин айтты: «Мен жақсы бардым тезірек».");
    const toks = r.paragraphs[1].tokens;
    expect(toks.map((t) => t.t).join("")).toBe(r.paragraphs[1].text);
    expect(toks[r.hidden[0].after].t).toBe("тезірек");
    expect(toks[r.units[0].from].t).toBe("тезірек");
    expect(toks.find((t) => t.t === "тезірек")!.lemmaId).toBe("kg:тезірек");
    expect(toks.find((t) => t.t === "бардым")!.lemmaId).toBeUndefined();
    expect(toks.find((t) => t.t === "айтты")!.lemmaId).toBeUndefined();
  });

  it("reads edited title, warning, cover and short version", async () => {
    const draft = fixture();
    const file = path.join(dir, "gen.xlsx");
    await exportTale(draft, file);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(file);
    const g = wb.getWorksheet("Жалпы")!;
    setGeneral(g, "Атауы", "Жаңа ат");
    setGeneral(g, "ЖИ ұсынған атау", "оқылмайды");
    setGeneral(g, "Атауы қазақша", "Ақылды келін (түзетілген)");
    setGeneral(g, "Атауы қазақша тексерілді", "ИӘ");
    setGeneral(g, "Ескерту", "Балаларға ескерту");
    setGeneral(g, "Мұқаба файлы", "cover.jpg");
    setGeneral(g, "Мұқаба авторы", "Автор, CC0");
    setGeneral(g, "Қысқа нұсқа тексерілді", "Иә");
    wb.getWorksheet("Қысқа нұсқа")!.getRow(3).getCell(2).value = "Өзгертілген.";
    await wb.xlsx.writeFile(file);
    const r = await readTaleReview(file, draft);
    expect(r.title).toBe("Жаңа ат");
    expect(r.titleKk).toBe("Ақылды келін (түзетілген)");
    expect(r.titleKkVerified).toBe(true);
    expect(r.warning).toBe("Балаларға ескерту");
    expect(r.cover).toEqual({ src: "cover.jpg", credit: "Автор, CC0" });
    expect(r.shortVerified).toBe(true);
    expect(r.short).toEqual(["Қысқаша бір.", "Өзгертілген."]);
  });

  it("pre-fills the sad-tale warning, which the team can clear", async () => {
    const draft = { ...fixture(), slug: "tt-ugi-kyz", people: "tt" as const, fixes: [], titleSuggestion: undefined };
    const file = path.join(dir, "sad.xlsx");
    await exportTale(draft, file);
    expect((await readTaleReview(file, draft)).warning).toBe("Бұл мұңды ертегі");
    await edit(file, (wb) => setGeneral(wb.getWorksheet("Жалпы")!, "Ескерту", null));
    expect((await readTaleReview(file, draft)).warning).toBeUndefined();
    const plain = path.join(dir, "not-sad.xlsx");
    await exportTale(fixture(), plain);
    expect((await readTaleReview(plain, fixture())).warning).toBeUndefined();
  });

  it("shows the word each hidden object follows, read-only; the index stays the source of truth", async () => {
    const draft = fixture();
    const file = path.join(dir, "hidden-word.xlsx");
    await exportTale(draft, file);
    await edit(file, (wb) => {
      const ws = wb.getWorksheet("Жасырын")!;
      expect(ws.getRow(2).getCell(4).value).toBe(draft.paragraphs[0].tokens[2].t);
      expect(ws.getRow(3).getCell(4).value).toBe(draft.paragraphs[1].tokens[0].t);
      ws.getRow(2).getCell(4).value = "басқа сөз"; // ignored
      ws.getRow(2).getCell(7).value = "иә";
    });
    const r = await readTaleReview(file, draft);
    expect(r.hidden[0]).toMatchObject({ para: 0, after: 2, icon: "🌙", nameKk: "Ай", verified: true });
    expect(r.secrets[0]).toMatchObject({ para: 1, after: 0, toSlug: "kg-chynybek", verified: false });
  });

  it("refuses a workbook whose «Түпнұсқа» no longer matches the draft", async () => {
    const draft = fixture();
    const file = path.join(dir, "stale.xlsx");
    await exportTale(draft, file);
    // Whitespace differences (Excel line breaks, double spaces) are fine.
    await edit(file, (wb) => (wb.getWorksheet("Мәтін")!.getRow(2).getCell(2).value = "Бир бар  экен,\nбир жок экен. "));
    await expect(readTaleReview(file, draft)).resolves.toBeDefined();
    const changed = { ...draft, paragraphs: [draft.paragraphs[1], draft.paragraphs[0]] };
    await expect(readTaleReview(file, changed)).rejects.toThrow(/«Мәтін», row 2.*re-export/);
  });

  it("applies an edited «Кейін» of an accepted fix and re-tokenizes only the changed span", async () => {
    const draft = fixture();
    const file = path.join(dir, "edited-fix.xlsx");
    await exportTale(draft, file);
    await edit(file, (wb) => (wb.getWorksheet("Түзетулер")!.getRow(2).getCell(3).value = "Ақылдуу келін"));
    const r = await readTaleReview(file, draft);
    expect(r.paragraphs[1].text).toBe("Ақылдуу келін айтты: «Мен барам».");
    const toks = r.paragraphs[1].tokens;
    expect(toks.map((t) => t.t).join("")).toBe(r.paragraphs[1].text);
    expect(toks.find((t) => t.t === "Ақылдуу")!.lemmaId).toBeUndefined();
    expect(toks.find((t) => t.t === "барам")!.lemmaId).toBe("kg:барам");
    expect(r.fixes[0]).toMatchObject({ fixed: "Ақылдуу келін", accepted: true });
  });

  it("refuses a rejected fix whose «Кейін» text is not in the paragraph, and a fix row that is not in the draft", async () => {
    const draft = fixture();
    const file = path.join(dir, "lost-fix.xlsx");
    await exportTale(draft, file);
    await edit(file, (wb) => (wb.getWorksheet("Түзетулер")!.getRow(2).getCell(5).value = "жоқ"));
    const moved = structuredClone(draft);
    moved.paragraphs[1] = { ...moved.paragraphs[1], text: "Басқа мәтін.", tokens: tok("Басқа мәтін.") };
    await expect(readTaleReview(file, moved)).rejects.toThrow(/«Мәтін», row 3/);
    const lost = structuredClone(draft);
    lost.fixes[0].fixed = "жоқ мәтін";
    await expect(readTaleReview(file, lost)).rejects.toThrow(/«Түзетулер», row 2/);
    const other = structuredClone(draft);
    other.fixes[0].original = "басқа";
    await expect(readTaleReview(file, other)).rejects.toThrow(/«Түзетулер», row 2.*re-export/);
  });

  it("refuses to overwrite without force", async () => {
    const file = path.join(dir, "exists.xlsx");
    await exportTale(fixture(), file);
    await expect(exportTale(fixture(), file)).rejects.toThrow(/Review file exists/);
    await expect(exportTale(fixture(), file, { force: true })).resolves.toBeUndefined();
    expect(existsSync(file)).toBe(true);
  });
});

describe("glossary workbook", () => {
  it("appends entries added by a later prepare run and never touches existing rows", async () => {
    const file = path.join(dir, "glossary-append.xlsx");
    await exportGlossary(glossary, file);
    await edit(file, (wb) => {
      const ws = wb.getWorksheet("Сөздік")!;
      ws.getRow(3).getCell(14).value = "иә"; // kg:келин verified
      ws.getRow(3).getCell(5).value = "келін (түзетілді)";
    });
    const later: DraftGlossary = {
      ...glossary,
      "kg:келин": { ...glossary["kg:келин"], kk: "AI changed it" },
      "kg:бала": { ...glossary["kg:келин"], id: "kg:бала", lemma: "бала", kk: "бала", key: true },
    };
    await expect(exportGlossary(later, file)).resolves.toEqual({ added: 1 });
    await expect(exportGlossary(later, file)).resolves.toEqual({ added: 0 });
    const g = await readGlossaryReview(file);
    expect(Object.keys(g)).toEqual(["kg:акыл", "kg:келин", "kg:бала"]);
    expect(g["kg:келин"]).toMatchObject({ kk: "келін (түзетілді)", verified: true });
    expect(g["kg:бала"]).toMatchObject({ kk: "бала", key: true, verified: false });
    // --force still writes a fresh workbook.
    await exportGlossary(later, file, { force: true });
    expect((await readGlossaryReview(file))["kg:келин"]).toMatchObject({ kk: "AI changed it", verified: false });
  });


  it("sorts key rows first and reads flags back", async () => {
    const file = path.join(dir, "glossary.xlsx");
    await exportGlossary(glossary, file);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(file);
    const ws = wb.getWorksheet("Сөздік")!;
    expect(ws.getCell("A2").value).toBe("kg:акыл");
    expect(ws.getRow(2).font?.bold).toBe(true);
    expect(ws.views[0]).toMatchObject({ state: "frozen", ySplit: 1 });
    ws.getRow(3).getCell(14).value = "Иә"; // kg:келин
    await wb.xlsx.writeFile(file);
    const g = await readGlossaryReview(file);
    expect(g["kg:келин"].verified).toBe(true);
    expect(g["kg:акыл"].verified).toBe(false);
    expect(g["kg:акыл"]).toMatchObject({ kind: "proverb", key: true, cognate: false, grammarNote: "Ескерту", proverbKk: "Ақыл — алтын", people: "kg" });
    expect(g["kg:келин"]).toMatchObject({ cognate: true, key: false, kk: "келін", uz: "келин", tt: "килен" });
  });
});

describe("--accept-all", () => {
  it("treats empty approval cells as yes, but not data flags, know cards without image or empty glossary rows", async () => {
    const draft = fixture();
    const file = path.join(dir, "accept-all.xlsx");
    await exportTale(draft, file);
    const r = await readTaleReview(file, draft, { acceptAll: true });
    expect(r.titleKkVerified).toBe(true);
    expect(r.shortVerified).toBe(true);
    expect(r.paragraphs.every((p) => p.kkVerified)).toBe(true);
    expect(r.quiz.every((q) => q.verified)).toBe(true);
    expect([...r.hidden, ...r.secrets].every((x) => x.verified)).toBe(true);
    expect(r.fixes.every((f) => f.accepted)).toBe(true);
    expect(r.know[0].verified).toBe(false); // no image yet
    expect((await readTaleReview(file, draft)).titleKkVerified).toBe(false);
  });

  it("keeps an explicit «жоқ»", async () => {
    const draft = fixture();
    const file = path.join(dir, "accept-all-no.xlsx");
    await exportTale(draft, file);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(file);
    const quiz = wb.worksheets.find((w) => /тапсырма/i.test(w.name))!;
    quiz.getRow(2).getCell(4).value = "жоқ";
    await wb.xlsx.writeFile(file);
    const r = await readTaleReview(file, draft, { acceptAll: true });
    expect(r.quiz[0].verified).toBe(false);
  });
});
