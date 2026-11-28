import { expect, test, type Page } from "@playwright/test";

const text = (page: Page) => page.locator("[data-tale-text]");
const word = (page: Page, w: string) => text(page).getByRole("button", { name: w, exact: true }).first();
const dialog = (page: Page) => page.getByRole("dialog");

/** Words are buttons; they only react once React has hydrated the text. */
async function open(page: Page, url: string) {
  const res = await page.goto(url);
  await expect(text(page)).toHaveAttribute("data-ready", "true");
  return res;
}

test("clicking «тузоқ» opens a dialog with «тұзақ»; Escape closes it and focus returns", async ({ page }) => {
  await open(page, "/ertegi/uz-ur-tuqmoq");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ур, Туқмоқ!");
  await expect(page.getByText("Өзбек халық ертегісі")).toBeVisible();
  const w = word(page, "тузоқ");
  await w.click();
  const d = page.getByRole("dialog", { name: "тузоқ" });
  await expect(d).toBeVisible();
  await expect(d).toContainText("тұзақ");
  await expect(d.getByRole("link", { name: "Толығырақ → Сөздікқор" })).toHaveAttribute(
    "href",
    "https://sozdikqor.kz/search?q=" + encodeURIComponent("тұзақ"),
  );
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toHaveCount(0);
  await expect(w).toBeFocused();
});

test("outside click closes the popup", async ({ page }) => {
  await open(page, "/ertegi/uz-ur-tuqmoq");
  await word(page, "тузоқ").click();
  await expect(dialog(page)).toBeVisible();
  // Top-left corner: the popup is always clamped at least 8px away from the viewport edge.
  await page.mouse.click(3, 3);
  await expect(dialog(page)).toHaveCount(0);
});

test("first paragraph has «қазақшасы»; clicking it shows the Kazakh text", async ({ page }) => {
  await open(page, "/ertegi/uz-ur-tuqmoq");
  const kk = "Бір болған, бір болмаған, бір кемпір мен бір шал болыпты.";
  await expect(page.getByText(kk)).toHaveCount(0);
  const btn = page.locator("[data-p='0']").getByRole("button", { name: "қазақшасы" });
  await btn.click();
  await expect(page.getByText(kk)).toBeVisible();
  await expect(btn).toHaveAttribute("aria-expanded", "true");
  // Page-level toggle shows all three translations.
  await page.getByRole("button", { name: "Барлығын қазақша көрсету" }).click();
  await expect(page.getByText("— Шал, мен лайлақтардың басшысымын")).toBeVisible();
});

test("«тузоқ» has a coloured bottom border and the legend is visible", async ({ page }) => {
  await open(page, "/ertegi/uz-ur-tuqmoq");
  const border = await word(page, "тузоқ").evaluate((el) => {
    const s = getComputedStyle(el);
    return { width: s.borderBottomWidth, style: s.borderBottomStyle, color: s.borderBottomColor };
  });
  // CSS says 2.5px; Chrome snaps computed border widths down to whole pixels (2px).
  expect(parseFloat(border.width)).toBeGreaterThanOrEqual(2);
  expect(border).toMatchObject({ style: "solid", color: "rgb(47, 77, 140)" });
  const plain = await word(page, "Бир").evaluate((el) => getComputedStyle(el).borderBottomStyle);
  expect(plain).toBe("none");
  await expect(page.getByText("— қазақшаға ұқсас сөз")).toBeVisible();
});

test("«Біліп ал» card with image and credit", async ({ page }) => {
  await open(page, "/ertegi/uz-ur-tuqmoq");
  const know = page.getByRole("complementary", { name: "Біліп ал" });
  await expect(know).toBeVisible();
  await expect(know).toContainText("Лайлақ — ұзын аяқты, ақ құс.");
  await expect(know).toContainText("Фото: Тест суреті");
  const loaded = await know.locator("img").evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0);
  expect(loaded).toBe(true);
});

test("popup fits on 360px screen", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await open(page, "/ertegi/uz-ur-tuqmoq");
  await word(page, "тузоқ").click();
  const d = page.getByRole("dialog", { name: "тузоқ" });
  await expect(d).toBeVisible();
  const box = await d.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.y).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(360);
  expect(box!.y + box!.height).toBeLessThanOrEqual(740);
  await d.getByRole("button", { name: "Жабу" }).click();
  await expect(dialog(page)).toHaveCount(0);
});

test("wide screen: popup is anchored under the word, or flipped above near the bottom, inside the viewport", async ({ page }) => {
  const inside = (b: { x: number; y: number; width: number; height: number }, vw: number, vh: number) => {
    expect(b.x).toBeGreaterThanOrEqual(0);
    expect(b.y).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width).toBeLessThanOrEqual(vw);
    expect(b.y + b.height).toBeLessThanOrEqual(vh);
  };

  // Tall window: room below the word, so the popup opens under it, aligned with it.
  await page.setViewportSize({ width: 1280, height: 1000 });
  await open(page, "/ertegi/uz-ur-tuqmoq");
  const w = word(page, "тузоқ");
  await w.click();
  let wb = (await w.boundingBox())!;
  let db = (await dialog(page).boundingBox())!;
  expect(db.y).toBeGreaterThanOrEqual(wb.y + wb.height);
  expect(Math.abs(db.x - wb.x)).toBeLessThanOrEqual(1);
  inside(db, 1280, 1000);
  await page.keyboard.press("Escape");

  // Short window: no room below, so it opens above the word.
  await page.setViewportSize({ width: 1280, height: 600 });
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await w.click();
  wb = (await w.boundingBox())!;
  db = (await dialog(page).boundingBox())!;
  expect(db.y + db.height).toBeLessThanOrEqual(wb.y);
  inside(db, 1280, 600);
});

test("unverified tale shows no dead buttons", async ({ page }) => {
  await open(page, "/ertegi/tt-ugi-kyz");
  await expect(page.getByText("Бұл мұңды ертегі")).toBeVisible();
  // The Kazakh title is not verified either, so it is not shown.
  await expect(page.getByText("Өгей қыз")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "қазақшасы" })).toHaveCount(0);
  await expect(page.getByText("Барлығын қазақша көрсету")).toHaveCount(0);
  await expect(page.getByText("Қысқа нұсқа")).toHaveCount(0);
  await expect(page.getByText("Біліп ал")).toHaveCount(0);
  await expect(page.getByText("— қазақшаға ұқсас сөз")).toHaveCount(0);
  await text(page).locator("button[data-i]").nth(5).click();
  await expect(dialog(page)).toBeVisible();
  await expect(dialog(page)).toContainText("тексерілуде");
  await expect(dialog(page)).not.toContainText("Қырғызша");
});

test("verified Kazakh title is shown under the title", async ({ page }) => {
  await open(page, "/ertegi/uz-ur-tuqmoq");
  await expect(page.locator("article header").getByText("Ұр, тоқпағым!", { exact: true })).toBeVisible();
});

test("short version is the default view and its words open verified popups", async ({ page }) => {
  await open(page, "/ertegi/kz-ur-toqpaq");
  await expect(page.getByRole("button", { name: "Қысқа нұсқа" })).toHaveAttribute("aria-pressed", "true");
  await expect(text(page)).toContainText("Бір жылдан кейін шал қазға бармақшы болып");
  await word(page, "шал").click();
  const d = page.getByRole("dialog", { name: "шал" });
  await expect(d).toBeVisible();
  await expect(d).toContainText("Қарт ер адам.");
  await expect(d).not.toContainText("тексерілуде");
});

test("long tale stays responsive", async ({ page }) => {
  await open(page, "/ertegi/kz-ayaz-bi-long");
  const buttons = text(page).locator("button[data-i]");
  expect(await buttons.count()).toBeGreaterThan(2000);
  const target = buttons.nth(1999);
  await target.scrollIntoViewIfNeeded();
  // Measured in the page: from the click to the dialog being laid out and visible.
  const ms = await target.evaluate(
    (el) =>
      new Promise<number>((resolve) => {
        const t0 = performance.now();
        (el as HTMLElement).click();
        const check = () => {
          const d = document.querySelector('[role="dialog"]');
          const r = d?.getBoundingClientRect();
          if (d && r && r.width > 0 && r.height > 0) resolve(performance.now() - t0);
          else requestAnimationFrame(check);
        };
        check();
      }),
  );
  console.log(`long tale: click on word #2000 -> dialog visible in ${ms.toFixed(1)} ms`);
  test.info().annotations.push({ type: "timing", description: `${ms.toFixed(1)} ms` });
  await expect(dialog(page)).toBeVisible();
  await expect(dialog(page)).toContainText("тексерілуде");
  expect(ms).toBeLessThan(500);
});

test("/ertegi/nope returns 404", async ({ page }) => {
  const res = await page.goto("/ertegi/nope");
  expect(res?.status()).toBe(404);
});
