import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { SOURCES } from "../../content/sources";
import type { RawTale } from "../extract";
import { isMain } from "../lib/is-main";
import { anthropicLlm, formatTotals, Usage, type LlmClient } from "./llm";
import { DraftGlossarySchema, DraftTaleSchema, prepareTale, type DraftGlossary } from "./prepare-tale";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
export const RAW_DIR = path.join(ROOT, "content", "raw");
export const DRAFT_DIR = path.join(ROOT, "content", "draft");
/** Cached Claude answers (git-ignored): a re-run after a failure pays nothing for calls already made. */
export const CACHE_DIR = path.join(ROOT, "content", ".llm-cache");
const GLOSSARY_FILE = "glossary.json";

/** True when the tale already has a draft and `--force` was not given. */
export function shouldSkip(slug: string, force: boolean, dir: string = DRAFT_DIR): boolean {
  return !force && existsSync(path.join(dir, `${slug}.json`));
}

const writeJson = (file: string, data: unknown) => writeFile(file, JSON.stringify(data, null, 2) + "\n", "utf8");

async function readGlossary(dir: string): Promise<DraftGlossary> {
  const file = path.join(dir, GLOSSARY_FILE);
  if (!existsSync(file)) return {};
  return DraftGlossarySchema.parse(JSON.parse(await readFile(file, "utf8")));
}

/** Prepares the tales one by one, saving the glossary and the draft after each, so a run can resume. */
export async function run(opts: {
  only?: string;
  force: boolean;
  llm: LlmClient;
  rawDir?: string;
  draftDir?: string;
  log?: (s: string) => void;
  /** Token totals: printed per tale and for the whole run. */
  usage?: Usage;
}): Promise<void> {
  const { rawDir = RAW_DIR, draftDir = DRAFT_DIR, log = console.log } = opts;
  const slugs = SOURCES.flatMap((s) => s.tales.map((t) => t.slug));
  if (opts.only && !slugs.includes(opts.only)) throw new Error(`Unknown slug: ${opts.only}`);
  await mkdir(draftDir, { recursive: true });
  let glossary = await readGlossary(draftDir);
  for (const slug of opts.only ? [opts.only] : slugs) {
    if (shouldSkip(slug, opts.force, draftDir)) {
      log(`${slug}: draft exists, skipped (use --force to redo)`);
      continue;
    }
    const raw = JSON.parse(await readFile(path.join(rawDir, `${slug}.json`), "utf8")) as RawTale;
    log(`${slug}: preparing…`);
    opts.usage?.beginTale();
    const { draft, newEntries } = await prepareTale(raw, opts.llm, glossary);
    glossary = { ...glossary, ...newEntries };
    await writeJson(path.join(draftDir, GLOSSARY_FILE), glossary);
    await writeJson(path.join(draftDir, `${slug}.json`), DraftTaleSchema.parse(draft));
    log(
      `${slug}: done — ${draft.paragraphs.length} paragraphs, ${Object.keys(newEntries).length} new glossary entries` +
        (draft.warnings?.length ? `, ${draft.warnings.length} warning(s)` : ""),
    );
    if (opts.usage) log(`${slug}: usage — ${formatTotals(opts.usage.tale)}`);
  }
  if (opts.usage) log(`run total: ${formatTotals(opts.usage.total)}`);
}

async function main() {
  const { values } = parseArgs({
    options: {
      only: { type: "string" },
      force: { type: "boolean", default: false },
      "no-cache": { type: "boolean", default: false },
    },
  });
  const usage = new Usage();
  const llm = anthropicLlm(undefined, {
    cacheDir: values["no-cache"] ? undefined : CACHE_DIR,
    onCall: (c) => {
      usage.record(c);
      console.log(
        c.cached
          ? `  · ${c.label}: cached (no cost)`
          : `  · ${c.label}: ${c.inputTokens.toLocaleString("en-US")} input + ${c.outputTokens.toLocaleString("en-US")} output tokens`,
      );
    },
  });
  try {
    await run({ only: values.only, force: values.force ?? false, llm, usage });
  } catch (err) {
    console.error(`run total so far: ${formatTotals(usage.total)}`);
    console.error(`content:prepare stopped: ${err instanceof Error ? err.message : String(err)}`);
    console.error("Claude credentials come from ANTHROPIC_API_KEY or an `ant auth login` profile.");
    process.exit(1);
  }
}

if (isMain(import.meta.url)) {
  main();
}
