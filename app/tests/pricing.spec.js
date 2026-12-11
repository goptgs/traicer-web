const { test, expect } = require("@playwright/test");
const path = require("node:path");
const { ensureC1382 } = require("../test/make-clips");
const { uploadChooser } = require("./helpers/clip");

test.beforeAll(() => {
  ensureC1382();
});

test("landing Pricing Plans shows the test Token plans", async ({ page }) => {
  const file = path.resolve(__dirname, "../../index.html");
  await page.goto("file://" + file);
  await expect(page.getByRole("link", { name: "Pricing Plans" })).toBeVisible();
  await page.getByRole("link", { name: "Pricing Plans" }).click();
  await expect(page.locator("#pricing")).toBeVisible();
  await expect(page.locator('[data-plan="free"]')).toContainText("5 Tokens a month");
  await expect(page.locator('[data-plan="pro"]')).toContainText("$4.99 a month or $29 a year");
  await expect(page.locator('[data-plan="pro"]')).toContainText("300 Tokens a month");
  await expect(page.locator('[data-plan="studio"]')).toContainText("$6.99 a month or $49 a year");
  await expect(page.locator('[data-plan="studio"]')).toContainText("600 Tokens a month");
  await expect(page.locator('[data-pack="25"]')).toHaveText("25 Tokens for $2.49");
  await expect(page.locator('[data-pack="100"]')).toHaveText("100 Tokens for $4.99");
  await expect(page.locator('[data-pack="300"]')).toHaveText("300 Tokens for $9.99");
  await expect(page.locator("#pricing")).toContainText("25 Tokens");
  const text = await page.locator("body").innerText();
  expect(text).not.toContain("Credit");
});

async function openGuest(page) {
  await page.goto("/");
  const chooser = await uploadChooser(page);
  await chooser.setFiles("test-clips/c1382.mp4");
  await expect(page.locator("#screen-editor")).toBeVisible({ timeout: 20000 });
}

test("editor badge shows the plan and Token count, and opens the plan modal", async ({ page }) => {
  await openGuest(page);
  await expect(page.locator("#plan-name")).toHaveText("Free");
  await expect(page.locator("#token-balance")).toHaveText("5 Tokens");
  await page.locator("#plan-badge").click();
  await expect(page.locator("#plan-modal")).toBeVisible();
  await expect(page.locator("#plan-signup")).toBeVisible();
  await expect(page.locator("#upgrade-pro-month")).toBeVisible();
  await expect(page.locator("#upgrade-studio-year")).toBeVisible();
  await expect(page.locator("#downgrade-free")).toBeVisible();
  await expect(page.locator("#downgrade-pro")).toBeVisible();
  await expect(page.locator("#topup-25")).toContainText("25 Tokens");
  await expect(page.locator("#checkout-note")).toContainText("unwired");
});

test("sign-up is asked at Export, then upgrade and downgrade change the plan", async ({ page }) => {
  await openGuest(page);
  await page.evaluate(() => {
    const button = document.getElementById("export");
    if (button) button.setAttribute("aria-disabled", "false");
  });
  await page.locator("#export").dispatchEvent("click");
  await expect(page.locator("#signup-at-export")).toBeVisible();
  await page.locator("#plan-email").fill("golfer@example.com");
  await page.locator("#plan-signup-submit").click();
  await expect(page.locator("#plan-status")).toContainText("golfer@example.com");
  await page.locator("#upgrade-pro-month").click();
  await expect(page.locator("#plan-name")).toHaveText("Pro");
  await expect(page.locator("#token-balance")).toHaveText("300 Tokens");
  await page.locator("#upgrade-studio-month").click();
  await expect(page.locator("#plan-name")).toHaveText("Studio");
  await expect(page.locator("#token-balance")).toHaveText("600 Tokens");
  await page.locator("#downgrade-pro").click();
  await expect(page.locator("#plan-name")).toHaveText("Pro");
  await page.locator("#downgrade-free").click();
  await expect(page.locator("#plan-name")).toHaveText("Free");
  await expect(page.locator("#token-balance")).toHaveText("5 Tokens");
  await page.locator("#topup-25").click();
  await expect(page.locator("#token-balance")).toHaveText("30 Tokens");
});

test("invite link is shown after sign-up and names the 25 Token pack", async ({ page }) => {
  await openGuest(page);
  await page.locator("#plan-badge").click();
  await page.locator("#plan-email").fill("host@example.com");
  await page.locator("#plan-signup-submit").click();
  await expect(page.locator("#invite-note")).toContainText("25 Tokens");
  await expect(page.locator("#invite-link")).toContainText("invite=");
});

test("guest Export opens sign-up", async ({ page }) => {
  await openGuest(page);
  await page.evaluate(() => {
    const button = document.getElementById("export");
    if (button) button.setAttribute("aria-disabled", "false");
  });
  await page.locator("#export").dispatchEvent("click");
  await expect(page.locator("#signup-at-export")).toHaveText("Sign up to Export this Traicer.");
  await expect(page.locator("#token-balance")).toHaveText("5 Tokens");
});
