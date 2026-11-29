import { describe, expect, it } from "vitest";
import {
  SECRET_WORDS, makeClassCode, makeSecret, normalizeCode, normalizeSecret, studentLabel, translitClassName,
} from "@/synyp/codes";
import { hashSecret, verifySecret } from "@/synyp/hash";

describe("codes", () => {
  it("studentLabel pads the number", () => {
    expect(studentLabel("5Б", 7)).toBe("5Б-07");
    expect(studentLabel("5Б", 12)).toBe("5Б-12");
  });
  it("makeSecret has word-NN shape on Russian-keyboard letters", () => {
    for (let i = 0; i < 200; i++) expect(makeSecret()).toMatch(/^[а-я]+-[1-9]\d$/);
    for (const w of SECRET_WORDS) expect(w).toMatch(/^[а-яё]+$/);
    expect(makeSecret(() => 0)).toBe("аю-10");
  });
  it("normalizeSecret", () => {
    expect(normalizeSecret("  Бота_47 ")).toBe("бота-47");
    expect(normalizeSecret("бота 47")).toBe("бота-47");
    expect(normalizeSecret("бота–47")).toBe("бота-47");
    expect(normalizeSecret("бота—47")).toBe("бота-47");
  });
  it("translitClassName", () => {
    expect(translitClassName("5Б")).toBe("5B");
    expect(translitClassName("6 А")).toBe("6A");
    expect(translitClassName("7Ә!")).toBe("7A");
    expect(translitClassName("5Ш")).toBe("5SH");
  });
  it("normalizeCode", () => {
    expect(normalizeCode(" alma 5b ")).toBe("ALMA-5B");
    expect(normalizeCode("АLМА-5В")).toBe("ALMA-5B");
  });
  it("makeClassCode avoids collisions", () => {
    expect(makeClassCode("5Б", () => false, () => 0)).toBe("ALMA-5B");
    expect(makeClassCode("5Б", (c) => c === "ALMA-5B", () => 0)).toBe("ALMA-5B2");
    expect(makeClassCode("5Б", (c) => c === "ALMA-5B" || c === "ALMA-5B2", () => 0)).toBe("ALMA-5B3");
  });
  it("hash and verify", async () => {
    const h = await hashSecret("бота-47");
    expect(h).toMatch(/^scrypt\$[0-9a-f]{32}\$[0-9a-f]+$/);
    expect(await verifySecret("  Бота-47 ", h)).toBe(true);
    expect(await verifySecret("бота-48", h)).toBe(false);
    expect(await verifySecret("бота-47", "garbage")).toBe(false);
    expect(await hashSecret("бота-47")).not.toBe(h);
  });
});
