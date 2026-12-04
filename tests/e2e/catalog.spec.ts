import { expect, test } from "@playwright/test";

const covers = (page: import("@playwright/test").Page) =>
  page.getByRole("list", { name: "Ертегілер" }).locator('a[href^="/ertegi/"]');

test("catalog shows every fixture tale as a cover link", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Төрт халық — бір ертегі әлемі");
  // Fixture set has 4 tales (controller ruling; the brief's "3" predates the long Аяз би fixture).
  await expect(covers(page)).toHaveCount(4);
});

test("people filter «Өзбек» narrows the catalog to one cover", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Өзбек", exact: true }).click();
  await expect(page).toHaveURL(/\?halyq=uz$/);
  await expect(covers(page)).toHaveCount(1);
  await expect(covers(page).first()).toBeVisible();
  await expect(covers(page).first()).toContainText("Ур, Туқмоқ!");
  await expect(page.getByRole("link", { name: "Өзбек", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("link", { name: "Барлығы", exact: true })).not.toHaveAttribute("aria-current", "page");
});

test("a filter link opened directly is applied on the static page", async ({ page }) => {
  await page.goto("/?halyq=tt");
  await expect(covers(page)).toHaveCount(1);
  await expect(covers(page).first()).toContainText("Үги кыз");
  await expect(page.getByRole("link", { name: "Татар", exact: true })).toHaveAttribute("aria-current", "page");
});

test("covers do not count hidden objects in phase 1", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("list", { name: "Ертегілер" })).not.toContainText("құпия");
});

test("unknown halyq value shows all tales", async ({ page }) => {
  await page.goto("/?halyq=xx");
  await expect(covers(page)).toHaveCount(4);
});

test("twin and warning chips", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('a[href="/ertegi/uz-ur-tuqmoq"]')).toContainText("егізі бар");
  await expect(page.locator('a[href="/ertegi/tt-ugi-kyz"]')).toContainText("Бұл мұңды ертегі");
});

test("360px: two-column grid, no horizontal scroll", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/");
  const grid = page.getByRole("list", { name: "Ертегілер" });
  // Retry: the Suspense fallback list can be read just before hydration detaches it.
  await expect
    .poll(() => grid.evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(" ").filter(Boolean).length))
    .toBe(2);
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
});

test("no flag emoji anywhere", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText(/🇰🇿|🇺🇿|🇹🇹|🇰🇬/)).toHaveCount(0);
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });
  test("the static catalog shows every tale and the chips stay links", async ({ page }) => {
    await page.goto("/?halyq=uz");
    await expect(covers(page)).toHaveCount(4);
    await expect(page.getByRole("link", { name: "Өзбек", exact: true })).toHaveAttribute("href", "/?halyq=uz");
  });
});
