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
    for (let i = 0; i < 200; i++) expect(makeSecret()).toMatch(/^[а-я]+-[1-9]\d\d$/);
    for (const w of SECRET_WORDS) expect(w).toMatch(/^[а-яё]+$/);
    expect(makeSecret(() => 0)).toBe("аю-100");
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
  it("makeClassCode: plain code first, then a random 10–99 suffix after a collision", () => {
    expect(makeClassCode("5Б", 0, () => 0)).toBe("ALMA-5B");
    expect(makeClassCode("5Б", 1, () => 0)).toBe("ALMA-5B-10");
    expect(makeClassCode("5Б", 7, () => 0.9999)).toBe("SAMAL-5B-99");
    for (let i = 1; i < 200; i++) expect(makeClassCode("5Б", i)).toMatch(/^[A-Z]+-5B-[1-9]\d$/);
    expect(normalizeCode(" alma 5b 47 ")).toBe("ALMA-5B-47");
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
