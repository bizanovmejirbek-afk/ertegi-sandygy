import "server-only";
import type { GameDeps } from "./game-handlers";
import { glossaryAll, glossaryEntry } from "./glossary";
import { sessionSecret } from "./session";
import { getAllTales } from "@/lib/content";
import { contentFacts, game } from "./tale-facts";
import { TEST_VERSION } from "@/content/test-schema";

/** The game API wired to the real tale content, glossary and SESSION_SECRET. */
export function liveDeps(): GameDeps {
  return {
    game,
    secret: sessionSecret(),
    glossaryEntry,
    glossaryAll,
    facts: contentFacts,
    taleTitles: async () => Object.fromEntries((await getAllTales()).map((t) => [t.slug, t.title])),
    testVersion: TEST_VERSION,
  };
}
