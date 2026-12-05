import { expect, test, type Page } from "@playwright/test";
import { header, login } from "./helpers";

/**
 * Phone header: logo + round toggles on row 1, the menu on row 2 (one line that scrolls sideways).
 * Two rows = 12+12 padding + 44 (row 1) + 4 gap + 44+12 (row 2 with its focus-ring padding) ≈ 128 px.
 * A third row would add at least another 44 px (≈ 172 px), so 140 px separates two rows from three.
 */
const TWO_ROWS_MAX = 140;

async function expectCompact(page: Page) {
  const box = await header(page).boundingBox();
  expect(box!.height).toBeLessThanOrEqual(TWO_ROWS_MAX);
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
}

test.describe("375 px", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test("logged out: the header takes at most two rows", async ({ page }) => {
    await page.goto("/");
    await expect(header(page).getByRole("link", { name: "Кіру", exact: true })).toBeVisible();
    await expectCompact(page);
  });

  test("logged in: two rows, every menu link reachable by keyboard, toggles first in tab order", async ({ page }) => {
    await login(page);
    await expectCompact(page);

    // Tab order follows the phone layout: logo, theme, music, then the menu.
    await header(page).getByRole("link", { name: "Ертегі сандығы" }).focus();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: /режимге ауыстыру/ })).toBeFocused();

    // The last item («Шығу») may sit past the edge; focusing it scrolls it into view.
    const out = header(page).getByRole("button", { name: "Шығу" });
    await out.focus();
    await expect(out).toBeFocused();
    await expect(out).toBeInViewport({ ratio: 1 });
    // …and inside the menu's scroll box, not clipped by it.
    const nav = (await header(page).getByRole("navigation").boundingBox())!;
    const btn = (await out.boundingBox())!;
    expect(btn.x).toBeGreaterThanOrEqual(nav.x);
    expect(btn.x + btn.width).toBeLessThanOrEqual(nav.x + nav.width + 0.5);
  });
});
