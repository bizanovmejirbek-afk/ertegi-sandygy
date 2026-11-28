import path from "node:path";
import type { NextConfig } from "next";

// The e2e tests build the site with CONTENT_DIR=tests/fixtures/content; then tests/ must stay traced.
const contentDir = path.relative(process.cwd(), path.resolve(process.env.CONTENT_DIR ?? "content"));
const contentInTests = contentDir.split(path.sep)[0] === "tests";

const nextConfig: NextConfig = {
  // The server only reads content/tales and content/glossary.json: keep sources, drafts,
  // review workbooks, docs and scripts out of the deployed server bundle.
  outputFileTracingExcludes: {
    "*": [
      "docs/**",
      ...(contentInTests ? [] : ["tests/**"]),
      "*.docx",
      "**/*.docx",
      "scripts/**",
      "content/raw/**",
      "content/draft/**",
      "content/review/**",
      "content/.llm-cache/**",
      ".superpowers/**",
    ],
  },
};

export default nextConfig;
