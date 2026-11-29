import { expect, test } from "@playwright/test";
import { loginSteps } from "./helpers";

// The only spec that submits a test: other specs' logins may land on /test, but they never answer it.
test("first login goes to the pre-test; 12 questions, no score; then nothing is due", async ({ page }) => {
  await loginSteps(page);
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

  await page.reload();
  await expect(page.getByText("Қазір тапсыратын тест жоқ.")).toBeVisible();
  // The next login goes home.
  await page.goto("/kiru");
  await page.getByLabel("Құпия сөз").fill("бота-47");
  await page.getByRole("button", { name: "Кіру", exact: true }).click();
  await page.getByRole("button", { name: "Сақтау" }).click();
  await expect(page).toHaveURL(/\/$/);
});

test("logged out /test asks for a class login", async ({ page }) => {
  await page.goto("/test");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Тест");
  await expect(page.getByRole("link", { name: "Ұпай жинау үшін сыныпқа кір." })).toHaveAttribute("href", "/kiru");
});
