import { describe, it, expect } from "vitest";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { isMain } from "../../scripts/lib/is-main";

describe("isMain", () => {
  const file = path.resolve("scripts", "Новая папка", "import.ts");
  const url = pathToFileURL(file).href;
  it("matches the script that node/tsx started", () => {
    expect(isMain(url, file)).toBe(true);
  });
  it("matches a relative argv path", () => {
    expect(isMain(url, path.relative(process.cwd(), file))).toBe(true);
  });
  it("does not match another file or a missing argv", () => {
    expect(isMain(url, path.resolve("scripts", "extract.ts"))).toBe(false);
    expect(isMain(url, undefined)).toBe(false);
  });
  it.runIf(process.platform === "win32")("ignores drive-letter case and slash style on Windows", () => {
    const lower = file[0].toLowerCase() + file.slice(1);
    expect(isMain(url, lower.split(path.sep).join("/"))).toBe(true);
  });
});
