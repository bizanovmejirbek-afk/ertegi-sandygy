// Regenerates tests/fixtures/content/*: site-format Tale/Glossary JSON for the e2e tests.
// Run: npx tsx tests/fixtures/build-fixtures.ts
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { GlossarySchema, TaleSchema, type GlossaryEntry, type Paragraph, type People, type Tale } from "../../src/content/schema";
import { tokenize } from "../../src/content/tokenize";
import { linkShort, validateContent } from "../../scripts/import";

const root = path.resolve(import.meta.dirname, "..", "..");
const out = path.join(root, "tests", "fixtures", "content");
const raw = (slug: string): string[] => JSON.parse(readFileSync(path.join(root, "content", "raw", `${slug}.json`), "utf8")).paragraphs;

const entry = (p: Partial<GlossaryEntry> & Pick<GlossaryEntry, "id" | "people" | "kk" | "meaningKk">): GlossaryEntry => ({
  lemma: p.id.split(":")[1], kind: "word", uz: "", tt: "", kg: "", cognate: false, key: false, verified: false, ...p,
});

const glossary = GlossarySchema.parse(Object.fromEntries([
  entry({ id: "uz:тузоқ", people: "uz", kk: "тұзақ", kg: "тузак", tt: "тозак", uz: "тузоқ",
    meaningKk: "Аң мен құсты ұстауға арналған ілмек, тор.", cognate: true, key: true, verified: true }),
  entry({ id: "uz:пойламоқ", people: "uz", kk: "тору", meaningKk: "тексерілуде" }),
  entry({ id: "uz:чол", people: "uz", kk: "шал", uz: "чол", kg: "чал", meaningKk: "Қарт ер адам.", cognate: true, key: true, verified: true }),
  entry({ id: "uz:кампир", people: "uz", kk: "кемпір", uz: "кампир", kg: "кемпир", meaningKk: "Қарт әйел.", cognate: true, key: true, verified: true }),
  entry({ id: "uz:лайлак", people: "uz", kk: "лайлақ", uz: "лайлак", meaningKk: "Ұзын аяқты, ақ құс.", cognate: true, key: true, verified: true }),
  entry({ id: "kz:шал", people: "kz", kk: "шал", uz: "чол", kg: "чал", meaningKk: "Қарт ер адам.", cognate: true, key: true, verified: true }),
  entry({ id: "kz:сөз", people: "kz", kk: "сөз", meaningKk: "тексерілуде" }),
  entry({ id: "tt:сүз", people: "tt", kk: "сөз", meaningKk: "тексерілуде" }),
].map((e) => [e.id, e])));

const minutes = (ps: string[]) => Math.max(1, Math.ceil(ps.join(" ").split(/\s+/).length / 90));
const para = (text: string, link: (w: string) => string | undefined, kk?: string): Paragraph => ({
  tokens: tokenize(text).map((t) => {
    const id = t.w ? link(t.t.toLowerCase()) : undefined;
    return id ? { ...t, lemmaId: id } : t;
  }),
  ...(kk ? { kk } : {}),
});
/** `titleKk` is left out for a tale whose Kazakh title is not verified yet. */
const base = (slug: string, people: People, title: string, titleKk: string | undefined, texts: string[]) => ({
  slug, people, title, ...(titleKk ? { titleKk } : {}), readingMinutes: minutes(texts),
  units: [], hidden: [], secrets: [], quiz: [], know: [],
});

const uzTexts = raw("uz-ur-tuqmoq").slice(0, 4);
const uzLink = (w: string) =>
  w.startsWith("тузоқ") ? "uz:тузоқ" : w === "пойлаб" ? "uz:пойламоқ" : w === "чол" ? "uz:чол"
  : w === "кампир" ? "uz:кампир" : w.startsWith("лайлак") ? "uz:лайлак" : undefined;
const uzKk = [
  "Бір болған, бір болмаған, бір кемпір мен бір шал болыпты. Олар аңшылықпен күн көріпті. Бір күні шал тұзақ торып отырса, тұзаққа үлкен бір лайлақ түсіпті.",
  "— Шал, мен лайлақтардың басшысымын, мені жіберіп жібер, не тілесең, соны беремін, — депті.",
  "Шал лайлақты жіберіп жіберіпті. Ертеңіне лайлақтың сыйлығын алуға жолға шығыпты.",
];
const tuqmoq: Tale = {
  ...base("uz-ur-tuqmoq", "uz", "Ур, Туқмоқ!", "Ұр, тоқпағым!", uzTexts),
  twinOf: "kz-ur-toqpaq",
  paragraphs: uzTexts.map((t, i) => para(t, uzLink, uzKk[i])),
  // A drawn placeholder: no real photographer is credited.
  know: [{ image: "/know/test-laylak.jpg", credit: "Тест суреті", textKk: "Лайлақ — ұзын аяқты, ақ құс. Өзбекше де «лайлак»!" }],
  // Game (phase 2b): a feather after «лайлак» (para 1, token 58), a secret after «етибди» (para 3,
  // token 38) that opens «Үги кыз», and two end-of-tale questions.
  hidden: [{ id: "h-qauyrsyn", para: 0, after: 58, icon: "🪶", nameKk: "қауырсын" }],
  secrets: [{ id: "s-ugi", para: 2, after: 38, toSlug: "tt-ugi-kyz" }],
  quiz: [
    { id: "q-laylak", q: "Тұзаққа кім түсті?", options: ["Қаз", "Лайлақ", "Түлкі"], answer: 1 },
    { id: "q-chol", q: "Шал лайлақты не істеді?", options: ["Жіберіп жіберді", "Үйіне алып кетті"], answer: 0 },
  ],
};

const kzTexts = raw("kz-ur-toqpaq").slice(0, 3);
const kzParagraphs = kzTexts.map((t) => para(t, (w) => (w === "шал" ? "kz:шал" : undefined)));
const toqpaq: Tale = {
  ...base("kz-ur-toqpaq", "kz", "Ұр, тоқпағым, ұр!", "Ұр, тоқпағым, ұр!", kzTexts),
  twinOf: "uz-ur-tuqmoq",
  paragraphs: kzParagraphs,
  // A verified short version, linked to the glossary the way `npm run import` does it.
  short: linkShort(kzParagraphs, [
    "Ерте заманда бір шал мен кемпір болыпты. Бір күні шал тұзағына түскен қазды босатып жіберіпті.",
    "Бір жылдан кейін шал қазға бармақшы болып, жолға шығыпты.",
  ]),
};

const ttTexts = raw("tt-ugi-kyz").slice(0, 3);
const ugi: Tale = {
  // Nothing verified yet, not even the Kazakh title.
  ...base("tt-ugi-kyz", "tt", "Үги кыз", undefined, ttTexts),
  warning: "Бұл мұңды ертегі",
  paragraphs: ttTexts.map((t) => para(t, () => "tt:сүз")),
};

const ayazTexts = raw("kz-ayaz-bi");
const ayaz: Tale = {
  ...base("kz-ayaz-bi-long", "kz", "Аяз би (ұзын)", "Аяз би (ұзын)", ayazTexts),
  paragraphs: ayazTexts.map((t) => para(t, () => "kz:сөз")),
};

const tales = [tuqmoq, toqpaq, ugi, ayaz].map((t) => TaleSchema.parse(t));
const errors = validateContent(tales, glossary);
if (errors.length) { console.error(errors.join("\n")); process.exit(1); }

mkdirSync(path.join(out, "tales"), { recursive: true });
for (const t of tales) writeFileSync(path.join(out, "tales", `${t.slug}.json`), JSON.stringify(t) + "\n");
writeFileSync(path.join(out, "glossary.json"), JSON.stringify(glossary, null, 2) + "\n");
console.log(`Wrote ${tales.length} tales and ${Object.keys(glossary).length} glossary entries to ${out}`);
