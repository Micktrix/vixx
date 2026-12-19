import { expect, test } from "@playwright/test";
import { localAdmin } from "./db";
import { ADMIN, OFFICE, PASSWORD, loginOk, logout } from "./helpers";

const SCHOOL = "00000000-0000-4000-a000-000000000001";

// Arbejdsområder (19. dec. 2026): Drift og Undervisning med hver sin menu; man lander i det område, man sidst brugte.
test("kontoret skifter område og lander der næste gang", async ({ page }) => {
  await loginOk(page, OFFICE, PASSWORD);
  await expect(page).toHaveURL("/kontor");
  await page.getByRole("navigation", { name: "Skift område" }).getByRole("link", { name: "Undervisning" }).click();
  await expect(page).toHaveURL("/undervisning/materialer");
  await expect(page.getByRole("navigation", { name: "Undervisningsmenu" })).toBeVisible();

  await logout(page);
  await loginOk(page, OFFICE, PASSWORD);
  await expect(page).toHaveURL("/undervisning/materialer");

  // Tilbage til Drift, så andre test lander i kalenderen.
  await page.getByRole("navigation", { name: "Skift område" }).getByRole("link", { name: "Drift" }).click();
  await expect(page).toHaveURL("/kontor");
});

test("admin slår quiz fra: menupunktet og siden forsvinder", async ({ page }) => {
  try {
    await loginOk(page, ADMIN, PASSWORD);
    await page.goto("/kontor/moduler");
    await page.getByLabel("Quiz").uncheck();
    await page.getByRole("button", { name: "Gem" }).click();
    await expect(page.getByText("Gemt.")).toBeVisible();

    await page.goto("/undervisning/materialer");
    const menu = page.getByRole("navigation", { name: "Undervisningsmenu" });
    await expect(menu.getByRole("link", { name: "Materialer", exact: true })).toBeVisible();
    await expect(menu.getByRole("link", { name: "Quiz", exact: true })).toHaveCount(0);
    const res = await page.goto("/undervisning/quiz");
    expect(res?.status()).toBe(404);
  } finally {
    await localAdmin().from("school_modules").delete().eq("school_id", SCHOOL);
    await localAdmin().from("member_preferences").delete().eq("school_id", SCHOOL);
  }
});
