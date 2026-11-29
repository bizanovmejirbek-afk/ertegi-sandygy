import "server-only";
import v1 from "../../content/tests/v1.json";
import { TEST_VERSION, TestFileSchema, type TestFile } from "@/content/test-schema";
import { sessionSecret } from "./session";
import type { TestDeps } from "./test-handlers";

// The frozen test is bundled with the server code (content/tests/v1.json is committed), so it is
// the same file for every reader, whatever CONTENT_DIR says.
let parsed: TestFile | null = null;
function currentTest(): TestFile {
  if (!parsed) {
    const t = TestFileSchema.parse(v1);
    if (t.version !== TEST_VERSION) throw new Error(`content/tests/v1.json has version ${t.version}`);
    parsed = t;
  }
  return parsed;
}

export function liveTestDeps(): TestDeps {
  return { secret: sessionSecret(), test: currentTest() };
}
