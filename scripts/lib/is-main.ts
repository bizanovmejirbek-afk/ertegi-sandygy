import path from "node:path";
import { pathToFileURL } from "node:url";

/**
 * True when the module with `metaUrl` (pass `import.meta.url`) is the script node/tsx started.
 * Works with Windows paths: both sides go through pathToFileURL (drive letter, backslashes,
 * Cyrillic folder names), and on Windows the comparison ignores case.
 */
export function isMain(metaUrl: string, argv1: string | undefined = process.argv[1]): boolean {
  if (!argv1) return false;
  const a = pathToFileURL(path.resolve(argv1)).href;
  return process.platform === "win32" ? a.toLowerCase() === metaUrl.toLowerCase() : a === metaUrl;
}
