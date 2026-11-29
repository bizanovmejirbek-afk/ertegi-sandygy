import { expect, test } from "@playwright/test";
import { NEW_KID, POST_KID, header, loginSteps } from "./helpers";

const TALE = "/ertegi/uz-ur-tuqmoq";

// The only spec that submits a test (for 5Б-03, whose pre-test is due in the seed).
test("first login goes to the pre-test; the game waits for it; 12 questions, no score; then nothing is due", async ({
  page,
}) => {
  await loginSteps(page, NEW_KID);
  await expect(page).toHaveURL(/\/test$/);
  await expect(header(page).getByRole("link", { name: "Тест", exact: true })).toHaveAttribute("href", "/test");

  // Before the pre-test the tale can be read, but the game is closed.
  await page.goto(TALE);
  await expect(page.locator("[data-tale-text]")).toHaveAttribute("data-ready", "true");
  await expect(page.getByText("Алдымен тестті тапсыр.")).toBeVisible();
  await expect(page.getByRole("button", { name: "қауырсын" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Оқып болдым" })).toHaveCount(0);
  await page.getByRole("link", { name: "Тестке өту →" }).click();
  await expect(page).toHaveURL(/\/test$/);

  await expect(page.getByText("Бұл тест ұпай бермейді. Білетініңді белгіле.")).toBeVisible();
  for (let i = 1; i <= 12; i++) {
    const q = page.getByRole("group", { name: `Сұрақ ${i}/12` });
    await expect(q).toContainText(`Сұрақ ${i}/12`);
    await expect(q.getByRole("button", { name: "Келесі" })).toBeDisabled();
    await q.getByRole("button", { pressed: false }).first().click();
    await q.getByRole("button", { name: "Келесі" }).click();
  }
  await expect(page.getByText("Рақмет! Тест аяқталды.")).toBeVisible();
  await expect(page.locator("main")).not.toContainText("/12");
  await expect(page.getByRole("link", { name: "Ертегілерге →" })).toHaveAttribute("href", "/");

  await page.reload();
  await expect(page.getByText("Қазір тапсыратын тест жоқ.")).toBeVisible();
  await expect(header(page).getByRole("link", { name: "Тест", exact: true })).toHaveCount(0);
  // The game is open now.
  await page.goto(TALE);
  await expect(page.getByRole("button", { name: "Оқып болдым" })).toBeVisible();
  await expect(page.getByText("Алдымен тестті тапсыр.")).toHaveCount(0);
  // The next login goes home.
  await page.goto("/kiru");
  await page.getByLabel("Құпия сөз").fill(NEW_KID.secret);
  await page.getByRole("button", { name: "Кіру", exact: true }).click();
  await page.getByRole("button", { name: "Сақтау" }).click();
  await expect(page).toHaveURL(/\/$/);
});

test("the teacher opened the post-test: login goes to /test and the header shows «Тест»", async ({ page }) => {
  // Class BEKA-6A is seeded with the post-test open (the teacher's «open» action needs Supabase
  // auth, which the memory-store e2e server has not got); 6А-01 has taken the pre-test.
  await loginSteps(page, POST_KID);
  await expect(page).toHaveURL(/\/test$/);
  const link = header(page).getByRole("link", { name: "Тест", exact: true });
  await expect(link).toHaveAttribute("href", "/test");
  await expect(page.getByRole("group", { name: "Сұрақ 1/12" })).toBeVisible();
  // A due post-test never closes the game.
  await page.goto(TALE);
  await expect(page.getByRole("button", { name: "Оқып болдым" })).toBeVisible();
  await expect(header(page).getByRole("link", { name: "Тест", exact: true })).toBeVisible();
});

test("logged out /test asks for a class login", async ({ page }) => {
  await page.goto("/test");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Тест");
  await expect(page.getByRole("link", { name: "Ұпай жинау үшін сыныпқа кір." })).toHaveAttribute("href", "/kiru");
});
