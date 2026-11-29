import type { TestKind } from "@/content/test-schema";
import type { Store } from "./store";

/**
 * Which test the child must take now (spec §7): "pre" until a pre result of this version exists;
 * then "post" while the class has it open and no post result exists; else null. The one rule for
 * /api/test, /api/men and the game routes.
 */
export async function testDue(store: Store, studentId: string, classId: string, version: string): Promise<TestKind | null> {
  const [tests, cls] = await Promise.all([store.testsOf(studentId), store.classById(classId)]);
  const taken = (k: TestKind) => tests.some((t) => t.kind === k && t.testVersion === version);
  if (!taken("pre")) return "pre";
  if (cls?.postTestOpen && !taken("post")) return "post";
  return null;
}
