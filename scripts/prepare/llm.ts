import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { z } from "zod";

/** One structured call: the model must answer with JSON matching `schema`. */
export interface LlmClient {
  parse<T>(args: { system: string; user: string; schema: z.ZodType<T> }): Promise<T>;
}

export const MODEL = "claude-opus-5-5";

/**
 * Real client. Credentials come from ANTHROPIC_API_KEY or an `ant auth login` profile;
 * the SDK raises its own authentication error on the first request when none is configured.
 */
export function anthropicLlm(client: Anthropic = new Anthropic()): LlmClient {
  return {
    async parse<T>({ system, user, schema }: { system: string; user: string; schema: z.ZodType<T> }) {
      const response = await client.messages.parse({
        model: MODEL,
        max_tokens: 16000,
        system,
        messages: [{ role: "user", content: user }],
        output_config: { effort: "high", format: zodOutputFormat(schema) },
      });
      const label = schema.description ?? "output";
      if (response.stop_reason === "refusal") {
        throw new Error(`Claude refused the "${label}" request`);
      }
      if (response.parsed_output == null) {
        throw new Error(`Claude returned no parsable "${label}" output (stop_reason: ${response.stop_reason})`);
      }
      return response.parsed_output as T;
    },
  };
}
