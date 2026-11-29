import "server-only";
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { TestKindSchema, type TestFile, type TestKind } from "@/content/test-schema";
import { badRequest, guardGet, guardPost } from "./game-handlers";
import { json } from "./handlers";
import type { Store } from "./store";

// The pre/post test API (spec §7). GET deals a fresh shuffle of the frozen test and signs it in a
// token; POST maps the child's choices back through that shuffle and scores them on the server.
// No points; the child never gets the score back.

export const ALREADY_TAKEN = "Сен бұл тестті тапсырдың.";
export const NOTHING_DUE = "Қазір тапсыратын тест жоқ.";
/** A shuffle is valid for 2 hours after GET. */
export const TOKEN_TTL_MS = 2 * 60 * 60 * 1000;

export type TestDeps = { secret: string | null; test: TestFile };

/** What the token signs: which child, which test, and the order the child saw. */
const PayloadSchema = z.object({
  sid: z.string(),
  kind: TestKindSchema,
  version: z.string(),
  /** Question ids in the displayed order. */
  order: z.array(z.string()),
  /** Per displayed question: opts[i][p] = original index of the option shown at position p. */
  opts: z.array(z.array(z.number().int())),
  iat: z.number(),
});
type Payload = z.infer<typeof PayloadSchema>;

const PostBody = z.object({
  kind: TestKindSchema,
  token: z.string().min(1).max(8000),
  choices: z.array(z.number().int().min(0).max(20)).max(200),
});

// Domain-separated from the session cookie, which uses the same secret and the same body.sig shape.
const mac = (body: string, secret: string) => createHmac("sha256", secret).update(`test:${body}`).digest();

function sign(p: Payload, secret: string): string {
  const body = Buffer.from(JSON.stringify(p)).toString("base64url");
  return `${body}.${mac(body, secret).toString("base64url")}`;
}

function verify(token: string, secret: string): Payload | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expected = mac(body, secret);
  const given = Buffer.from(sig, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const p = PayloadSchema.safeParse(JSON.parse(Buffer.from(body, "base64url").toString("utf8")));
    return p.success ? p.data : null;
  } catch {
    return null;
  }
}

/** Fisher–Yates with crypto randomness: a child cannot predict the order. */
function permutation(n: number): number[] {
  const a = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const isPermutation = (xs: number[], n: number) =>
  xs.length === n && new Set(xs).size === n && xs.every((x) => x >= 0 && x < n);

/** "pre" until a pre result of this version exists; then "post" while the class has it open; else null. */
async function dueFor(store: Store, studentId: string, classId: string, version: string): Promise<TestKind | null> {
  const [tests, cls] = await Promise.all([store.testsOf(studentId), store.classById(classId)]);
  const taken = (k: TestKind) => tests.some((t) => t.kind === k && t.testVersion === version);
  if (!taken("pre")) return "pre";
  if (cls?.postTestOpen && !taken("post")) return "post";
  return null;
}

/** GET /api/test → {due, version} and, when a test is due, the shuffled questions (no answers) and the token. */
export async function testGetHandler(store: Store | null, req: Request, now: Date, deps: TestDeps) {
  const g = await guardGet(store, req, now, deps);
  if (!g.ok) return g.res;
  const { studentId, classId } = g.student;
  const { version, questions } = deps.test;
  const due = await dueFor(store!, studentId, classId, version);
  if (!due) return json({ due: null, version });

  const order = permutation(questions.length).map((i) => questions[i]);
  const opts = order.map((q) => permutation(q.options.length));
  const token = sign(
    { sid: studentId, kind: due, version, order: order.map((q) => q.id), opts, iat: now.getTime() },
    deps.secret!,
  );
  return json({
    due,
    version,
    questions: order.map((q, i) => ({ id: q.id, text: q.text, options: opts[i].map((o) => q.options[o]) })),
    token,
  });
}

/** POST /api/test {kind, token, choices}: choices are displayed option positions, one per displayed question. */
export async function testPostHandler(store: Store | null, req: Request, now: Date, deps: TestDeps) {
  const g = await guardPost(store, req, now, deps, PostBody);
  if (!g.ok) return g.res;
  const { studentId, classId } = g.student;
  const { kind, token, choices } = g.body;
  const { version, questions } = deps.test;

  const p = verify(token, deps.secret!);
  const age = p ? now.getTime() - p.iat : -1;
  if (!p || p.sid !== studentId || p.kind !== kind || p.version !== version || age < 0 || age >= TOKEN_TTL_MS) {
    return badRequest();
  }
  const byId = new Map(questions.map((q, i) => [q.id, i]));
  const order = p.order.map((id) => byId.get(id));
  if (
    order.length !== questions.length ||
    new Set(order).size !== questions.length ||
    order.some((i) => i === undefined) ||
    p.opts.length !== order.length ||
    choices.length !== order.length
  ) {
    return badRequest();
  }
  // answers[original question index] = original option index
  const answers: number[] = new Array(questions.length);
  for (let i = 0; i < order.length; i++) {
    const q = questions[order[i]!];
    const perm = p.opts[i];
    if (!isPermutation(perm, q.options.length) || choices[i] >= q.options.length) return badRequest();
    answers[order[i]!] = perm[choices[i]];
  }

  const tests = await store!.testsOf(studentId);
  if (tests.some((t) => t.kind === kind && t.testVersion === version)) return json({ message: ALREADY_TAKEN }, 409);
  if (kind === "post" && (await dueFor(store!, studentId, classId, version)) !== "post") {
    return json({ message: NOTHING_DUE }, 409);
  }
  const score = answers.filter((a, i) => a === questions[i].answer).length;
  if (!(await store!.saveTest(studentId, kind, version, answers, score, questions.length))) {
    return json({ message: ALREADY_TAKEN }, 409);
  }
  return json({ ok: true });
}
