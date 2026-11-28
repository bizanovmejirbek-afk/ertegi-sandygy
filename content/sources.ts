import type { People } from "../src/content/schema";

export type SourceSpec = {
  file: string;
  people: People;
  tales: { title: string; slug: string; match: string }[];
};

export const SOURCES: SourceSpec[] = [
  {
    file: "Қазақ ертегілері.docx",
    people: "kz",
    tales: [
      { title: "Ұр, Тоқпақ!", slug: "kz-ur-toqpaq", match: "Ұр, Тоқпақ!" },
      { title: "Тазша бала мен қырық өтірік", slug: "kz-tazsha-bala", match: "Тазша бала мен қырық өтірік" },
      { title: "Аяз би ертегісі", slug: "kz-ayaz-bi", match: "Аяз би ертегісі" },
      { title: "Қарлығаштың құйрығы неге айыр?", slug: "kz-qarlygash", match: "Қарлығаштың құйрығы неге айыр?" },
      { title: "Алтын сақа", slug: "kz-altyn-saqa", match: "Алтын сақа" },
    ],
  },
  {
    file: "Узбек Эртаклари.docx",
    people: "uz",
    tales: [
      { title: "Ур, Туқмоқ!", slug: "uz-ur-tuqmoq", match: "Ур, Туқмоқ!" },
      { title: "Лайлак билан тулки", slug: "uz-laylak-tulki", match: "Лайлак билан тулки" },
      { title: "Олтин Тарвуз", slug: "uz-oltin-tarvuz", match: "Олтин Тавруз" },
      { title: "Ҳунарли йигит", slug: "uz-hunarli-yigit", match: "Хунарли йигит" },
      { title: "Кийик билан Кади", slug: "uz-kiyik-kadi", match: "Кийик билан Кади" },
    ],
  },
  {
    file: "татар ертегылеры .docx",
    people: "tt",
    tales: [
      { title: "Алтын канатлы кош", slug: "tt-altyn-kanatly-kosh", match: "Алтын канатлы кош" },
      { title: "Өч бүләк", slug: "tt-och-bulak", match: "Өч бүләк" },
      { title: "Үги кыз", slug: "tt-ugi-kyz", match: "Үги кыз" },
      { title: "Баянсылу — Кузы Көрпә", slug: "tt-bayansylu", match: "Баянсылу - Кузы Көрпә" },
      { title: "Алтын балык", slug: "tt-altyn-balyk", match: "Алтын балык" },
    ],
  },
  {
    file: "қырғыз ертегілері.docx",
    people: "kg",
    tales: [
      { title: "Чыныбек", slug: "kg-chynybek", match: "Чыныбек" },
      { title: "Үч бир тууган", slug: "kg-uch-bir-tuugan", match: "ҮЧ БИР ТУУГАН" },
      { title: "Умдуу карыя", slug: "kg-umduu-karyya", match: "УМДУУ КАРЫЯ" },
      { title: "Акыл, бактылуулук, байлык", slug: "kg-akyl-bakyt-baylyk", match: "АКЫЛ, БАКТЫЛУУЛУК, БАЙЛЫК" },
      { title: "Тупой джигит жана сулуу аял", slug: "kg-akyldy-kelin", match: "ТУПОЙ ДЖИГИТ ЖАНА СУЛУУ АЯЛ" },
    ],
  },
];
