import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { z } from "zod";

/** One structured call: the model must answer with JSON matching `schema`. */
export interface LlmClient {
  parse<T>(args: { system: string; user: string; schema: z.ZodType<T> }): Promise<T>;
}

/** Short names accepted in PREPARE_MODEL (.env or shell). Default: the most accurate model. */
export const MODELS = {
  opus: "claude-opus-5-5",
  sonnet: "claude-sonnet-5-5",
  haiku: "claude-haiku-5-5",
} as const;

export function pickModel(name: string | undefined): string {
  const key = (name ?? "opus").trim().toLowerCase() || "opus";
  const model = MODELS[key as keyof typeof MODELS];
  if (!model) throw new Error(`PREPARE_MODEL must be one of ${Object.keys(MODELS).join(", ")} (got «${name}»)`);
  return model;
}

export const MODEL = pickModel(process.env.PREPARE_MODEL);

const EFFORTS = ["low", "medium", "high"] as const;
/** Thinking depth (PREPARE_EFFORT). Thinking is billed as output, so "medium" keeps cost down. */
export function pickEffort(name: string | undefined): (typeof EFFORTS)[number] {
  const v = (name ?? "medium").trim().toLowerCase() || "medium";
  if (!(EFFORTS as readonly string[]).includes(v)) throw new Error(`PREPARE_EFFORT must be one of ${EFFORTS.join(", ")} (got «${name}»)`);
  return v as (typeof EFFORTS)[number];
}
export const EFFORT = pickEffort(process.env.PREPARE_EFFORT);
export const MAX_TOKENS = 16000;

/** The answer was cut at max_tokens; the caller may retry with a smaller request. */
export class MaxTokensError extends Error {}

/** One call as the run log shows it. A cache hit costs nothing. */
export type CallLog = { label: string; inputTokens: number; outputTokens: number; cached: boolean };

export type Totals = { calls: number; cached: number; inputTokens: number; outputTokens: number };
const zero = (): Totals => ({ calls: 0, cached: 0, inputTokens: 0, outputTokens: 0 });
const add = (t: Totals, c: CallLog) => {
  t.calls++;
  if (c.cached) t.cached++;
  t.inputTokens += c.inputTokens;
  t.outputTokens += c.outputTokens;
};

/** Token totals of the current tale and of the whole run. */
export class Usage {
  tale: Totals = zero();
  total: Totals = zero();
  beginTale() {
    this.tale = zero();
  }
  record(c: CallLog) {
    add(this.tale, c);
    add(this.total, c);
  }
}

const n = (x: number) => x.toLocaleString("en-US");
export const formatTotals = (t: Totals) =>
  `${t.calls} call${t.calls === 1 ? "" : "s"} (${t.cached} cached), ${n(t.inputTokens)} input + ${n(t.outputTokens)} output tokens`;

/** Cache key of a call: everything that decides the answer. */
export const cacheKey = (model: string, system: string, user: string, schemaName: string) =>
  createHash("sha256").update(JSON.stringify([model, system, user, schemaName])).digest("hex");

export type AnthropicLlmOptions = {
  /** Folder for cached answers (content/.llm-cache). Without it nothing is cached (`--no-cache`). */
  cacheDir?: string;
  /** Called once per call, with its token usage (cache hits as `cached`). */
  onCall?: (c: CallLog) => void;
};

/**
 * Real client. Credentials come from ANTHROPIC_API_KEY or an `ant auth login` profile;
 * the SDK raises its own authentication error on the first request when none is configured.
 * Successful answers are cached on disk, so a re-run after a failure pays only for the calls
 * that did not succeed before.
 */
export function anthropicLlm(client: Anthropic = new Anthropic(), opts: AnthropicLlmOptions = {}): LlmClient {
  const { cacheDir, onCall } = opts;
  return {
    async parse<T>({ system, user, schema }: { system: string; user: string; schema: z.ZodType<T> }) {
      const label = schema.description ?? "output";
      const file = cacheDir ? path.join(cacheDir, `${cacheKey(`${MODEL}:${EFFORT}`, system, user, label)}.json`) : undefined;
      if (file && existsSync(file)) {
        try {
          const hit = schema.safeParse(JSON.parse(readFileSync(file, "utf8")).output);
          if (hit.success) {
            onCall?.({ label, inputTokens: 0, outputTokens: 0, cached: true });
            return hit.data;
          }
        } catch {
          // A broken cache entry is ignored and overwritten below.
        }
      }

      const response = await client.messages.parse({
        model: MODEL,
        max_tokens: MAX_TOKENS,
        system,
        messages: [{ role: "user", content: user }],
        output_config: { effort: EFFORT, format: zodOutputFormat(schema) },
      });
      onCall?.({
        label,
        inputTokens: response.usage?.input_tokens ?? 0,
        outputTokens: response.usage?.output_tokens ?? 0,
        cached: false,
      });
      if (response.stop_reason === "refusal") {
        throw new Error(`Claude refused the "${label}" request`);
      }
      if (response.stop_reason === "max_tokens") {
        throw new MaxTokensError(`the "${label}" answer was cut at max_tokens (${MAX_TOKENS})`);
      }
      if (response.parsed_output == null) {
        throw new Error(`Claude returned no parsable "${label}" output (stop_reason: ${response.stop_reason})`);
      }
      if (file) {
        mkdirSync(path.dirname(file), { recursive: true });
        const tmp = `${file}.${process.pid}.tmp`;
        writeFileSync(tmp, JSON.stringify({ model: MODEL, label, output: response.parsed_output }) + "\n", "utf8");
        renameSync(tmp, file);
      }
      return response.parsed_output as T;
    },
  };
}
