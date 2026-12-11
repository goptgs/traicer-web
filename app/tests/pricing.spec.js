const { test, expect } = require("@playwright/test");
const path = require("node:path");
const { ensureC1382 } = require("../test/make-clips");
const { uploadChooser } = require("./helpers/clip");

test.beforeAll(() => {
  ensureC1382();
});

test("landing Pricing Plans shows Free, PowerUser, and the Free Top-Up", async ({ page }) => {
  const file = path.resolve(__dirname, "../../index.html");
  await page.goto("file://" + file);
  await expect(page.getByRole("link", { name: "Pricing Plans" })).toBeVisible();
  await page.getByRole("link", { name: "Pricing Plans" }).click();
  await expect(page.locator("#pricing")).toBeVisible();
  await expect(page.locator('[data-plan="free"]')).toContainText("Up to 10 exported traicers per month");
  await expect(page.locator('[data-plan="poweruser"]')).toContainText("All-you-can-eat traicing");
  await expect(page.locator('[data-plan="poweruser"]')).toContainText("$29 a year");
  await expect(page.locator('[data-pack="100"]')).toHaveText("For a Free account: $4.99 per 100 export Tokens");
  await expect(page.locator('[data-plan="pro"]')).toHaveCount(0);
  await expect(page.locator('[data-plan="studio"]')).toHaveCount(0);
  await expect(page.locator('[data-pack="25"]')).toHaveCount(0);
  await expect(page.locator('[data-pack="300"]')).toHaveCount(0);
  await expect(page.locator("#pricing")).toContainText("An export is used only when you download a result you like");
  const text = await page.locator("body").innerText();
  expect(text).not.toContain("Credit");
  expect(text).not.toContain("Studio");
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
  await expect(page.locator("#token-balance")).toHaveText("10 Tokens");
  await page.locator("#plan-badge").click();
  await expect(page.locator("#plan-modal")).toBeVisible();
  await expect(page.locator("#plan-signup")).toBeVisible();
  await expect(page.locator("#upgrade-poweruser")).toBeVisible();
  await expect(page.locator("#downgrade-free")).toBeVisible();
  await expect(page.locator("#upgrade-pro-month")).toHaveCount(0);
  await expect(page.locator("#upgrade-studio-year")).toHaveCount(0);
  await expect(page.locator("#downgrade-pro")).toHaveCount(0);
  await expect(page.locator("#topup-25")).toHaveCount(0);
  await expect(page.locator("#topup-300")).toHaveCount(0);
  await expect(page.locator("#topup-100")).toContainText("100 export Tokens");
  await expect(page.locator("#checkout-note")).toContainText("unwired");
});

test("sign-up is asked at Export, then PowerUser and Free change the plan", async ({ page }) => {
  await openGuest(page);
  await page.evaluate(() => {
    const button = document.getElementById("export");
    if (button) button.setAttribute("aria-disabled", "false");
  });
  await page.locator("#export").dispatchEvent("click");
  await expect(page.locator("#signup-at-export")).toBeVisible();
  await page.locator("#plan-email").fill("golfer@example.com");
  await page.locator("#plan-signup-submit").click();
  await expect(page.locator("#plan-account")).toHaveText("Account: golfer@example.com");
  await expect(page.locator("#plan-status")).toHaveText("Plan: Free");
  await expect(page.locator("#plan-balance")).toHaveText("Token balance: 10 Tokens");
  await page.locator("#upgrade-poweruser").click();
  await expect(page.locator("#plan-name")).toHaveText("PowerUser");
  await expect(page.locator("#token-balance")).toHaveText("Unlimited");
  await expect(page.locator("#plan-balance")).toHaveText("Token balance: Unlimited");
  await expect(page.locator("#topup-100")).toHaveCount(0);
  await page.locator("#downgrade-free").click();
  await expect(page.locator("#plan-name")).toHaveText("Free");
  await expect(page.locator("#token-balance")).toHaveText("10 Tokens");
  await page.locator("#topup-100").click();
  await expect(page.locator("#token-balance")).toHaveText("110 Tokens");
});

test("invite link is shown after sign-up and names the Free export allowance", async ({ page }) => {
  await openGuest(page);
  await page.locator("#plan-badge").click();
  await page.locator("#plan-email").fill("host@example.com");
  await page.locator("#plan-signup-submit").click();
  await expect(page.locator("#invite-note")).toContainText("Free export allowance of 10 Tokens");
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
  await expect(page.locator("#token-balance")).toHaveText("10 Tokens");
});
