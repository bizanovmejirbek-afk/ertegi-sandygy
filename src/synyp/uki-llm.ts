import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { UkiBilledError, type UkiLlm } from "./uki";

export const UKI_MODEL = "claude-haiku-5-5";

/** Real Claude client for «Ақылды үкі». Throws on refusal, a cut answer or an empty answer. */
export function anthropicUki(apiKey: string): UkiLlm {
  const client = new Anthropic({ apiKey, maxRetries: 1, timeout: 30_000 });
  return async ({ system, user }) => {
    const res = await client.messages.create({
      model: UKI_MODEL,
      max_tokens: 700,
      thinking: { type: "disabled" },
      system,
      messages: [{ role: "user", content: user }],
    });
    const used = [res.usage.input_tokens, res.usage.output_tokens] as const;
    if (res.stop_reason !== "end_turn" && res.stop_reason !== "stop_sequence") {
      throw new UkiBilledError(String(res.stop_reason), ...used);
    }
    const text = res.content
      .flatMap((b) => (b.type === "text" ? [b.text] : []))
      .join("")
      .trim();
    if (!text) throw new UkiBilledError("empty", ...used);
    return { text, inputTokens: res.usage.input_tokens, outputTokens: res.usage.output_tokens };
  };
}

/** Fake client for e2e (UKI_FAKE=1); never used in production. */
export const fakeUki: UkiLlm = async () => ({
  text: "Жарайсың! Бұл — сынақ жауабы.",
  inputTokens: 100,
  outputTokens: 20,
});
