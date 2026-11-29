// Badge ids and their Kazakh titles. Client-safe: the reader shows «Жаңа белгіше: …!» with these,
// the server (src/synyp/game.ts) awards them.
export const BADGES = {
  "soz-anshysy": "Сөз аңшысы",
  "tort-halyq": "Төрт халықтың ертегішісі",
  egizder: "Егіздерді тапқан",
  "qupiya-izdeushi": "Құпия іздеуші",
  "zerek-koz": "Зерек көз",
} as const satisfies Record<string, string>;
export type BadgeId = keyof typeof BADGES;

/** Title for a badge id; an unknown id (newer server) is shown as is. */
export const badgeTitle = (id: string): string => (Object.hasOwn(BADGES, id) ? BADGES[id as BadgeId] : id);

/** How to earn each badge, shown greyed on «Сыныбым» until it is earned. */
export const BADGE_RULES = {
  "soz-anshysy": "50 сөз жина",
  "tort-halyq": "Әр халықтың бір ертегісін оқы",
  egizder: "Егіз ертегінің екеуін де оқы",
  "qupiya-izdeushi": "10 құпия тап",
  "zerek-koz": "Бір ертегідегі барлық жасырын нысанды тап",
} as const satisfies Record<BadgeId, string>;
