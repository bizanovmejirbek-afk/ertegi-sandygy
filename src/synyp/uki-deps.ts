import "server-only";
import { getTale } from "@/lib/content";
import { TEST_VERSION } from "@/content/test-schema";
import { sessionSecret } from "./session";
import { anthropicUki, fakeUki } from "./uki-llm";
import type { UkiRouteDeps } from "./uki-handlers";

/**
 * The owl wired to real content. No ANTHROPIC_API_KEY → llm null (owl off, nothing sent to Claude).
 * UKI_FAKE=1 (e2e only) uses a canned answer and is refused on Vercel production, like SYNYP_STORE=memory.
 */
export function ukiDeps(): UkiRouteDeps {
  let llm = null;
  if (process.env.UKI_FAKE === "1") {
    if (process.env.NODE_ENV === "production" && process.env.VERCEL) {
      throw new Error("UKI_FAKE=1 is not allowed in production on Vercel");
    }
    llm = fakeUki;
  } else if (process.env.ANTHROPIC_API_KEY?.trim()) {
    llm = anthropicUki(process.env.ANTHROPIC_API_KEY.trim());
  }
  return { secret: sessionSecret(), testVersion: TEST_VERSION, llm, tale: getTale };
}
