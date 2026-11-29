import { expect, test } from "@playwright/test";
import { header, login } from "./helpers";

test("logged-out /synyp asks for a class login, no nav links", async ({ page }) => {
  await page.goto("/synyp");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Сыныбым");
  await expect(page.getByRole("link", { name: "Ұпай жинау үшін сыныпқа кір." })).toHaveAttribute("href", "/kiru");
  await expect(header(page).getByRole("link", { name: "Сыныбым" })).toHaveCount(0);
});

test("logged in: own name on own row only, badges and secret book", async ({ page }) => {
  await login(page);
  await header(page).getByRole("link", { name: "Сыныбым" }).click();
  await expect(page).toHaveURL(/\/synyp$/);
  await expect(page.getByText(/^Менің орным: \d+$/)).toBeVisible();
  const top = page.getByRole("list", { name: "ТОП-10" });
  await expect(top).toContainText("Айгерім С. (5Б-02)");
  await expect(top.getByText("Айгерім С.")).toHaveCount(1);
  await page.getByRole("button", { name: "Барлығы" }).click();
  await expect(page.getByRole("button", { name: "Барлығы" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("heading", { name: "Менің белгішелерім" })).toBeVisible();
  await expect(page.getByText("10 құпия тап")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Құпия кітабым" })).toBeVisible();
  await expect(header(page).getByRole("link", { name: "Сандық" })).toHaveAttribute("href", "/sandyq");
});
