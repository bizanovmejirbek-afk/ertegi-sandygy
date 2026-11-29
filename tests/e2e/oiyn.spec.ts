import { expect, test, type Page } from "@playwright/test";
import { QUIZ_KID, login } from "./helpers";

// uz-ur-tuqmoq carries the fixture game: a feather «қауырсын», a secret to «Үги кыз», two questions.
const TALE = "/ertegi/uz-ur-tuqmoq";
const text = (page: Page) => page.locator("[data-tale-text]");
const toast = (page: Page) => page.getByRole("status");

async function open(page: Page) {
  await page.goto(TALE);
  await expect(text(page)).toHaveAttribute("data-ready", "true");
}

test("logged-out reader sees no game", async ({ page }) => {
  await open(page);
  const line = page.getByRole("link", { name: "Ұпай жинау үшін сыныпқа кір." });
  await expect(line).toBeVisible();
  await expect(line).toHaveAttribute("href", "/kiru");
  await expect(page.getByRole("button", { name: "қауырсын" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Құпия белгі" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Оқып болдым" })).toHaveCount(0);
  // The default next tale is the twin.
  await expect(page.getByRole("link", { name: "Келесі ертегі: Ұр, тоқпағым, ұр! →" })).toHaveAttribute(
    "href",
    "/ertegi/kz-ur-toqpaq",
  );
});

test("finds a hidden object and gets 5 points", async ({ page }) => {
  await login(page);
  await open(page);
  const obj = text(page).getByRole("button", { name: "қауырсын" });
  await expect(obj).toBeVisible();
  // Right after «лайлак» in the first paragraph.
  await expect(obj.locator("xpath=preceding-sibling::button[1]")).toHaveText("лайлак");
  await obj.click();
  await expect(toast(page)).toContainText("+5 ұпай! Сен қауырсын таптың");
  await expect(obj).toHaveAttribute("data-found", "true");
  // The toast goes away after 3 s.
  await expect(toast(page)).toHaveText("", { timeout: 5000 });
  // The find is kept on the server.
  await page.reload();
  await expect(text(page).getByRole("button", { name: "қауырсын" })).toHaveAttribute("data-found", "true");
});

test("answers a question", async ({ page }) => {
  // 5Б-01's reading of this tale was started long ago in the seed, so the 40% rule is already met:
  // the server clock decides, nothing is faked on the client.
  await login(page, QUIZ_KID);
  await open(page);
  const q1 = page.getByRole("group", { name: "Сұрақ 1/2" });
  // The questions open only once the tale is read to the end.
  await expect(page.getByRole("button", { name: "Оқып болдым" })).toBeVisible();
  await expect(q1).toHaveCount(0);
  await page.getByRole("button", { name: "Оқып болдым" }).click();
  await expect(toast(page)).toContainText("+10 ұпай!");
  await expect(q1).toContainText("Тұзаққа кім түсті?");
  await q1.getByRole("button", { name: "Лайлақ" }).click();
  await expect(q1).toContainText("Дұрыс!");
  await expect(toast(page)).toContainText("+3 ұпай!");
  const q2 = page.getByRole("group", { name: "Сұрақ 2/2" });
  await q2.getByRole("button", { name: "Үйіне алып кетті" }).click();
  await expect(q2).toContainText("Дұрыс жауап: Жіберіп жіберді");
  await expect(page.getByRole("link", { name: "Сөздерді сандықта ойна →" })).toHaveAttribute("href", "/sandyq");
  // A secret: no navigation, «Үги кыз» becomes the next tale.
  await page.getByRole("button", { name: "Құпия белгі" }).click();
  await expect(toast(page)).toContainText("Жаңа ертегі ашылды!");
  await expect(page).toHaveURL(new RegExp(`${TALE}$`));
  await expect(page.getByRole("link", { name: "Келесі ертегі: Үги кыз →" })).toBeVisible();
});
