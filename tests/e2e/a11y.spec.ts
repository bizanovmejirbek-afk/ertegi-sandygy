import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const PAGES = ["/", "/ertegi/kz-ur-toqpaq", "/alem", "/joba-turaly", "/kiru"];

async function seriousViolations(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  return r.violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`);
}

for (const theme of ["day", "night"] as const) {
  for (const url of PAGES) {
    test(`axe (${theme}): no serious or critical violations on ${url}`, async ({ page }) => {
      await page.addInitScript((t) => localStorage.setItem("ertegi-theme", t), theme);
      await page.goto(url);
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      if (url.startsWith("/ertegi/")) {
        await expect(page.locator("[data-tale-text]")).toHaveAttribute("data-ready", "true");
      }
      await page.waitForLoadState("load");
      await page.waitForTimeout(500);
      expect(await seriousViolations(page)).toEqual([]);
    });
  }
}

for (const theme of ["day", "night"] as const) {
  test(`axe (${theme}): word popup open on a tale`, async ({ page }) => {
    await page.addInitScript((t) => localStorage.setItem("ertegi-theme", t), theme);
    await page.goto("/ertegi/uz-ur-tuqmoq");
    await expect(page.locator("[data-tale-text]")).toHaveAttribute("data-ready", "true");
    await page.locator("[data-tale-text] button", { hasText: /^тузоқ$/ }).first().click();
    await expect(page.getByRole("dialog", { name: "тузоқ" })).toBeVisible();
    await page.waitForTimeout(400);
    expect(await seriousViolations(page)).toEqual([]);
  });
}

for (const url of ["/", "/alem", "/joba-turaly"]) {
  test(`no horizontal scroll at 375 px on ${url}`, async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(url);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  });
}
