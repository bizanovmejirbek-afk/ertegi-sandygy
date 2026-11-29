import "server-only";
// Secret word hashing (scrypt). Server only: keeps node:crypto out of the client bundle.
import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { normalizeSecret } from "./codes";

const KEYLEN = 32;

// Runs on the libuv thread pool, so it does not block the event loop.
function scryptAsync(password: string, salt: Buffer, keylen: number): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scrypt(password, salt, keylen, (err, key) => (err ? reject(err) : resolve(key))),
  );
}

export async function hashSecret(secret: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scryptAsync(normalizeSecret(secret), salt, KEYLEN);
  return `scrypt$${salt.toString("hex")}$${hash.toString("hex")}`;
}

export async function verifySecret(secret: string, stored: string): Promise<boolean> {
  const parts = stored.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  if (!/^[0-9a-f]+$/.test(parts[1]) || !/^[0-9a-f]+$/.test(parts[2])) return false;
  const expected = Buffer.from(parts[2], "hex");
  if (expected.length === 0) return false;
  const actual = await scryptAsync(normalizeSecret(secret), Buffer.from(parts[1], "hex"), expected.length);
  return timingSafeEqual(actual, expected);
}
