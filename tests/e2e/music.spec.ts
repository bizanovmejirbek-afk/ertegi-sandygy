import { expect, test } from "@playwright/test";

test("the küy file is fetched only after the music button is clicked", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/muzyka/kuy.mp3")) requests.push(r.url());
  });
  await page.goto("/");
  await page.waitForLoadState("load");
  expect(requests).toHaveLength(0);
  const btn = page.getByRole("button", { name: "Музыканы қосу" });
  await expect(btn).toHaveAttribute("aria-pressed", "false");
  await btn.click();
  await expect(page.getByRole("button", { name: "Музыканы өшіру" })).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => requests.length).toBeGreaterThan(0);
  expect(requests).toHaveLength(1);
});
