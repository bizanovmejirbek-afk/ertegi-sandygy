import "server-only";
import type { Glossary, GlossaryEntry } from "@/content/schema";
import { getGlossary } from "@/lib/content";

// The glossary file does not change in a production build: read it once there (a failed read is
// not cached). Dev re-reads it on every call to pick up imports, like tale-facts.
let cached: Promise<Glossary> | null = null;
function load(): Promise<Glossary> {
  if (process.env.NODE_ENV !== "production") return getGlossary();
  if (!cached) {
    cached = getGlossary();
    cached.catch(() => {
      cached = null;
    });
  }
  return cached;
}

/** The whole server glossary (the word game draws its wrong options from it). */
export function glossaryAll(): Promise<Glossary> {
  return load();
}

/** The server glossary entry for a lemma id, or null (own keys only: "__proto__" is not an entry). */
export async function glossaryEntry(lemmaId: string): Promise<GlossaryEntry | null> {
  const all = await load();
  return Object.hasOwn(all, lemmaId) ? all[lemmaId] : null;
}
