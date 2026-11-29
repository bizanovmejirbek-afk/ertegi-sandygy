import { expect, test, type Page } from "@playwright/test";

const header = (page: Page) => page.getByRole("banner");
const stored = (page: Page, key: string) => page.evaluate((k) => localStorage.getItem(k), key);

async function login(page: Page) {
  await page.goto("/kiru");
  await page.getByLabel("Сынып коды").fill("alma-5b");
  await page.getByRole("button", { name: "Әрі қарай" }).click();
  await page.getByRole("button", { name: "5Б-02", exact: true }).click();
  await page.getByLabel("Құпия сөз").fill("бота-47");
  await page.getByRole("button", { name: "Кіру", exact: true }).click();
  await page.getByLabel("Атың кім?").fill("Айгерім С.");
  await page.getByRole("button", { name: "Сақтау" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(header(page)).toContainText("Айгерім С. (5Б-02) · Шығу");
}

test("student logs in", async ({ page }) => {
  await login(page);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  // The session survives a full page load in the same browser session.
  await page.reload();
  await expect(header(page)).toContainText("Айгерім С. (5Б-02) · Шығу");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("shared computer asks who you are", async ({ page }) => {
  await login(page);
  // A new browser session on the same computer: cookie and localStorage stay, sessionStorage is gone.
  await page.evaluate(() => sessionStorage.clear());
  await page.reload();
  const dialog = page.getByRole("dialog", { name: "Сен 5Б-02-сің бе?" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Иә" })).toBeFocused();
  // The previous child's name must not show behind the question.
  await expect(header(page)).not.toContainText("Айгерім");
  await dialog.getByRole("button", { name: "Жоқ" }).click();
  await expect(page).toHaveURL(/\/kiru$/);
  await expect(header(page).getByRole("link", { name: "Кіру" })).toBeVisible();
  expect(await stored(page, "es_name")).toBeNull();
  await expect(page.getByRole("heading", { name: "Сынып коды" })).toBeVisible();
});

test("logout clears the name", async ({ page }) => {
  await login(page);
  await header(page).getByRole("button", { name: "Шығу" }).click();
  await expect(header(page).getByRole("link", { name: "Кіру" })).toBeVisible();
  expect(await stored(page, "es_name")).toBeNull();
  await page.reload();
  await expect(header(page).getByRole("link", { name: "Кіру" })).toBeVisible();
  // The device remembers class and number: next time only the secret word is asked.
  await page.goto("/kiru");
  await expect(page.getByRole("heading", { name: "Құпия сөз" })).toBeVisible();
});
