const { expect } = require("@playwright/test");

// This Chrome sometimes drops the file chooser for a hidden input after a
// Clip video has been torn down. The input is moved off-screen for the
// click, then hidden again. The first tries are a real mouse click on
// UPLOAD. A miss reloads Screen A and tries once more.
async function armChooser(page) {
  await page.locator("#upload").waitFor();
  await page.evaluate(() => {
    const input = document.getElementById("clip-file");
    input.hidden = false;
    input.style.position = "fixed";
    input.style.left = "-2000px";
    input.style.top = "0";
    input.style.width = "1px";
    input.style.height = "1px";
    input.style.opacity = "0";
  });
}

async function restoreChooser(page) {
  await page.evaluate(() => {
    const input = document.getElementById("clip-file");
    if (!input) return;
    input.hidden = true;
    input.removeAttribute("style");
  });
}

async function uploadChooser(page) {
  let chooser = null;
  for (let round = 0; round < 2 && !chooser; round += 1) {
    if (round > 0) await page.reload();
    await armChooser(page);
    for (let attempt = 0; attempt < 3 && !chooser; attempt += 1) {
      const pending = page.waitForEvent("filechooser", { timeout: 1500 }).catch(() => null);
      if (attempt === 0) await page.mouse.click(640, 492);
      else await page.locator("#upload").click();
      chooser = await pending;
    }
  }
  await restoreChooser(page);
  expect(chooser, "UPLOAD opens the browser's own file chooser").toBeTruthy();
  // Story 4 (PM, 5 Dec 2026, 3:45 PM ET, ruling 1): several Clips at once.
  expect(chooser.isMultiple()).toBe(true);
  return chooser;
}

async function openWithClip(page, file) {
  await page.addInitScript(() => { window.__pricingSignedIn = "existing-test@traicer.local"; });
  await page.goto("/");
  const fc = await uploadChooser(page);
  await fc.setFiles(file);
  await expect(page.locator("#screen-editor")).toBeVisible({ timeout: 20000 });
  await page.evaluate(() => window.__frameReady);
  await expect(page.locator("#frame-indicator")).toHaveText("Frame 1");
}

function isLocalRequest(url) {
  return url.startsWith("http://127.0.0.1:4173/")
    || url.startsWith("blob:http://127.0.0.1:4173/")
    || url === "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js";
}

module.exports = { openWithClip, uploadChooser, isLocalRequest };
