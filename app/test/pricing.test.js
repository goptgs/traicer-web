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

test("test plans use Tokens and the stated amounts", () => {
  assert.equal(Pricing.PLANS.free.tokens, 5);
  assert.equal(Pricing.PLANS.pro.tokens, 300);
  assert.equal(Pricing.PLANS.pro.month, 4.99);
  assert.equal(Pricing.PLANS.pro.year, 29);
  assert.equal(Pricing.PLANS.studio.tokens, 600);
  assert.equal(Pricing.PLANS.studio.month, 6.99);
  assert.equal(Pricing.PLANS.studio.year, 49);
  assert.deepEqual(Pricing.TOPUPS.map((item) => [item.tokens, item.price]), [
    [25, 2.49],
    [100, 4.99],
    [300, 9.99],
  ]);
  assert.equal(Pricing.exportCost(false), 1);
  assert.equal(Pricing.exportCost(true), 2);
  assert.equal(Pricing.INVITE_PACK, 25);
});

test("sandbox price IDs are the public test prices", () => {
  assert.equal(Pricing.priceIdFor("pro", "month"), "price_1UlK7MLKWbqQ4f8yu7oLUeEc");
  assert.equal(Pricing.priceIdFor("pro", "year"), "price_1UlK7NLKWbqQ4f8yZCIiUiKW");
  assert.equal(Pricing.priceIdFor("studio", "month"), "price_1UlK7NLKWbqQ4f8yLpMmL6FH");
  assert.equal(Pricing.priceIdFor("studio", "year"), "price_1UlK7OLKWbqQ4f8ywSKeDdlP");
  assert.equal(Pricing.priceIdFor("topup25"), "price_1UlK7OLKWbqQ4f8yjPex1nlY");
  assert.equal(Pricing.priceIdFor("topup100"), "price_1UlK7PLKWbqQ4f8ylsIrIF6r");
  assert.equal(Pricing.priceIdFor("topup300"), "price_1UlK7PLKWbqQ4f8yrAT2Ko3W");
  const checkout = Pricing.checkout("pro", "month");
  assert.equal(checkout.status, "unwired");
  assert.equal(checkout.priceId, Pricing.PRICES.proMonth);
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
  account.plan = "pro";
  account.planTokens = 4;
  account.topupTokens = 25;
  account.month = "2026-01";
  Pricing.resetMonth(account, new Date("2026-02-01T12:00:00"));
  assert.equal(account.planTokens, 300);
  assert.equal(account.topupTokens, 25);
  assert.equal(account.month, "2026-02");
});

test("invite grants 25 Tokens to both people after the friend first Export", () => {
  const store = Pricing.emptyStore();
  const host = Pricing.blankAccount("host@example.com");
  const friend = Pricing.blankAccount("friend@example.com");
  store.accounts[host.email] = host;
  store.accounts[friend.email] = friend;
  store.invites[host.inviteCode] = { from: host.email, pendingHost: 0 };
  friend.invitedBy = host.inviteCode;
  friend.firstExportDone = true;
  assert.equal(Pricing.grantInvite(store, friend.email), true);
  assert.equal(friend.topupTokens, 25);
  assert.equal(host.topupTokens, 25);
  assert.equal(Pricing.grantInvite(store, friend.email), false);
  assert.equal(friend.topupTokens, 25);
});

test("landing page names Pricing Plans and the Token amounts", () => {
  const html = require("node:fs").readFileSync(require("node:path").join(__dirname, "../../index.html"), "utf8");
  assert.match(html, /Pricing Plans/);
  assert.match(html, /5 Tokens a month/);
  assert.match(html, /300 Tokens a month/);
  assert.match(html, /600 Tokens a month/);
  assert.match(html, /\$4\.99 a month or \$29 a year/);
  assert.match(html, /\$6\.99 a month or \$49 a year/);
  assert.match(html, /25 Tokens for \$2\.49/);
  assert.match(html, /100 Tokens for \$4\.99/);
  assert.match(html, /300 Tokens for \$9\.99/);
  assert.equal(html.includes("Credit"), false);
  assert.equal(/\btracing\b|\btracer\b|\btraced\b/.test(html.replace(/golf shot tracer/g, "")), false);
});
