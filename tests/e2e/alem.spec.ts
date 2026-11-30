import { expect, test } from "@playwright/test";
import { QUIZ_KID, login } from "./helpers";

test("logged out: the map shows four lands and a land opens its tales", async ({ page }) => {
  await page.goto("/alem");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ертегі әлемі");
  const lands = page.getByRole("button", { name: /^(Қазақ даласы|Өзбектің бақ-қалалары|Еділ бойы|Ала-Тоо)/ });
  await expect(lands).toHaveCount(4);
  await page.getByRole("button", { name: /^Өзбектің бақ-қалалары/ }).click();
  await expect(page.getByRole("link", { name: "Ур, Туқмоқ!" })).toBeVisible();
});

// 5Б-01 started «Ур, Туқмоқ!» long ago in the seed, so «Оқып болдым» passes the 40% rule at once.
test("a child who finished a tale sees that land's progress", async ({ page }) => {
  await login(page, QUIZ_KID);
  await page.goto("/ertegi/uz-ur-tuqmoq");
  await expect(page.locator("[data-tale-text]")).toHaveAttribute("data-ready", "true");
  const finish = page.getByRole("button", { name: "Оқып болдым" });
  const owl = page.getByLabel("Менің мәтінім");
  // Wait until the end of the tale has loaded: either not finished yet, or already finished (owl shown).
  await expect(finish.or(owl)).toBeVisible();
  if (await finish.isVisible()) await finish.click();
  await expect(owl).toBeVisible();
  await page.goto("/alem");
  await expect(page.getByRole("button", { name: /^Өзбектің бақ-қалалары/ })).toContainText("Оқылды: 1/1");
});

test("«Жоба туралы» opens from the footer and from the map page", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("contentinfo").getByRole("link", { name: "Жоба туралы" }).click();
  await expect(page).toHaveURL(/\/joba-turaly$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Жоба туралы");
  await page.goto("/alem");
  await page.getByRole("main").getByRole("link", { name: "Жоба туралы →" }).click();
  await expect(page).toHaveURL(/\/joba-turaly$/);
});
