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
  title: "Атауы",
  titleKk: "Атауы қазақша",
  warning: "Ескерту",
  coverSrc: "Мұқаба файлы",
  coverCredit: "Мұқаба авторы",
  shortVerified: "Қысқа нұсқа тексерілді",
} as const;
export const GENERAL_ORDER = [
  GENERAL.title,
  GENERAL.titleKk,
  GENERAL.warning,
  GENERAL.coverSrc,
  GENERAL.coverCredit,
  GENERAL.shortVerified,
];
/** Prefix of the read-only rows that show the preparation warnings. */
export const AI_WARNING_PREFIX = "Ескерту ЖИ: ";

export const HEAD = {
  text: ["№", "Түпнұсқа", "Қазақша аударма", "Тексерілді"],
  short: ["№", "Мәтін"],
  quiz: ["Сұрақ", "Жауаптар (| арқылы)", "Дұрыс жауап №", "Тексерілді"],
  hidden: ["Түрі (нысан/құпия)", "Абзац №", "Сөзден кейін №", "Белгі", "Аты / Қай ертегіге", "Тексерілді"],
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

export const PEOPLE_NAME = { kz: "Қазақ", uz: "Өзбек", tt: "Татар", kg: "Қырғыз" } as const;
export const KIND_NAME = { word: "сөз", phrase: "тіркес", proverb: "мақал" } as const;
