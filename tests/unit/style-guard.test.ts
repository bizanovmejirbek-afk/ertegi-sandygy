import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Phase 5 visual language: paper, 2px ink borders, offset shadows without blur, small corners.
 * This guard reads the source and fails on the old look creeping back in.
 */
const ROOT = path.resolve(import.meta.dirname, "../..");
const SRC = path.join(ROOT, "src");

/** Files left out of every check. One line each: why. */
const EXEMPT: Record<string, string> = {};

/** `rounded-full` is only for icon buttons, dots and avatars — never for text buttons or chips. */
const ROUND_OK: Record<string, string> = {
  "src/components/ThemeToggle.tsx": "round 44×44 icon button",
  "src/components/MusicToggle.tsx": "round 44×44 icon button",
  "src/components/IntroDisc.tsx": "the home page's round paper intro disc (spec §5)",
  "src/components/PeopleSymbol.tsx": "round people emblem (disc artwork)",
  "src/components/game/HiddenObject.tsx": "24px round icon marker inside the tale text (icon button, aria-label)",
};

/** Hard-coded hex in .ts/.tsx is only for artwork that has its own fixed palette. */
const HEX_OK: { prefix: string; reason: string }[] = [
  { prefix: "src/components/PeopleSymbol.tsx", reason: "SVG emblem artwork" },
  { prefix: "src/components/Header.tsx", reason: "header chest logo artwork" },
  { prefix: "src/components/dala/", reason: "three.js scene palettes" },
  { prefix: "src/content/peoples.ts", reason: "people palette data, drawn only by the PeopleSymbol emblem artwork" },
];

/** A colour literal: #rgb, #rgba, #rrggbb or #rrggbbaa, not glued to a word, an entity (&#…) or a path. */
const HEX = /(?<![\w&#/])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b/g;
/** Not colours: in-page links and id lookups, e.g. href="#add", querySelector("#fab"), url(#bad). */
const NOT_COLOUR = /(?:href=\{?|querySelector(?:All)?\(|getElementById\(|url\()\s*["'`]?$/;

/** Every hex colour literal in a source text. */
function hexColours(text: string): string[] {
  return [...text.matchAll(HEX)]
    .filter((m) => !NOT_COLOUR.test(text.slice(Math.max(0, m.index - 30), m.index)))
    .map((m) => m[0]);
}

const FORBIDDEN: { name: string; re: RegExp }[] = [
  { name: "bg-white", re: /\bbg-white\b/ },
  { name: "bg-ornament-", re: /\bbg-ornament-/ },
  { name: "ornament.svg", re: /ornament\.svg/ },
  { name: "linear-gradient(", re: /linear-gradient\(/ },
  { name: "radial-gradient(", re: /radial-gradient\(/ },
  { name: "blurred shadow utility", re: /\b(?:shadow-(?:sm|md|lg|xl|2xl)|drop-shadow-[\w[])/ },
  { name: "blurred rgba shadow", re: /shadow-\[[^\]]*rgba/ },
];

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    return e.isDirectory() ? walk(full) : [full];
  });
}

const rel = (f: string) => path.relative(ROOT, f).split(path.sep).join("/");
const files = walk(SRC)
  .filter((f) => /\.(tsx?|css)$/.test(f))
  .map((f) => ({ file: rel(f), text: readFileSync(f, "utf8") }))
  .filter(({ file }) => !(file in EXEMPT));
const code = files.filter(({ file }) => /\.tsx?$/.test(file));

describe("style guard", () => {
  it("scans the components, pages, lib code and globals.css", () => {
    expect(files.some((f) => f.file === "src/app/globals.css")).toBe(true);
    expect(code.filter(({ file }) => file.endsWith(".tsx")).length).toBeGreaterThan(40);
    expect(code.some(({ file }) => file === "src/content/peoples.ts")).toBe(true);
  });

  it.each(FORBIDDEN)("no $name anywhere in src", ({ re }) => {
    expect(files.filter(({ text }) => re.test(text)).map((f) => f.file)).toEqual([]);
  });

  it("rounded-full only in the files allowed to have round shapes", () => {
    const offenders = files.filter(({ file, text }) => /\brounded-full\b/.test(text) && !(file in ROUND_OK));
    expect(offenders.map((f) => f.file)).toEqual([]);
  });

  it("hex colours in .ts/.tsx only in artwork on the allow-list", () => {
    const offenders = code
      .filter(({ file }) => !HEX_OK.some((a) => file.startsWith(a.prefix)))
      .flatMap(({ file, text }) => hexColours(text).map((hex) => `${file}: ${hex}`));
    expect(offenders).toEqual([]);
  });

  it("the hex check finds 3-, 4-, 6- and 8-digit colours but not links, ids or entities", () => {
    expect(hexColours('fill="#fff" bg-[#a37829] c: "#FFF8" x: "#1d234080"')).toEqual([
      "#fff",
      "#a37829",
      "#FFF8",
      "#1d234080",
    ]);
    expect(
      hexColours('href="#add" href={"#bed"} querySelector("#fab") url(#cafe) &#123; #access_token #ertegiler a#bad'),
    ).toEqual([]);
  });

  it("the old ornament tile is gone from public/", () => {
    expect(readdirSync(path.join(ROOT, "public"))).not.toContain("ornament.svg");
  });
});
