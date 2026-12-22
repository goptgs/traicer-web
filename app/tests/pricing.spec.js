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

async function finishMagicLink(page, email) {
  await page.evaluate(() => {
    window.supabase = {
      createClient: () => ({
        auth: { signInWithOtp: async () => ({ error: null }) },
      }),
    };
  });
  await page.locator("#magic-email").fill(email);
  await page.locator("#magic-send").click();
  await expect(page.locator("#magic-status")).toContainText("Check your inbox for your magic link.");
  const token = await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem("traicer.magic") || "{}"))[0]);
  const popupPromise = page.waitForEvent("popup");
  await page.evaluate((magic) => {
    window.open(location.origin + location.pathname + "?magic=" + encodeURIComponent(magic), "_blank");
  }, token);
  const popup = await popupPromise;
  await popup.waitForURL(/magic=/);
  await expect.poll(() => page.evaluate(() => window.TraicerPricing.hasAccount())).toBe(true);
  await expect(page.locator("#magic-gate")).toHaveCount(0);
  await popup.close();
}

test("editor badge shows the plan and Token count, and opens the plan modal", async ({ page }) => {
  await openGuest(page);
  await expect(page.locator("#plan-name")).toHaveText("Free");
  await expect(page.locator("#token-balance")).toHaveText("10 Tokens");
  await page.locator("#plan-badge").click();
  await expect(page.locator("#plan-modal")).toBeVisible();
  await expect(page.locator("#upgrade-poweruser")).toBeVisible();
  await expect(page.locator("#downgrade-free")).toBeVisible();
  await expect(page.locator("#upgrade-pro-month")).toHaveCount(0);
  await expect(page.locator("#upgrade-studio-year")).toHaveCount(0);
  await expect(page.locator("#downgrade-pro")).toHaveCount(0);
  await expect(page.locator("#topup-25")).toHaveCount(0);
  await expect(page.locator("#topup-300")).toHaveCount(0);
  await expect(page.locator("#topup-100")).toContainText("100 export Tokens");
  await expect(page.locator("#checkout-note")).toContainText("after payment succeeds");
});

test("magic link at Export, then PowerUser and Free change the plan", async ({ page }) => {
  await openGuest(page);
  await page.evaluate(() => {
    const button = document.getElementById("export");
    if (button) button.setAttribute("aria-disabled", "false");
  });
  await page.locator("#export").dispatchEvent("click");
  await expect(page.locator("#magic-gate")).toBeVisible();
  await finishMagicLink(page, "golfer@example.com");
  await page.locator("#plan-badge").click();
  await expect(page.locator("#account-placeholder")).toBeVisible();
  await expect(page.locator("#account-plan")).toHaveText("Plan: Free");
  await expect(page.locator("#account-tokens")).toContainText("10 Tokens");
  await page.locator("#account-buy").click();
  await page.locator("#checkout-poweruser").click();
  await page.route("**/functions/v1/create-checkout-session", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ url: "https://checkout.stripe.test/session", sessionId: "cs_test_poweruser" }),
    });
  });
  await page.evaluate(() => { window.__traicerCheckoutNoRedirect = true; });
  await page.locator("#checkout-pay").click();
  await expect(page.locator("#checkout-placeholder > div #checkout-status")).toContainText("Opening Stripe test checkout.");
  await expect(page.locator("#plan-name")).toHaveText("Free");
  await page.evaluate(() => {
    window.TraicerCheckout.applyGrant({
      status: "granted",
      offer: "poweruser",
      sessionId: "cs_test_poweruser",
      email: "golfer@example.com",
    });
  });
  await expect(page.locator("#plan-name")).toHaveText("PowerUser");
  await expect(page.locator("#token-balance")).toHaveText("Unlimited");
  await page.locator("#checkout-cancel").click();
  await expect(page.locator("#account-unlimited")).toBeVisible();
  await page.locator("#account-back").click();
  await page.evaluate(() => {
    window.TraicerPricing.applyOffer("free");
  });
  await expect(page.locator("#plan-name")).toHaveText("Free");
  await expect(page.locator("#token-balance")).toHaveText("10 Tokens");
  await page.evaluate(() => {
    window.TraicerPricing.applyOffer("topup100");
  });
  await expect(page.locator("#token-balance")).toHaveText("110 Tokens");
});

test("invite link is shown after the magic link and names the Free export allowance", async ({ page }) => {
  await openGuest(page);
  await page.evaluate(() => {
    const button = document.getElementById("export");
    if (button) button.setAttribute("aria-disabled", "false");
  });
  await page.locator("#export").dispatchEvent("click");
  await finishMagicLink(page, "host@example.com");
  await page.locator("#plan-badge").click();
  await expect(page.locator("#account-placeholder")).toBeVisible();
  await page.locator("#account-back").click();
  await page.evaluate(() => window.TraicerPricing.openModal("plan"));
  await expect(page.locator("#invite-note")).toContainText("Free export allowance of 10 Tokens");
  await expect(page.locator("#invite-link")).toContainText("invite=");
});

test("guest Export asks for a magic link", async ({ page }) => {
  await openGuest(page);
  await page.evaluate(() => {
    const button = document.getElementById("export");
    if (button) button.setAttribute("aria-disabled", "false");
  });
  await page.locator("#export").dispatchEvent("click");
  await expect(page.locator("#magic-lead")).toHaveText("Do the magic email link to activate them.");
  await expect(page.locator("#token-balance")).toHaveText("10 Tokens");
  await expect(page.locator("#screen-a")).toHaveCount(1);
});
