import { expect, test, type Page } from "@playwright/test";
import { header, login } from "./helpers";

const H1 = "Төрт халық — бір ертегі әлемі";
const disc = (page: Page) => page.getByRole("button", { name: "Бастау", exact: true });
const covers = (page: Page) => page.getByRole("list", { name: "Ертегілер" }).locator('a[href^="/ertegi/"]');
const introKey = (page: Page) => page.evaluate(() => sessionStorage.getItem("ertegi-intro"));

test("the hero h1 is on the page at load, and shows as soon as the intro was seen", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(H1);
  await page.evaluate(() => sessionStorage.setItem("ertegi-intro", "1"));
  await page.reload();
  const h1 = page.getByRole("heading", { level: 1, name: H1 });
  await expect(h1).toBeVisible();
  await expect.poll(() => h1.evaluate((el) => getComputedStyle(el.closest("[data-hero-text]")!).opacity)).toBe("1");
  await expect(page.getByRole("link", { name: "Ертегілерді оқу" })).toHaveAttribute("href", "#ertegiler");
});

test("first visit: the disc shows over the scene, the text waits; «Дыбыссыз бастау» enters silently", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("ЕРТЕГІ САНДЫҒЫ", { exact: true })).toBeVisible();
  await expect(disc(page)).toBeVisible();
  const text = page.locator("[data-hero-text]");
  await expect(text).toHaveCSS("opacity", "0");
  await page.getByRole("button", { name: "Дыбыссыз бастау" }).click();
  await expect(disc(page)).toHaveCount(0);
  await expect(text).toHaveCSS("opacity", "1");
  await expect(page.getByRole("link", { name: "Ертегілерді оқу" })).toBeFocused();
  expect(await introKey(page)).toBeTruthy();
  await expect(page.getByRole("button", { name: "Музыканы қосу" })).toHaveAttribute("aria-pressed", "false");
});

test("«Бастау» turns the music on", async ({ page }) => {
  await page.goto("/");
  await disc(page).click();
  await expect(page.getByRole("button", { name: "Музыканы өшіру" })).toHaveAttribute("aria-pressed", "true");
});

test("the catalogue stays clickable while the disc shows", async ({ page }) => {
  await page.goto("/");
  await expect(disc(page)).toBeVisible();
  const first = covers(page).first();
  const href = await first.getAttribute("href");
  await first.click();
  await expect(page).toHaveURL(new RegExp(`${href}$`));
});

test("reloading in the same session shows no disc", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Дыбыссыз бастау" }).click();
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: H1 })).toBeVisible();
  await expect(page.getByText("ЕРТЕГІ САНДЫҒЫ", { exact: true })).toHaveCount(0);
  await expect(disc(page)).toHaveCount(0);
});

test("Escape closes «Сен …-сің бе?» and leaves the disc alone", async ({ page }) => {
  await login(page);
  // A new browser session on the same computer: the check and the intro come back.
  await page.evaluate(() => sessionStorage.clear());
  await page.reload();
  const dialog = page.getByRole("dialog", { name: "Сен 5Б-02-сің бе?" });
  await expect(dialog).toBeVisible();
  await expect(disc(page)).toBeAttached();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(header(page)).toContainText("Айгерім С. (5Б-02)");
  await expect(disc(page)).toBeVisible();
  expect(await introKey(page)).toBeNull();
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });
  test("the hero text shows and no disc blocks it", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: H1 })).toBeVisible();
    await expect(page.locator("[data-hero-text]")).toHaveCSS("opacity", "1");
    await expect(disc(page)).toBeHidden();
  });
});

test("?poster= is a dev-only mode: the production build ignores it", async ({ page }) => {
  await page.goto("/?poster=night");
  // The scene canvas mounts only on the client: past this point poster mode would have applied.
  await page.locator("canvas").waitFor({ state: "attached" });
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(H1);
  await expect(page.getByRole("link", { name: "Ертегілерді оқу" })).toHaveCount(1);
  await expect(page.locator('img[src*="/dala/kunduz.jpg"]')).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.dataset.theme)).not.toBe("night");
});

for (const [width, height] of [
  [844, 390],
  [667, 375],
]) {
  test(`landscape phone ${width}×${height}: the hero CTA is not clipped`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.addInitScript(() => sessionStorage.setItem("ertegi-intro", "1"));
    await page.goto("/");
    const cta = page.getByRole("link", { name: "Ертегілерді оқу" });
    await expect(cta).toBeVisible();
    const [c, s] = await cta.evaluate((el) => [el.getBoundingClientRect().bottom, el.closest("section")!.getBoundingClientRect().bottom]);
    expect(c).toBeLessThanOrEqual(s);
  });
}

for (const [width, height] of [
  [1280, 800],
  [1366, 768],
  [1440, 900],
  [1536, 864],
  [1920, 1080],
] as const) {
  test(`laptop ${width}×${height}: the hero title stays on two lines and the text clears the grass`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.addInitScript(() => sessionStorage.setItem("ertegi-intro", "1"));
    await page.goto("/");
    const h1 = page.getByRole("heading", { level: 1, name: H1 });
    await expect(h1).toBeVisible();
    const lines = await h1.evaluate((el) => {
      const lh = parseFloat(getComputedStyle(el).lineHeight);
      return Math.round(el.getBoundingClientRect().height / lh);
    });
    expect(lines).toBe(2);
    // The sentence under the title must sit in the upper half of the scene (sky/mountains), not down in the grass.
    const ratio = await page.evaluate(() => {
      const scene = document.querySelector("[data-hero-text]")!.closest("section")!.getBoundingClientRect();
      const p = document.querySelector("[data-hero-text] h1 + p")!.getBoundingClientRect();
      return (p.bottom - scene.top) / scene.height;
    });
    expect(ratio).toBeLessThan(0.55);
  });
}
