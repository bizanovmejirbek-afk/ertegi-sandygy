import { expect, test } from "@playwright/test";
import { POST_KID, loginSteps } from "./helpers";

test("logged out: the map shows four lands and a land opens its tales", async ({ page }) => {
  await page.goto("/alem");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ертегі әлемі");
  const lands = page.getByRole("button", { name: /^(Қазақ даласы|Өзбектің бақ-қалалары|Еділ бойы|Ала-Тоо)/ });
  await expect(lands).toHaveCount(4);
  await page.getByRole("button", { name: /^Өзбектің бақ-қалалары/ }).click();
  await expect(page.getByRole("link", { name: "Ур, Туқмоқ!" })).toBeVisible();
});

// 6А-01 started «Үги кыз» long ago in the seed, so «Оқып болдым» passes the 40% rule at once.
// (Not 5Б-01: oiyn.spec needs 5Б-01's «Ур, Туқмоқ!» unfinished.) A due post-test never closes the game.
test("a child who finished a tale sees that land's progress", async ({ page }) => {
  await loginSteps(page, POST_KID);
  await expect(page).toHaveURL(/\/test$/);
  await page.goto("/ertegi/tt-ugi-kyz");
  await expect(page.locator("[data-tale-text]")).toHaveAttribute("data-ready", "true");
  const finish = page.getByRole("button", { name: "Оқып болдым" });
  await expect(finish).toBeVisible();
  await Promise.all([
    page.waitForResponse((r) => r.request().method() === "POST" && r.url().includes("/api/") && r.ok()),
    finish.click(),
  ]);
  await page.goto("/alem");
  await expect(page.getByRole("button", { name: /^Еділ бойы/ })).toContainText("Оқылды: 1/1");
  await expect(page.getByRole("button", { name: /^Өзбектің бақ-қалалары/ })).toContainText("Оқылды: 0/1");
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
