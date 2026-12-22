const { test } = require("node:test");
const assert = require("node:assert/strict");
const Pricing = require("../src/pricing");
const ExportRules = require("../src/export-rules");

function sampleTraicer() {
  return {
    handOff: {
      "Initial Ball Position": { x: 0.2, y: 0.4 },
      "Impact Timing": { frame: 31 },
      "Landing Location": { x: 0.55, y: 0.3 },
      "Hang Time": { seconds: 2, exact: { numerator: 2, denominator: 1 } },
    },
    clip: { src: "blob:clip-a", name: "Shot CLIP.mp4" },
    style: { id: "default" },
  };
}

test("launch plans use Tokens and the stated amounts", () => {
  assert.equal(Pricing.PLANS.free.tokens, 10);
  assert.equal(Pricing.PLANS.pro, undefined);
  assert.equal(Pricing.PLANS.studio, undefined);
  assert.equal(Pricing.PLANS.poweruser.name, "PowerUser");
  assert.equal(Pricing.PLANS.poweruser.year, 29);
  assert.equal(Pricing.PLANS.poweruser.unlimited, true);
  assert.deepEqual(Pricing.TOPUPS.map((item) => [item.tokens, item.price]), [[100, 4.99]]);
  assert.equal(Pricing.exportCost(false), 1);
  assert.equal(Pricing.exportCost(true), 2);
  assert.equal(Pricing.INVITE_PACK, 10);
});

test("sandbox price IDs are the public launch prices", () => {
  assert.equal(Pricing.priceIdFor("poweruser", "year"), "price_1UlKSoLKWbqQ4f8yzhera1oV");
  assert.equal(Pricing.priceIdFor("topup100"), "price_1UlK7PLKWbqQ4f8ylsIrIF6r");
  assert.equal(Pricing.priceIdFor("pro", "month"), "");
  assert.equal(Pricing.priceIdFor("topup25"), "");
  assert.equal(Pricing.priceIdFor("topup300"), "");
  const checkout = Pricing.checkout("poweruser", "year");
  assert.equal(checkout.status, "unwired");
  assert.equal(checkout.priceId, Pricing.PRICES.powerUserYear);
  assert.equal(JSON.stringify(Pricing.PRICES).includes("sk_"), false);
});

test("landscape Export costs 1 Token and adding vertical costs 1 more", () => {
  const traicer = sampleTraicer();
  assert.equal(ExportRules.helper({ traicer: traicer, lastExport: null }), "Uses 1 Token");
  assert.equal(ExportRules.helper({ traicer: traicer, lastExport: null, vertical: true }), "Uses 2 Tokens");
  assert.equal(ExportRules.availability({ traicer: traicer, balance: 1, lastExport: null, cost: 2 }).available, false);
  assert.equal(ExportRules.availability({ traicer: traicer, balance: 2, lastExport: null, cost: 2 }).available, true);
  const key = ExportRules.traicerKey(traicer);
  assert.equal(ExportRules.helper({ traicer: traicer, lastExport: { key: key }, vertical: true }), "Uses 1 Token");
  assert.equal(ExportRules.availability({
    traicer: traicer,
    balance: 0,
    lastExport: { key: key },
    cost: 1,
  }).collects, false);
});

test("plan Tokens are spent before top-up Tokens", () => {
  const account = Pricing.blankAccount("a@example.com");
  account.planTokens = 2;
  account.topupTokens = 10;
  assert.equal(Pricing.spend(account, 3), true);
  assert.equal(account.planTokens, 0);
  assert.equal(account.topupTokens, 9);
  assert.equal(Pricing.balance(account), 9);
});

test("plan Tokens reset each month and top-up Tokens stay", () => {
  const account = Pricing.blankAccount("a@example.com");
  account.planTokens = 4;
  account.topupTokens = 100;
  account.month = "2026-01";
  Pricing.resetMonth(account, new Date("2026-02-01T12:00:00"));
  assert.equal(account.planTokens, 10);
  assert.equal(account.topupTokens, 100);
  assert.equal(account.month, "2026-02");
});

test("PowerUser does not spend Tokens, and Top-Up is for a Free account", () => {
  const account = Pricing.blankAccount("a@example.com");
  Pricing.applyOffer(account, "poweruser", "year");
  assert.equal(account.plan, "poweruser");
  assert.equal(Pricing.balance(account), Infinity);
  assert.equal(Pricing.spend(account, 1), true);
  Pricing.applyOffer(account, "topup100");
  assert.equal(account.topupTokens, 0);
  Pricing.applyOffer(account, "free");
  Pricing.applyOffer(account, "topup100");
  assert.equal(account.topupTokens, 100);
  assert.equal(account.planTokens, 10);
});

test("invite grants the Free export allowance to both people after the friend first Export", () => {
  const store = Pricing.emptyStore();
  const host = Pricing.blankAccount("host@example.com");
  const friend = Pricing.blankAccount("friend@example.com");
  store.accounts[host.email] = host;
  store.accounts[friend.email] = friend;
  store.invites[host.inviteCode] = { from: host.email, pendingHost: 0 };
  friend.invitedBy = host.inviteCode;
  friend.firstExportDone = true;
  assert.equal(Pricing.grantInvite(store, friend.email), true);
  assert.equal(friend.topupTokens, 10);
  assert.equal(host.topupTokens, 10);
  assert.equal(Pricing.grantInvite(store, friend.email), false);
  assert.equal(friend.topupTokens, 10);
});

test("landing page names Pricing Plans and the launch Token amounts", () => {
  const html = require("node:fs").readFileSync(require("node:path").join(__dirname, "../../index.html"), "utf8");
  assert.match(html, /Pricing Plans/);
  assert.match(html, /Up to 10 exported traicers per month/);
  assert.match(html, /All-you-can-eat traicing/);
  assert.match(html, /\$29 a year/);
  assert.match(html, /\$4\.99 per 100 export Tokens/);
  assert.equal(html.includes("Pro"), false);
  assert.equal(html.includes("Studio"), false);
  assert.equal(html.includes("25 Tokens"), false);
  assert.equal(html.includes("300 Tokens"), false);
  assert.equal(html.includes("Credit"), false);
  assert.equal(/\btracing\b|\btracer\b|\btraced\b/.test(html.replace(/golf shot tracer/g, "")), false);
});
