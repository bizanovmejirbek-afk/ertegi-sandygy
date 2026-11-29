import { expect, type Page } from "@playwright/test";

export const header = (page: Page) => page.getByRole("banner");

/**
 * Children of the e2e seed (tests/fixtures/synyp-seed-e2e.json):
 * - 5Б-02 «бота-47»: pre-test taken (the default for the game specs);
 * - 5Б-01 «сова-31»: pre-test taken, «Ур, Туқмоқ!» started long ago (the quiz spec: no 40% wait);
 * - 5Б-03 «кит-58»: pre-test due (the only child test.spec submits for);
 * - 6А-01 «заяц-64» of BEKA-6A: pre taken, the teacher has opened the post-test.
 */
export type Kid = { code: string; label: string; secret: string; name: string };
export const KID = { code: "alma-5b", label: "5Б-02", secret: "бота-47", name: "Айгерім С." } satisfies Kid;
export const QUIZ_KID = { code: "alma-5b", label: "5Б-01", secret: "сова-31", name: "Асқар Б." } satisfies Kid;
export const NEW_KID = { code: "alma-5b", label: "5Б-03", secret: "кит-58", name: "Дана Е." } satisfies Kid;
export const POST_KID = { code: "beka-6a", label: "6А-01", secret: "заяц-64", name: "Ерлан Т." } satisfies Kid;

/** Class code → label → secret word → name → «Сақтау» (where it goes is up to the caller). */
export async function loginSteps(page: Page, kid: Kid = KID) {
  await page.goto("/kiru");
  await page.getByLabel("Сынып коды").fill(kid.code);
  await page.getByRole("button", { name: "Әрі қарай" }).click();
  await page.getByRole("button", { name: kid.label, exact: true }).click();
  await page.getByLabel("Құпия сөз").fill(kid.secret);
  await page.getByRole("button", { name: "Кіру", exact: true }).click();
  await page.getByLabel("Атың кім?").fill(kid.name);
  await page.getByRole("button", { name: "Сақтау" }).click();
}

/** Logs in a child whose pre-test is taken and no post-test is open: the login lands on the home page. */
export async function login(page: Page, kid: Kid = KID) {
  await loginSteps(page, kid);
  await expect(page).toHaveURL(/\/$/);
  await expect(header(page)).toContainText(`${kid.name} (${kid.label}) · Шығу`);
}
