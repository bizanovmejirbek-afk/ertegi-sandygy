import { expect, test } from "@playwright/test";
import { login } from "./helpers";

const TALE = "/ertegi/uz-ur-tuqmoq";

test("logged-out /sandyq asks for a class login", async ({ page }) => {
  await page.goto("/sandyq");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Сөз сандығым");
  await expect(page.getByRole("link", { name: "Ұпай жинау үшін сыныпқа кір." })).toHaveAttribute("href", "/kiru");
  // Logged out the home page shows no «Жалғастыру».
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Ертегілер" })).toBeVisible();
  await expect(page.getByRole("link", { name: /^Жалғастыру:/ })).toHaveCount(0);
});

test("a word goes into the chest, the game checks it, home offers «Жалғастыру»", async ({ page }) => {
  await login(page);
  await page.goto(TALE);
  const text = page.locator("[data-tale-text]");
  await expect(text).toHaveAttribute("data-ready", "true");
  await text.getByRole("button", { name: "тузоқ", exact: true }).first().click();
  const d = page.getByRole("dialog", { name: "тузоқ" });
  await d.getByRole("button", { name: "Сандыққа", exact: true }).click();
  await expect(d.getByRole("button", { name: "Сандыққа салынды" })).toBeVisible();

  await page.goto("/sandyq");
  const list = page.getByRole("list", { name: "Сандықтағы сөздер" });
  await expect(list).toContainText("тузоқ");
  await expect(list).toContainText("тұзақ");
  await page.getByRole("button", { name: "Ойнау" }).click();
  const card = page.getByRole("group", { name: "Сөз 1/1" });
  await expect(card).toContainText("тузоқ");
  await expect(card.getByRole("button")).toHaveCount(4);
  await card.getByRole("button", { name: "тұзақ", exact: true }).click();
  await expect(card).toContainText("Дұрыс! +2");
  await page.getByRole("button", { name: "Келесі" }).click();
  await expect(page.getByText("Ойын бітті: 1/1 дұрыс")).toBeVisible();
  await page.getByRole("button", { name: "Сандыққа қайту" }).click();
  await expect(list.getByLabel("үйренілді")).toBeVisible();

  await page.goto("/");
  const cont = page.getByRole("link", { name: "Жалғастыру: Ур, Туқмоқ! →" });
  await expect(cont).toHaveAttribute("href", TALE);
});
