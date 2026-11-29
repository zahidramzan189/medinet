import { expect, test } from "@playwright/test";

test("landing page renders hero, search and illustrations", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Every pharmacy shelf/ })).toBeVisible();
  await expect(page.getByRole("combobox")).toBeVisible();
  for (const img of await page.locator("main img").all()) {
    const ok = await img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0);
    expect(ok).toBeTruthy();
  }
});

test("public search shows results page", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("combobox").fill("panadol");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page).toHaveURL(/\/search\?q=panadol/);
  await expect(page.getByText(/result/)).toBeVisible();
});

test("protected route redirects to login", async ({ page }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/login\?next=%2Fadmin/);
});

test("login form validates input", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("Enter a valid email")).toBeVisible();
  await page.getByRole("button", { name: "Show password" }).click();
  await expect(page.getByLabel("Password", { exact: true })).toHaveAttribute("type", "text");
});
