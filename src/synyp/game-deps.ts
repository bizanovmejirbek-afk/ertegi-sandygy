import "server-only";
import type { GameDeps } from "./game-handlers";
import { glossaryAll, glossaryEntry } from "./glossary";
import { sessionSecret } from "./session";
import { game } from "./tale-facts";

/** The game API wired to the real tale content, glossary and SESSION_SECRET. */
export function liveDeps(): GameDeps {
  return { game, secret: sessionSecret(), glossaryEntry, glossaryAll };
}
