const { test, expect } = require("@playwright/test");
const { ensureC1382 } = require("../test/make-clips");
const { uploadChooser } = require("./helpers/clip");

test.beforeAll(() => {
  ensureC1382();
});

async function openGuest(page) {
  await page.goto("/");
  const chooser = await uploadChooser(page);
  await chooser.setFiles("test-clips/c1382.mp4");
  await expect(page.locator("#screen-editor")).toBeVisible({ timeout: 20000 });
}

async function forceExport(page) {
  await page.evaluate(() => {
    const button = document.getElementById("export");
    if (button) button.setAttribute("aria-disabled", "false");
  });
  await page.locator("#export").dispatchEvent("click");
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
  await expect(page.locator("#screen-editor")).toBeVisible();
  await popup.close();
}

test("guest can upload and edit, and Close — keep preview returns to the editor", async ({ page }) => {
  await openGuest(page);
  await expect(page.locator("#screen-editor")).toBeVisible();
  await expect(page.getByText("Sign Up")).toHaveCount(0);
  await forceExport(page);
  await expect(page.locator("#magic-gate")).toBeVisible();
  await expect(page.locator("#magic-tokens")).toHaveText("You have 10 free export tokens.");
  await page.locator("#magic-close").click();
  await expect(page.locator("#magic-gate")).toHaveCount(0);
  await expect(page.locator("#screen-editor")).toBeVisible();
  const text = await page.locator("body").innerText();
  expect(text).not.toContain("Credit");
});

test("magic link signs in, and Account and checkout stay functional placeholders", async ({ page }) => {
  await openGuest(page);
  await forceExport(page);
  await finishMagicLink(page, "early@example.com");
  await page.locator("#plan-badge").click();
  await expect(page.locator("#account-placeholder")).toBeVisible();
  await expect(page.locator("#account-placeholder-note")).toContainText("not a designed Account page");
  await expect(page.locator("#account-plan")).toHaveText("Plan: Free");
  await expect(page.locator("#account-reset")).toContainText("resets monthly");
  await page.locator("#account-buy").click();
  await expect(page.locator("#checkout-placeholder")).toBeVisible();
  await expect(page.locator("#checkout-placeholder-note")).toContainText("not designed here");
  await page.locator("#checkout-topup").click();
  await expect(page.locator("#checkout-offer-price")).toHaveText("$4.99 for 100 export tokens");
  await page.locator("#checkout-cancel").click();
  await expect(page.locator("#account-placeholder")).toBeVisible();
  await expect(page.locator("#account-tokens")).toContainText("10 Tokens");
  await page.locator("#account-buy").click();
  await page.locator("#checkout-topup").click();
  await page.locator("#checkout-pay").click();
  await expect(page.locator("#account-tokens")).toContainText("110 Tokens");
  await page.locator("#account-back").click();
  await expect(page.locator("#screen-sessions")).toBeVisible();
  await expect(page.locator("#sessions-date")).toBeVisible();
  await page.locator("#sessions-edit").click();
  await expect(page.locator("#screen-editor")).toBeVisible();
});

test("checkout cancel from a token gate returns to the editor with no new tokens", async ({ page }) => {
  await openGuest(page);
  await forceExport(page);
  await finishMagicLink(page, "empty@example.com");
  await page.evaluate(() => {
    const account = window.TraicerPricing.wallet();
    account.planTokens = 0;
    account.topupTokens = 0;
  });
  await page.evaluate(() => window.TraicerFlow.openCheckout(null, "editor"));
  await expect(page.locator("#checkout-placeholder")).toBeVisible();
  await page.locator("#checkout-cancel").click();
  await expect(page.locator("#checkout-placeholder")).toHaveCount(0);
  await expect(page.locator("#screen-editor")).toBeVisible();
  await expect(page.locator("#plan-name")).toHaveText("Free");
});

test("a magic link with no originating tab opens the export session and a download window", async ({ page, context }) => {
  await openGuest(page);
  await page.locator("#step-forward").click();
  await page.mouse.click(400, 280);
  await expect.poll(() => page.evaluate(() => window.MarkingClip.marks["Initial Ball Position"])).not.toBeNull();
  await forceExport(page);
  await finishMagicLink(page, "return@example.com");
  await expect.poll(() => page.evaluate(() => {
    const day = JSON.parse(localStorage.getItem("traicer.daySession") || "null");
    return !!(day && day.clips && day.clips.some((clip) => clip.name === "c1382.mp4" && !clip.deleted));
  })).toBe(true);
  await expect.poll(() => page.evaluate(() => new Promise((resolve) => {
    const day = JSON.parse(localStorage.getItem("traicer.daySession") || "null");
    if (!day) { resolve(false); return; }
    const req = indexedDB.open("traicer-day", 1);
    req.onerror = () => resolve(false);
    req.onsuccess = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("clips")) { resolve(false); return; }
      const read = db.transaction("clips", "readonly").objectStore("clips").get(day.date + ":c1382.mp4");
      read.onsuccess = () => resolve(!!(read.result && read.result.blob));
      read.onerror = () => resolve(false);
    };
  }))).toBe(true);
  await page.evaluate(() => {
    localStorage.setItem("traicer.magic", JSON.stringify({
      losttab: { email: "return@example.com", tab: "missing-tab", resumeExport: true, created: Date.now() }
    }));
  });
  const opened = [];
  context.on("page", (openedPage) => { opened.push(openedPage); });
  await page.goto("/?magic=losttab");
  await expect.poll(() => opened.length).toBeGreaterThan(1);
  const urls = [];
  for (const openedPage of opened) {
    await openedPage.waitForLoadState();
    urls.push(openedPage.url());
  }
  expect(urls.some((url) => url.includes("resume=export"))).toBe(true);
  expect(urls.some((url) => url.includes("download=1"))).toBe(true);
  const resume = opened.find((openedPage) => openedPage.url().includes("resume=export"));
  await expect(resume.locator("#screen-editor")).toBeVisible({ timeout: 20000 });
  await expect(resume.locator("#screen-editor").getByText("c1382.mp4")).toBeVisible();
  await expect.poll(() => resume.evaluate(() => window.MarkingClip && window.MarkingClip.marks["Initial Ball Position"])).not.toBeNull();
  await expect(resume.locator("#export-progress")).toBeHidden();
  const download = opened.find((openedPage) => openedPage.url().includes("download=1"));
  await expect(download.locator("#download-window")).toContainText("Save the traicer file.");
});

test("a same-tab magic link returns to the same clip and marks", async ({ page }) => {
  await openGuest(page);
  await page.locator("#step-forward").click();
  await page.mouse.click(400, 280);
  await expect.poll(() => page.evaluate(() => window.MarkingClip.marks["Initial Ball Position"])).not.toBeNull();
  const before = await page.evaluate(() => window.MarkingClip.marks);
  await forceExport(page);
  await page.evaluate(() => {
    window.supabase = {
      createClient: () => ({
        auth: { signInWithOtp: async () => ({ error: null }) },
      }),
    };
  });
  await page.locator("#magic-email").fill("sametab@example.com");
  await page.locator("#magic-send").click();
  await expect(page.locator("#magic-status")).toContainText("Check your inbox for your magic link.");
  const token = await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem("traicer.magic") || "{}"))[0]);
  await page.goto("/?magic=" + encodeURIComponent(token));
  await expect(page.locator("#screen-editor")).toBeVisible({ timeout: 20000 });
  await expect(page.locator("#screen-editor").getByText("c1382.mp4")).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.MarkingClip && window.MarkingClip.marks["Initial Ball Position"])).toEqual(before["Initial Ball Position"]);
  await expect.poll(() => page.evaluate(() => window.MarkingClip && window.MarkingClip.marks["Impact Timing"])).toEqual(before["Impact Timing"]);
  await expect.poll(() => page.evaluate(() => window.TraicerPricing.hasAccount())).toBe(true);
});

test("guest upload has no Sign Up control", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#upload")).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign Up" })).toHaveCount(0);
  const text = await page.locator("body").innerText();
  expect(text).not.toMatch(/Sign Up/);
});

test("the app page loads the Supabase client and a public key", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('script[src*="supabase-js"]')).toHaveCount(1);
  await expect.poll(() => page.evaluate(() => typeof window.supabase !== "undefined" && typeof window.supabase.createClient === "function")).toBe(true);
  const configured = await page.evaluate(async () => {
    const source = await (await fetch("src/early-flow.js")).text();
    return /var SUPABASE_ANON_KEY = "(?!REPLACE_WITH_SUPABASE_ANON_KEY)[^"]+"/.test(source);
  });
  expect(configured).toBe(true);
});

test("after the magic link, Export waits for the Customer's click", async ({ page }) => {
  await openGuest(page);
  await forceExport(page);
  await finishMagicLink(page, "click-export@example.com");
  await expect(page.locator("#export-progress")).toBeHidden();
  await expect.poll(() => page.evaluate(() => window.TraicerPricing.hasAccount())).toBe(true);
});
