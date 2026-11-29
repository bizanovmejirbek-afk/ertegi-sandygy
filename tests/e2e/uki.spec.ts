import { expect, test } from "@playwright/test";
import { QUIZ_KID, login } from "./helpers";

// 5Б-01 started «Ур, Туқмоқ!» long ago in the seed, so «Оқып болдым» passes the 40% rule at once.
test("a finished tale shows «Ақылды үкі», which answers a retelling", async ({ page }) => {
  await login(page, QUIZ_KID);
  await page.goto("/ertegi/uz-ur-tuqmoq");
  await expect(page.locator("[data-tale-text]")).toHaveAttribute("data-ready", "true");
  const finish = page.getByRole("button", { name: "Оқып болдым" });
  if (await finish.isVisible()) await finish.click();

  const box = page.getByLabel("Менің мәтінім");
  await expect(box).toBeVisible();
  await expect(page.getByText("Бүгін тағы 5 рет жібере аласың.")).toBeVisible();
  await box.fill("Лайлак шалға тоқпақ берді. Шал байға барды.");
  await page.getByRole("button", { name: "Ақылды үкіге жіберу" }).click();
  await expect(page.getByText("Жарайсың! Бұл — сынақ жауабы.")).toBeVisible();
  await expect(page.getByText("Бүгін тағы 4 рет жібере аласың.")).toBeVisible();
});

test("logged out: no owl", async ({ page }) => {
  await page.goto("/ertegi/uz-ur-tuqmoq");
  await expect(page.locator("[data-tale-text]")).toHaveAttribute("data-ready", "true");
  await expect(page.getByText("Ақылды үкі")).toHaveCount(0);
});
