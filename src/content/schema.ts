import { z } from "zod";

export const PeopleSchema = z.enum(["kz", "uz", "tt", "kg"]);
export type People = z.infer<typeof PeopleSchema>;

export const TokenSchema = z.object({
  t: z.string(),
  w: z.boolean(),
  lemmaId: z.string().optional(),
});
export type Token = z.infer<typeof TokenSchema>;

export const ParagraphSchema = z.object({
  tokens: z.array(TokenSchema),
  kk: z.string().optional(),
});
export type Paragraph = z.infer<typeof ParagraphSchema>;

export const UnitSchema = z
  .object({
    id: z.string(),
    para: z.number().int().nonnegative(),
    from: z.number().int().nonnegative(),
    to: z.number().int().nonnegative(),
    lemmaId: z.string(),
  })
  .refine((u) => u.from <= u.to, { message: "from must be <= to", path: ["from"] });
export type Unit = z.infer<typeof UnitSchema>;

export const HiddenSchema = z.object({
  id: z.string(),
  para: z.number().int().nonnegative(),
  after: z.number().int().nonnegative(),
  icon: z.string(),
  nameKk: z.string(),
});
export type Hidden = z.infer<typeof HiddenSchema>;

export const SecretSchema = z.object({
  id: z.string(),
  para: z.number().int().nonnegative(),
  after: z.number().int().nonnegative(),
  toSlug: z.string(),
});
export type Secret = z.infer<typeof SecretSchema>;

export const QuizItemSchema = z
  .object({
    id: z.string(),
    q: z.string(),
    options: z.array(z.string()),
    answer: z.number().int(),
  })
  .refine((q) => q.answer >= 0 && q.answer < q.options.length, {
    message: "answer must index into options",
    path: ["answer"],
  });
export type QuizItem = z.infer<typeof QuizItemSchema>;

export const KnowCardSchema = z.object({
  image: z.string(),
  credit: z.string(),
  textKk: z.string(),
});
export type KnowCard = z.infer<typeof KnowCardSchema>;

export const TaleSchema = z.object({
  slug: z.string(),
  people: PeopleSchema,
  title: z.string(),
  /** Kazakh title; present only when the team verified it («Атауы қазақша тексерілді»). */
  titleKk: z.string().optional(),
  readingMinutes: z.number(),
  warning: z.string().optional(),
  twinOf: z.string().optional(),
  cover: z.object({ src: z.string(), credit: z.string() }).optional(),
  collectorNote: z.string().optional(),
  paragraphs: z.array(ParagraphSchema),
  short: z.array(ParagraphSchema).optional(),
  units: z.array(UnitSchema),
  hidden: z.array(HiddenSchema),
  secrets: z.array(SecretSchema),
  quiz: z.array(QuizItemSchema),
  know: z.array(KnowCardSchema),
});
export type Tale = z.infer<typeof TaleSchema>;

export const GlossaryEntrySchema = z.object({
  id: z.string(),
  lemma: z.string(),
  people: PeopleSchema,
  kind: z.enum(["word", "phrase", "proverb"]),
  kk: z.string(),
  uz: z.string(),
  tt: z.string(),
  kg: z.string(),
  meaningKk: z.string(),
  cognate: z.boolean(),
  key: z.boolean(),
  verified: z.boolean(),
  grammarNote: z.string().optional(),
  proverbKk: z.string().optional(),
});
export type GlossaryEntry = z.infer<typeof GlossaryEntrySchema>;

export const GlossarySchema = z.record(z.string(), GlossaryEntrySchema);
export type Glossary = z.infer<typeof GlossarySchema>;
