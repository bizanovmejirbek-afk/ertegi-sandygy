/** Sheet names and column headers of the review workbooks. Kazakh, exactly as the school team sees them. */

export const SHEET = {
  general: "Жалпы",
  text: "Мәтін",
  short: "Қысқа нұсқа",
  quiz: "Тапсырмалар",
  hidden: "Жасырын",
  know: "Біліп ал",
  fixes: "Түзетулер",
  glossary: "Сөздік",
} as const;

/** Labels in column A of «Жалпы»; the value is in column B. */
export const GENERAL = {
  /** The source (display) title; the team may correct it. */
  title: "Атауы",
  /** Read-only: the AI title suggestion (kg-akyldy-kelin). Never read back. */
  titleSuggestion: "ЖИ ұсынған атау",
  titleKk: "Атауы қазақша",
  titleKkVerified: "Атауы қазақша тексерілді",
  warning: "Ескерту",
  coverSrc: "Мұқаба файлы",
  coverCredit: "Мұқаба авторы",
  shortVerified: "Қысқа нұсқа тексерілді",
} as const;
/** Prefix of the read-only rows that show the preparation warnings. */
export const AI_WARNING_PREFIX = "Ескерту ЖИ: ";

export const HEAD = {
  text: ["№", "Түпнұсқа", "Қазақша аударма", "Тексерілді"],
  short: ["№", "Мәтін"],
  quiz: ["Сұрақ", "Жауаптар (| арқылы)", "Дұрыс жауап №", "Тексерілді"],
  /** «Сөз» is read-only (the word at «Сөзден кейін №»); the number is the source of truth. */
  hidden: ["Түрі (нысан/құпия)", "Абзац №", "Сөзден кейін №", "Сөз", "Белгі", "Аты / Қай ертегіге", "Тексерілді"],
  know: ["Іздеу сөзі", "Сурет файлы", "Автор, лицензия", "Мәтін", "Тексерілді"],
  fixes: ["Абзац №", "Бұрын", "Кейін", "Себебі", "Қабылдау"],
  glossary: [
    "id", "Сөз", "Халық", "Түрі", "Қазақша", "Өзбекше", "Татарша", "Қырғызша",
    "Мағынасы", "Ұқсас", "Негізгі", "Грамматика", "Қазақ мақалы", "Тексерілді",
  ],
} as const;

export const KIND_HIDDEN = "нысан";
export const KIND_SECRET = "құпия";
export const YES = "иә";
export const FIX_FILL = "FFFFF3C4";
/** Font of read-only cells (AI notes, the hidden-object word). */
export const READ_ONLY_FONT = { italic: true, color: { argb: "FF6E5E4E" } } as const;

/** Child-facing warning pre-filled in «Ескерту» (the team can clear it). */
export const SAD_WARNING = "Бұл мұңды ертегі";
export const WARNINGS: Record<string, string> = {
  "uz-laylak-tulki": SAD_WARNING,
  "tt-ugi-kyz": SAD_WARNING,
  "tt-bayansylu": SAD_WARNING,
};

export const PEOPLE_NAME = { kz: "Қазақ", uz: "Өзбек", tt: "Татар", kg: "Қырғыз" } as const;
export const KIND_NAME = { word: "сөз", phrase: "тіркес", proverb: "мақал" } as const;
