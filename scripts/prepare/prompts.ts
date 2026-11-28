import { z } from "zod";
import type { People } from "../../src/content/schema";

/*
 * Prompts and the structured-output schemas for every Claude call in `prepareTale`.
 * System prompts are English; every field a child will read is Kazakh Cyrillic.
 * Schemas stay JSON-schema friendly (no refinements/transforms); `prepareTale`
 * validates indexes and counts itself. Each schema's description names the call.
 */

export const PEOPLE_NAME: Record<People, string> = {
  kz: "Kazakh",
  uz: "Uzbek",
  tt: "Tatar",
  kg: "Kyrgyz",
};

const CONTEXT = `You help prepare a website of folk tales for Kazakh schoolchildren aged 9-12. \
Children read tales of four Turkic peoples (Kazakh, Uzbek, Tatar, Kyrgyz) in the original language and \
compare words across the languages. All source texts are in Cyrillic script; Uzbek stays in the Uzbek \
Cyrillic of the source (ў, қ, ғ, ҳ), never Latin. Everything you produce is a draft that teachers review \
in a spreadsheet before anything reaches children, so give your honest best answer for every item and \
never invent facts about the tale.`;

const FOR_CHILDREN = `Every text a child will read (Kazakh fields) must be written in Kazakh, Cyrillic \
script, in short sentences and simple everyday words that a 10-year-old understands. No Russian words.`;

const INPUT_HEADER = "INPUT (JSON):";

function withInput(instruction: string, input: unknown): string {
  return `${instruction}\n\n${INPUT_HEADER}\n${JSON.stringify(input, null, 1)}`;
}

/** Reads back the JSON payload of a user message built by this module. */
export function readInput(user: string): unknown {
  const i = user.indexOf(INPUT_HEADER);
  if (i < 0) throw new Error("user message has no INPUT block");
  return JSON.parse(user.slice(i + INPUT_HEADER.length));
}

export type Prompt = { system: string; user: string };
export type ParaText = { para: number; text: string };
/** Words of a paragraph to lemmatize; `text` is the whole paragraph, for context. */
export type ParaWords = { para: number; text: string; words: { index: number; word: string }[] };

/* ---------- 1. Kyrgyz machine-translation fixes ---------- */

export const FixesSchema = z
  .object({
    fixes: z.array(
      z.object({
        para: z.number().int(),
        original: z.string(),
        fixed: z.string(),
        reason: z.string(),
      }),
    ),
    titleSuggestion: z.string().optional(),
  })
  .describe("fixes");

export function fixesPrompt(args: { title: string; paragraphs: ParaText[]; wantTitle: boolean }): Prompt {
  const system = `${CONTEXT}

The Kyrgyz tales were machine-translated from Russian. The team decided to publish them as they are and \
to fix ONLY clear machine-translation errors. You find those errors.

Fix only these kinds of errors:
- Russian words left in the Kyrgyz text: replace each with its usual Kyrgyz word (for example сокол → шумкар, \
зайцка/зайц → коён, бревно → жыгач, мазанка → там).
- Characters from a foreign script inside a word (for example the Chinese character in «к怒лданып»): remove \
or replace them so the Kyrgyz word is correct.
- Meaningless word combinations produced by the machine translation (for example «Полосат местиден»): replace \
them with the plain Kyrgyz phrase the sentence clearly means.

Never change the plot, the order of events, the style, the dialogue or the punctuation. Never "improve" or \
correct words that are already Kyrgyz, even if they are unusual, dialectal or old-fashioned. Footnote digits \
glued into the text (like «Ак кан 1 белән» in another collection) are out of scope; leave them. If a paragraph \
has no clear error, return nothing for it. Most paragraphs have none.

For each error return one item: \`para\` (the paragraph number from the input), \`original\` (the shortest \
exact substring of that paragraph that contains the error, copied character by character), \`fixed\` (the \
replacement text for exactly that substring) and \`reason\` (a short explanation in Kazakh, e.g. «орысша сөз», \
«бөгде таңба», «мағынасыз тіркес»). Return one item per occurrence.${
    args.wantTitle
      ? `

Also return \`titleSuggestion\`: the current title «${args.title}» is a clumsy machine translation. Suggest a \
short, natural Kyrgyz title for a children's tale that fits the story (for example «Акылдуу келин»).`
      : `

Do not return \`titleSuggestion\`.`
  }`;
  return {
    system,
    user: withInput("Find the clear machine-translation errors in these Kyrgyz paragraphs.", {
      title: args.title,
      wantTitle: args.wantTitle,
      paragraphs: args.paragraphs,
    }),
  };
}

/* ---------- 2. Lemmas and multi-word units ---------- */

export const LemmasSchema = z
  .object({
    paragraphs: z.array(
      z.object({
        para: z.number().int(),
        lemmas: z.array(z.object({ index: z.number().int(), word: z.string(), lemma: z.string() })),
      }),
    ),
    units: z.array(
      z.object({
        para: z.number().int(),
        from: z.number().int(),
        to: z.number().int(),
        lemma: z.string(),
        kind: z.enum(["phrase", "proverb"]),
      }),
    ),
  })
  .describe("lemmas");

export function lemmasPrompt(args: { people: People; paragraphs: ParaWords[] }): Prompt {
  const lang = PEOPLE_NAME[args.people];
  const system = `${CONTEXT}

You lemmatize ${lang} text. The input gives, for each paragraph, its full \`text\` (for context only) and its \
words with their token indexes (indexes skip spaces and punctuation, so they are not consecutive). Use the \
\`text\` to choose the right lemma of an ambiguous word form. A long paragraph may come in parts: lemmatize \
exactly the words listed.

For EVERY word of every paragraph return \`{ index, word, lemma }\`: \`index\` and \`word\` copied exactly \
from the same input pair (the word is checked against the index, so never shift them), plus its lemma. The lemma is the \
dictionary form of the word in ${lang}, in the same Cyrillic script: remove case, possessive, plural and \
personal endings; nouns and adjectives in the nominative singular; verbs in the dictionary form that ${lang} \
dictionaries use. Write lemmas in lower case, except proper names (people, places), which keep their capital \
letter in the nominative form. Do not translate. Do not skip any index, even repeated or very short words.

Also return \`units\`: real multi-word units of the tale — fixed expressions and idioms (\`kind: "phrase"\`, \
e.g. a traditional tale opening) and proverbs or sayings (\`kind: "proverb"\`). Ordinary free word \
combinations are NOT units. A unit lies inside one paragraph: \`para\`, \`from\` = index of its first word, \
\`to\` = index of its last word (inclusive, both are word indexes from the input), \`lemma\` = the unit in its \
base form (lower case, as in a phrase dictionary). Return an empty list if there are none.`;
  return {
    system,
    user: withInput(`Lemmatize every word of these ${lang} paragraphs and list the phrase/proverb units.`, {
      people: args.people,
      paragraphs: args.paragraphs,
    }),
  };
}

/* ---------- 3a. Key words of the tale ---------- */

export const KeysSchema = z.object({ lemmas: z.array(z.string()) }).describe("keys");

export function keysPrompt(args: {
  people: People;
  title: string;
  lemmas: { lemma: string; kind: string; count: number }[];
}): Prompt {
  const lang = PEOPLE_NAME[args.people];
  const system = `${CONTEXT}

Each tale has 30-40 key words that teachers check carefully and children compare across the four languages. \
From the lemma list of a ${lang} tale, choose 30 to 40 key lemmas (fewer only if the list is short): words \
important for understanding this tale (main characters, objects, places, actions) and words that are \
interesting to compare with Kazakh (similar Turkic roots or clear differences). Prefer meaningful nouns, \
verbs and adjectives over pronouns, particles and conjunctions. Proverbs and phrases may be key. Return the \
chosen lemmas exactly as written in the input.`;
  return {
    system,
    user: withInput(`Choose the key lemmas of the ${lang} tale «${args.title}».`, args),
  };
}

/* ---------- 3b. Glossary entries ---------- */

export const GlossaryBatchSchema = z
  .object({
    entries: z.array(
      z.object({
        lemma: z.string(),
        kk: z.string(),
        uz: z.string(),
        tt: z.string(),
        kg: z.string(),
        meaningKk: z.string(),
        cognate: z.boolean(),
        grammarNote: z.string().optional(),
        proverbKk: z.string().optional(),
      }),
    ),
  })
  .describe("glossary");

export type GlossaryRequest = { lemma: string; kind: "word" | "phrase" | "proverb"; example: string; key: boolean };

export function glossaryPrompt(args: { people: People; title: string; lemmas: GlossaryRequest[] }): Prompt {
  const lang = PEOPLE_NAME[args.people];
  const system = `${CONTEXT}

${FOR_CHILDREN}

You write dictionary entries for ${lang} lemmas from a tale. Return one entry for EVERY input lemma, with \
\`lemma\` copied exactly. \`example\` shows how the word appears in the tale; use it to pick the right meaning.

- \`kk\`, \`uz\`, \`tt\`, \`kg\`: the closest common equivalent in Kazakh, Uzbek, Tatar and Kyrgyz, in \
dictionary form and Cyrillic script (Uzbek in Uzbek Cyrillic). The field of the lemma's own language repeats \
the lemma. Prefer the cognate Turkic word when it is the natural word in that language (for example Uzbek \
тузоқ: kk тұзақ, tt тозак, kg тузак). For a phrase or proverb give an equivalent phrase or proverb.
- \`meaningKk\`: what it means, in Kazakh, at most 15 words, for a 10-year-old. For a proper name, say who or \
what it is in the tale (e.g. «Ертегідегі патшаның аты.»).
- \`cognate\`: true if the lemma and the Kazakh equivalent clearly share the same Turkic root (similar sound \
and meaning), otherwise false.
- \`grammarNote\` (optional, Kazakh, short): only when the word form shows a grammar point a child can notice \
when comparing with Kazakh, e.g. «өзб. -лар = қаз. -лар/-лер, көптік жалғау». Usually omit it.
- \`proverbKk\` (only for proverbs, optional): a similar Kazakh proverb, if a real one exists.
Lemmas marked \`key: true\` are the tale's key words: be especially careful with them.`;
  return {
    system,
    user: withInput(`Write glossary entries for these ${lang} lemmas from the tale «${args.title}».`, {
      people: args.people,
      lemmas: args.lemmas,
    }),
  };
}

/* ---------- 4. Paragraph translations into Kazakh ---------- */

export const TranslationsSchema = z
  .object({ paragraphs: z.array(z.object({ para: z.number().int(), kk: z.string() })) })
  .describe("translations");

export function translationsPrompt(args: { people: People; title: string; paragraphs: ParaText[] }): Prompt {
  const lang = PEOPLE_NAME[args.people];
  const system = `${CONTEXT}

${FOR_CHILDREN}

Translate each ${lang} paragraph into Kazakh for a child who reads the original next to it. Keep the meaning, \
the order of sentences, the dialogue and the tone of a folk tale. Keep personal names as in the original (do not \
translate or replace them); where the ${lang} alphabet has letters that Kazakh does not use, transliterate the \
name into Kazakh Cyrillic letters. Translate faithfully, without adding or leaving out events. Return one item per input paragraph with the same \
\`para\` number.`;
  return {
    system,
    user: withInput(`Translate these paragraphs of the ${lang} tale «${args.title}» into Kazakh.`, {
      paragraphs: args.paragraphs,
    }),
  };
}

/* ---------- 5. Short version of long tales ---------- */

export const ShortSchema = z.object({ paragraphs: z.array(z.string()) }).describe("short");

export function shortPrompt(args: { people: People; title: string; paragraphs: ParaText[] }): Prompt {
  const lang = PEOPLE_NAME[args.people];
  const system = `${CONTEXT}

Long tales get a short version that a child reads first. Retell the whole tale in ${lang} (the original \
language, NOT Kazakh) in 6 to 10 short paragraphs. Keep all main events in order, the main characters and \
the ending, and the tale's style and key words; reuse sentences of the original where you can. Use simple \
words suitable for 9-12-year-olds. Return the paragraphs as a list of strings.`;
  return {
    system,
    user: withInput(`Write the short ${lang} version of the tale «${args.title}».`, { paragraphs: args.paragraphs }),
  };
}

/* ---------- 6. Extras: title, quiz, hidden objects, secrets, «Біліп ал» ---------- */

export function extrasSchema(targetSlugs: [string, ...string[]]) {
  return z
    .object({
      titleKk: z.string(),
      quiz: z.array(z.object({ q: z.string(), options: z.array(z.string()), answer: z.number().int() })),
      hidden: z.array(
        z.object({ para: z.number().int(), afterWord: z.string(), icon: z.string(), nameKk: z.string() }),
      ),
      secrets: z.array(
        z.object({ para: z.number().int(), afterWord: z.string(), toSlug: z.enum(targetSlugs) }),
      ),
      know: z.array(z.object({ query: z.string(), textKk: z.string() })),
    })
    .describe("extras");
}

export type SecretTarget = { slug: string; people: People; title: string; preferred: boolean };

export function extrasPrompt(args: {
  slug: string;
  people: People;
  title: string;
  titleSuggestion?: string;
  paragraphs: ParaText[];
  targets: SecretTarget[];
}): Prompt {
  const lang = PEOPLE_NAME[args.people];
  const system = `${CONTEXT}

${FOR_CHILDREN}

You suggest the extra parts of a tale page. Return:
- \`titleKk\`: the tale's title in Kazakh${
    args.titleSuggestion ? ` (base it on the suggested new title «${args.titleSuggestion}»)` : ""
  }.
- \`quiz\`: 3 to 5 questions in Kazakh for the end of the tale. They are comparison tasks: mostly about how \
words of this ${lang} tale compare with Kazakh (which Kazakh word matches, which words are similar or \
different), plus at most one question about the story. Each has 3 or 4 short \`options\` and \`answer\` = the \
0-based index of the one correct option.
- \`hidden\`: 3 to 5 small objects that are mentioned in the tale and can be hidden in the text for a child to \
find: \`para\` (paragraph number), \`afterWord\` (the exact word of that paragraph, copied as written, after \
which the object appears), \`icon\` (one emoji) and \`nameKk\` (its Kazakh name, one or two words).
- \`secrets\`: 1 to 3 secret links to other tales that share a motif with this one (same plot, the same \
animal, gold, a wise old man, a clever woman...). \`toSlug\` is one of the target tales; targets marked \
\`preferred: true\` are links the team already wants, so use them first. \`para\` and \`afterWord\` mark the \
place where the shared motif appears, as for hidden objects.
- \`know\`: 1 or 2 «Біліп ал» (Did you know?) cards about a real object, animal or custom from the tale: \
\`query\` is an English search query for a free photo on Wikimedia Commons (e.g. "wooden mallet", "white stork"), \
\`textKk\` is 1-2 Kazakh sentences with a true, simple fact for children.`;
  return {
    system,
    user: withInput(`Suggest the extras for the ${lang} tale «${args.title}» (${args.slug}).`, {
      slug: args.slug,
      title: args.title,
      ...(args.titleSuggestion ? { titleSuggestion: args.titleSuggestion } : {}),
      paragraphs: args.paragraphs,
      targets: args.targets,
    }),
  };
}
