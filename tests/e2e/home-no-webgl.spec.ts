import { expect, test } from "@playwright/test";

// Launch options force their own browser, so this lives in its own file (Review Focus 3).
test.use({ launchOptions: { args: ["--disable-webgl", "--disable-3d-apis"] } });

test("without WebGL the day poster stands in for the scene", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('img[src*="/dala/kunduz.jpg"]')).toBeVisible();
  await expect(page.locator("canvas")).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Төрт халық — бір ертегі әлемі");
});
