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
