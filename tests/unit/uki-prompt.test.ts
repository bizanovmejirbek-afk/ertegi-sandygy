import { describe, expect, it } from "vitest";
import type { Tale } from "../../src/content/schema";
import { buildRetelling, cleanRetelling, TALE_CAP, UKI_SYSTEM } from "../../src/synyp/uki-prompt";

const para = (text: string) => ({ tokens: [{ t: text, w: false }] });
const tale = (paras: string[]): Tale =>
  ({
    slug: "kz-test", people: "kz", title: "Тест ертегі", readingMinutes: 1,
    paragraphs: paras.map(para), units: [], hidden: [], secrets: [], quiz: [], know: [],
  }) as unknown as Tale;

describe("cleanRetelling", () => {
  it("accepts 10 to 400 characters after trimming and collapses spaces", () => {
    expect(cleanRetelling("  Түлкі   ләйлекті  қонаққа шақырды. ")).toBe("Түлкі ләйлекті қонаққа шақырды.");
    expect(cleanRetelling("а".repeat(10))).toBe("а".repeat(10));
    expect(cleanRetelling("а".repeat(400))).toBe("а".repeat(400));
  });
  it("rejects too short or too long text", () => {
    expect(cleanRetelling("а".repeat(9))).toBeNull();
    expect(cleanRetelling("а".repeat(401))).toBeNull();
    expect(cleanRetelling("        ")).toBeNull();
  });
});

describe("buildRetelling", () => {
  it("uses the exact system prompt", () => {
    expect(buildRetelling(tale(["Бір бар екен."]), "Түлкі айлакер еді.").system).toBe(UKI_SYSTEM);
    expect(UKI_SYSTEM.startsWith("Сен — «Ақылды үкі»")).toBe(true);
  });

  it("puts the title, the tale and the child's text in a marked block", () => {
    const { user } = buildRetelling(tale(["Бір бар екен.", "Түлкі ләйлекті шақырды."]), "Түлкі айлакер еді.");
    expect(user).toContain("Ертегі: Тест ертегі");
    expect(user).toContain("Бір бар екен.\n\nТүлкі ләйлекті шақырды.");
    expect(user).toContain("Баланың мәтіні: «Түлкі айлакер еді.»");
    expect(user.trim().endsWith("Баланың мәтініне жауап бер.")).toBe(true);
  });

  it("caps the tale text so a long tale can't make one request expensive", () => {
    const long = tale(["ә".repeat(20_000), "б".repeat(10_000)]);
    const { user } = buildRetelling(long, "Түлкі айлакер еді.");
    const taleText = user.slice(user.indexOf("\n\n") + 2, user.indexOf("\n\nБаланың мәтіні"));
    expect(taleText.length).toBeLessThanOrEqual(TALE_CAP);
    expect(TALE_CAP).toBe(24_000);
  });
});
