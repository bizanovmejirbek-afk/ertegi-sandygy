import type { Tale } from "@/content/schema";

/** System prompt of «Ақылды үкі» (exact text, plan Global Constraints). */
export const UKI_SYSTEM =
  "Сен — «Ақылды үкі», 10–12 жасар балаларға арналған мейірімді қазақ тілі мұғалімісің. " +
  "Бала ертегіні өз сөзімен қазақша қысқаша айтып берді. Жауабыңды жай, мейірімді қазақ тілінде, " +
  "5–7 қысқа сөйлеммен жаз: 1) бала ертегіні түсінді ме, бір сөйлеммен айт; 2) жақсы жазған бір нәрсені мақта; " +
  "3) ең көбі екі тілдік қатені жұмсақ түсіндір (емле, жалғау, сөз тәртібі); 4) «Былай жазсаң да болады:» деп " +
  "түзетілген нұсқасын бер. Бала басқа тақырыпқа жазса немесе әдепсіз сөз жазса, ертегіні өз сөзімен айтып " +
  "беруін мейірімді түрде сұра. Баланың атын сұрама. Тек осы ертегі туралы айт.";

/** At most this many characters of the tale go into one request (Аяз би is ~27k). */
export const TALE_CAP = 24_000;
export const RETELL_MIN = 10;
export const RETELL_MAX = 400;

/** The child's text, trimmed and with spaces collapsed; null when shorter than 10 or longer than 400. */
export function cleanRetelling(raw: string): string | null {
  const text = raw.replace(/\s+/g, " ").trim();
  return text.length >= RETELL_MIN && text.length <= RETELL_MAX ? text : null;
}

/** The request is built from the tale JSON on the server; the client only sends the slug and its own text. */
export function buildRetelling(tale: Tale, text: string): { system: string; user: string } {
  const full = tale.paragraphs.map((p) => p.tokens.map((t) => t.t).join("")).join("\n\n");
  const taleText = full.length > TALE_CAP ? full.slice(0, TALE_CAP) : full;
  return {
    system: UKI_SYSTEM,
    user: `Ертегі: ${tale.title}\n\n${taleText}\n\nБаланың мәтіні: «${text}»\n\nБаланың мәтініне жауап бер.`,
  };
}
