import { z } from "zod";

// The pre/post test (spec §7): one frozen file per version, content/tests/<version>.json, built by
// `npm run test:build` from the glossary. The same questions are used for pre and post; only the
// question and option order is shuffled per attempt (on the server).

/** The test version every new result is stored with. */
export const TEST_VERSION = "v1";
export const OPTION_COUNT = 4;

export const TestKindSchema = z.enum(["pre", "post"]);
export type TestKind = z.infer<typeof TestKindSchema>;

const norm = (s: string) => s.trim().toLowerCase();

export const TestQuestionSchema = z
  .object({
    id: z.string().min(1),
    /** Kazakh question text; the asked word is between asterisks: «Өзбекше *сув* қазақша қалай?». */
    text: z.string().min(1),
    options: z.array(z.string().trim().min(1)).length(OPTION_COUNT),
    /** Index of the right option in `options` (the file order, not the order a child sees). */
    answer: z.number().int().min(0).max(OPTION_COUNT - 1),
  })
  .refine((q) => new Set(q.options.map(norm)).size === q.options.length, {
    message: "options must be distinct",
    path: ["options"],
  });
export type TestQuestion = z.infer<typeof TestQuestionSchema>;

export const TestFileSchema = z
  .object({
    version: z.string().regex(/^v\d+$/),
    questions: z.array(TestQuestionSchema).min(1),
  })
  .refine((t) => new Set(t.questions.map((q) => q.id)).size === t.questions.length, {
    message: "question ids must be unique",
    path: ["questions"],
  });
export type TestFile = z.infer<typeof TestFileSchema>;
