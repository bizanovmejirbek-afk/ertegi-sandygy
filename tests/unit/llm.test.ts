import { describe, it, expect, vi } from "vitest";
import { mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { anthropicLlm, cacheKey, formatTotals, MaxTokensError, MODEL, Usage, type CallLog } from "../../scripts/prepare/llm";

const Schema = z.object({ answer: z.string() }).describe("test");

type Reply = { stop_reason: string; parsed_output: unknown; usage?: { input_tokens: number; output_tokens: number } };

/** A stand-in for the SDK client: only `messages.parse` is used. */
function stub(...replies: Reply[]) {
  const parse = vi.fn(async () => {
    const r = replies.length > 1 ? replies.shift()! : replies[0];
    return { usage: { input_tokens: 100, output_tokens: 20 }, ...r };
  });
  return { client: { messages: { parse } } as unknown as Anthropic, parse };
}

const ask = { system: "sys", user: "user", schema: Schema };

describe("anthropicLlm", () => {
  it("returns the parsed output and reports the token usage of the call", async () => {
    const { client, parse } = stub({ stop_reason: "end_turn", parsed_output: { answer: "иә" } });
    const calls: CallLog[] = [];
    const llm = anthropicLlm(client, { onCall: (c) => calls.push(c) });
    await expect(llm.parse(ask)).resolves.toEqual({ answer: "иә" });
    expect(parse).toHaveBeenCalledOnce();
    expect(parse.mock.calls[0]).toMatchObject([{ model: MODEL, max_tokens: 16000, system: "sys" }]);
    expect(calls).toEqual([{ label: "test", inputTokens: 100, outputTokens: 20, cached: false }]);
  });

  it("throws on a refusal", async () => {
    const { client } = stub({ stop_reason: "refusal", parsed_output: null });
    await expect(anthropicLlm(client).parse(ask)).rejects.toThrow(/refused the "test" request/);
  });

  it("throws when there is no parsed output", async () => {
    const { client } = stub({ stop_reason: "end_turn", parsed_output: null });
    await expect(anthropicLlm(client).parse(ask)).rejects.toThrow(/no parsable "test" output \(stop_reason: end_turn\)/);
  });

  it("throws MaxTokensError when the answer was cut at max_tokens", async () => {
    const { client } = stub({ stop_reason: "max_tokens", parsed_output: null });
    await expect(anthropicLlm(client).parse(ask)).rejects.toBeInstanceOf(MaxTokensError);
  });

  it("caches results on disk: a re-run pays nothing for calls already made", async () => {
    const dir = path.join(mkdtempSync(path.join(tmpdir(), "llm-cache-")), ".llm-cache");
    const { client, parse } = stub({ stop_reason: "end_turn", parsed_output: { answer: "бір" } });
    const calls: CallLog[] = [];
    const first = anthropicLlm(client, { cacheDir: dir, onCall: (c) => calls.push(c) });
    await first.parse(ask);
    // A new client (a new run) with the same prompt reads the cache.
    const second = anthropicLlm(client, { cacheDir: dir, onCall: (c) => calls.push(c) });
    await expect(second.parse(ask)).resolves.toEqual({ answer: "бір" });
    expect(parse).toHaveBeenCalledOnce();
    expect(calls.map((c) => c.cached)).toEqual([false, true]);
    expect(calls[1]).toMatchObject({ inputTokens: 0, outputTokens: 0 });
    // A different prompt is a different key.
    await second.parse({ ...ask, user: "other" });
    expect(parse).toHaveBeenCalledTimes(2);
    expect(readdirSync(dir)).toHaveLength(2);
  });

  it("ignores a broken cache entry and never caches a failed call", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "llm-cache-"));
    writeFileSync(path.join(dir, `${cacheKey(MODEL, "sys", "user", "test")}.json`), "{ not json");
    const { client, parse } = stub(
      { stop_reason: "max_tokens", parsed_output: null },
      { stop_reason: "end_turn", parsed_output: { answer: "екі" } },
    );
    const llm = anthropicLlm(client, { cacheDir: dir });
    await expect(llm.parse(ask)).rejects.toBeInstanceOf(MaxTokensError);
    await expect(llm.parse(ask)).resolves.toEqual({ answer: "екі" });
    await expect(llm.parse(ask)).resolves.toEqual({ answer: "екі" });
    expect(parse).toHaveBeenCalledTimes(2);
  });

  it("bypasses the cache without a cacheDir (--no-cache)", async () => {
    const { client, parse } = stub({ stop_reason: "end_turn", parsed_output: { answer: "үш" } });
    const llm = anthropicLlm(client);
    await llm.parse(ask);
    await llm.parse(ask);
    expect(parse).toHaveBeenCalledTimes(2);
  });
});

describe("Usage", () => {
  it("keeps a per-tale and a run total", () => {
    const u = new Usage();
    u.beginTale();
    u.record({ label: "a", inputTokens: 1000, outputTokens: 200, cached: false });
    u.record({ label: "b", inputTokens: 0, outputTokens: 0, cached: true });
    u.beginTale();
    u.record({ label: "c", inputTokens: 500, outputTokens: 50, cached: false });
    expect(u.tale).toEqual({ calls: 1, cached: 0, inputTokens: 500, outputTokens: 50 });
    expect(u.total).toEqual({ calls: 3, cached: 1, inputTokens: 1500, outputTokens: 250 });
    expect(formatTotals(u.total)).toBe("3 calls (1 cached), 1,500 input + 250 output tokens");
  });
});

describe("pickModel", () => {
  it("defaults to opus and accepts short names", async () => {
    const { pickModel } = await import("../../scripts/prepare/llm");
    expect(pickModel(undefined)).toBe("claude-opus-5-5");
    expect(pickModel("")).toBe("claude-opus-5-5");
    expect(pickModel("Haiku")).toBe("claude-haiku-5-5");
    expect(pickModel("sonnet")).toBe("claude-sonnet-5-5");
    expect(() => pickModel("gpt")).toThrow(/PREPARE_MODEL/);
  });
});

describe("pickEffort", () => {
  it("defaults to medium and validates", async () => {
    const { pickEffort } = await import("../../scripts/prepare/llm");
    expect(pickEffort(undefined)).toBe("medium");
    expect(pickEffort("HIGH")).toBe("high");
    expect(() => pickEffort("max")).toThrow(/PREPARE_EFFORT/);
  });
});
