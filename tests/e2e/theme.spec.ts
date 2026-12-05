import { expect, test } from "@playwright/test";

test("saved night theme is applied before first paint", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("ertegi-theme", "night"));
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.locator("html")).toHaveAttribute("data-theme", "night");
});

test("toggle choice survives navigation", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "day");
  await page.getByRole("button", { name: "Түнгі режимге ауыстыру" }).click();
  await page.goto("/alem");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "night");
});

test("print always uses day colours", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("ertegi-theme", "night"));
  await page.goto("/");
  await page.emulateMedia({ media: "print" });
  const paper = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue("--color-paper").trim().toLowerCase(),
  );
  expect(paper).toBe("#f1e9d8");
});
