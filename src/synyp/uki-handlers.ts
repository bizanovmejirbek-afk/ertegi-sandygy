import "server-only";
import { z } from "zod";
import type { Tale } from "@/content/schema";
import { guardGet, guardPost } from "./game-handlers";
import { json, notConnected } from "./handlers";
import { clientIp, limited, RATE_MESSAGE } from "./rate-limit";
import type { Store } from "./store";
import { testDue } from "./test-due";
import { almatyDay, askUki, UKI_MESSAGES, type UkiLlm, type UkiReason } from "./uki";

export type UkiRouteDeps = {
  secret: string | null;
  testVersion: string;
  /** null when ANTHROPIC_API_KEY is not set: the owl is off and nothing is ever sent to Claude. */
  llm: UkiLlm | null;
  tale(slug: string): Promise<Tale | null>;
};

const AskBody = z.object({ slug: z.string().regex(/^[a-z0-9-]+$/).max(80), text: z.string().max(2000) });

const STATUS: Record<UkiReason, number> = { limit: 429, failed: 502, bad: 400, "not-read": 409 };

/** GET /api/uki → { enabled, left } for the logged-in child. */
export async function ukiStatusHandler(store: Store | null, req: Request, now: Date, deps: UkiRouteDeps) {
  const g = await guardGet(store, req, now, deps);
  if (!g.ok) return g.res;
  const { studentId, classId } = g.student;
  const cls = await store!.classById(classId);
  if (!deps.llm || !cls || (await testDue(store!, studentId, classId, deps.testVersion)) === "pre") {
    return json({ enabled: false, left: 0 });
  }
  const used = await store!.aiCallsCount({ studentId, day: almatyDay(now) });
  const left = Math.max(0, cls.aiStudentLimit - used);
  // Enabled while the class allows the owl at all; with 0 tries left the owl says «ертең кел».
  return json({ enabled: cls.aiStudentLimit > 0, left });
}

/** POST /api/uki { slug, text } → { text, left } or { message }. */
export async function ukiAskHandler(store: Store | null, req: Request, now: Date, deps: UkiRouteDeps) {
  if (!deps.llm) return notConnected();
  const g = await guardPost(store, req, now, deps, AskBody);
  if (!g.ok) return g.res;
  if (await limited(store!, `uki:${clientIp(req)}`, 300, 10 * 60_000, now.getTime())) {
    return json({ message: RATE_MESSAGE }, 429);
  }
  const { studentId, classId } = g.student;
  if ((await testDue(store!, studentId, classId, deps.testVersion)) === "pre") {
    return json({ message: "Алдымен тестті тапсыр." }, 409);
  }
  const r = await askUki(store!, { llm: deps.llm, tale: deps.tale, now }, { studentId, classId }, g.body);
  if (r.ok) return json({ text: r.text, left: r.left });
  return json({ message: UKI_MESSAGES[r.reason] }, STATUS[r.reason]);
}
