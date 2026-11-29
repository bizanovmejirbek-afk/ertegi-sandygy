import { expect, type Page } from "@playwright/test";

export const header = (page: Page) => page.getByRole("banner");

/** Class code → 5Б-02 → «бота-47» → name «Айгерім С.» → «Сақтау» (where it goes is up to the caller). */
export async function loginSteps(page: Page) {
  await page.goto("/kiru");
  await page.getByLabel("Сынып коды").fill("alma-5b");
  await page.getByRole("button", { name: "Әрі қарай" }).click();
  await page.getByRole("button", { name: "5Б-02", exact: true }).click();
  await page.getByLabel("Құпия сөз").fill("бота-47");
  await page.getByRole("button", { name: "Кіру", exact: true }).click();
  await page.getByLabel("Атың кім?").fill("Айгерім С.");
  await page.getByRole("button", { name: "Сақтау" }).click();
}

/**
 * Logs in as 5Б-02 of the e2e seed (class ALMA-5B, secret «бота-47») and saves the name. Until a
 * spec takes the pre-test the login lands on /test; this helper then goes home.
 */
export async function login(page: Page) {
  await loginSteps(page);
  await expect(page).toHaveURL(/\/(test)?$/);
  if (new URL(page.url()).pathname === "/test") await page.goto("/");
  await expect(page).toHaveURL(/\/$/);
  await expect(header(page)).toContainText("Айгерім С. (5Б-02) · Шығу");
}
