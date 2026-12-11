/*
 * Test pricing catalog. Public sandbox price IDs only. No secret keys.
 * Checkout cannot open a Stripe session from the browser alone: there is
 * no publishable key and no session endpoint in this build. Test mode
 * applies the chosen plan or top-up locally and records the price ID.
 *
 * Usable from Node (require) and from a browser script tag (global Pricing).
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.Pricing = factory();
  }
}(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var PLANS = {
    free: { id: "free", name: "Free", tokens: 5, month: 0, year: 0 },
    pro: { id: "pro", name: "Pro", tokens: 300, month: 4.99, year: 29 },
    studio: { id: "studio", name: "Studio", tokens: 600, month: 6.99, year: 49 },
  };

  var TOPUPS = [
    { id: "topup25", tokens: 25, price: 2.49, priceId: "price_1UlK7OLKWbqQ4f8yjPex1nlY" },
    { id: "topup100", tokens: 100, price: 4.99, priceId: "price_1UlK7PLKWbqQ4f8ylsIrIF6r" },
    { id: "topup300", tokens: 300, price: 9.99, priceId: "price_1UlK7PLKWbqQ4f8yrAT2Ko3W" },
  ];

  var PRICES = {
    proMonth: "price_1UlK7MLKWbqQ4f8yu7oLUeEc",
    proYear: "price_1UlK7NLKWbqQ4f8yZCIiUiKW",
    studioMonth: "price_1UlK7NLKWbqQ4f8yLpMmL6FH",
    studioYear: "price_1UlK7OLKWbqQ4f8ywSKeDdlP",
    topup25: "price_1UlK7OLKWbqQ4f8yjPex1nlY",
    topup100: "price_1UlK7PLKWbqQ4f8ylsIrIF6r",
    topup300: "price_1UlK7PLKWbqQ4f8yrAT2Ko3W",
  };

  // Invite free pack for this test: 25 Tokens, the smallest top-up.
  var INVITE_PACK = 25;
  var LANDSCAPE_COST = 1;
  var VERTICAL_COST = 1;
  var STORE = "traicer.pricing";

  function monthKey(date) {
    var d = date || new Date();
    var m = d.getMonth() + 1;
    return d.getFullYear() + "-" + (m < 10 ? "0" : "") + m;
  }

  function tokenWord(n) {
    return n === 1 ? "1 Token" : n + " Tokens";
  }

  function exportCost(vertical) {
    return LANDSCAPE_COST + (vertical ? VERTICAL_COST : 0);
  }

  function priceIdFor(offer, period) {
    if (offer === "pro" && period === "year") return PRICES.proYear;
    if (offer === "pro") return PRICES.proMonth;
    if (offer === "studio" && period === "year") return PRICES.studioYear;
    if (offer === "studio") return PRICES.studioMonth;
    if (offer === "topup25") return PRICES.topup25;
    if (offer === "topup100") return PRICES.topup100;
    if (offer === "topup300") return PRICES.topup300;
    return "";
  }

  function checkout(offer, period) {
    return {
      offer: offer,
      period: period || null,
      priceId: priceIdFor(offer, period),
      mode: offer.indexOf("topup") === 0 ? "payment" : "subscription",
      status: "unwired",
      reason: "Stripe Checkout needs a publishable key and a session endpoint. Test mode applies the plan locally.",
    };
  }

  function blankAccount(email) {
    return {
      email: email,
      plan: "free",
      period: null,
      planTokens: PLANS.free.tokens,
      topupTokens: 0,
      month: monthKey(),
      inviteCode: inviteCode(email),
      invitedBy: null,
      firstExportDone: false,
      inviteRewarded: false,
    };
  }

  function inviteCode(email) {
    var h = 0;
    var i;
    var text = String(email || "");
    for (i = 0; i < text.length; i += 1) h = ((h << 5) - h + text.charCodeAt(i)) | 0;
    return "inv" + Math.abs(h).toString(36);
  }

  function emptyStore() {
    return { sessionEmail: null, accounts: {}, pendingInvite: null, invites: {} };
  }

  function load(storage) {
    if (!storage) return emptyStore();
    try {
      var raw = storage.getItem(STORE);
      if (!raw) return emptyStore();
      var data = JSON.parse(raw);
      if (!data || typeof data !== "object") return emptyStore();
      data.accounts = data.accounts || {};
      data.invites = data.invites || {};
      return data;
    } catch (err) {
      return emptyStore();
    }
  }

  function save(storage, data) {
    if (!storage) return;
    storage.setItem(STORE, JSON.stringify(data));
  }

  function resetMonth(account, now) {
    var key = monthKey(now);
    if (account.month !== key) {
      account.planTokens = PLANS[account.plan].tokens;
      account.month = key;
    }
    return account;
  }

  function balance(account) {
    return (account.planTokens || 0) + (account.topupTokens || 0);
  }

  function spend(account, amount) {
    if (balance(account) < amount) return false;
    var fromPlan = Math.min(account.planTokens, amount);
    account.planTokens -= fromPlan;
    account.topupTokens -= amount - fromPlan;
    return true;
  }

  function applyOffer(account, offer, period) {
    if (offer === "pro" || offer === "studio" || offer === "free") {
      account.plan = offer;
      account.period = offer === "free" ? null : (period || "month");
      account.planTokens = PLANS[offer].tokens;
      account.month = monthKey();
      return account;
    }
    var pack = TOPUPS.filter(function (item) { return item.id === offer; })[0];
    if (pack) account.topupTokens += pack.tokens;
    return account;
  }

  function grantInvite(store, friendEmail) {
    var friend = store.accounts[friendEmail];
    if (!friend || !friend.invitedBy || friend.inviteRewarded || !friend.firstExportDone) return false;
    var invite = store.invites[friend.invitedBy];
    if (!invite) return false;
    friend.topupTokens += INVITE_PACK;
    friend.inviteRewarded = true;
    var host = store.accounts[invite.from];
    if (host) host.topupTokens += INVITE_PACK;
    else invite.pendingHost = (invite.pendingHost || 0) + INVITE_PACK;
    return true;
  }

  function claimHostGrants(store, email) {
    var account = store.accounts[email];
    if (!account) return;
    Object.keys(store.invites).forEach(function (code) {
      var invite = store.invites[code];
      if (invite.from === email && invite.pendingHost) {
        account.topupTokens += invite.pendingHost;
        invite.pendingHost = 0;
      }
    });
  }

  return {
    PLANS: PLANS,
    TOPUPS: TOPUPS,
    PRICES: PRICES,
    INVITE_PACK: INVITE_PACK,
    LANDSCAPE_COST: LANDSCAPE_COST,
    VERTICAL_COST: VERTICAL_COST,
    STORE: STORE,
    monthKey: monthKey,
    tokenWord: tokenWord,
    exportCost: exportCost,
    priceIdFor: priceIdFor,
    checkout: checkout,
    blankAccount: blankAccount,
    inviteCode: inviteCode,
    emptyStore: emptyStore,
    load: load,
    save: save,
    resetMonth: resetMonth,
    balance: balance,
    spend: spend,
    applyOffer: applyOffer,
    grantInvite: grantInvite,
    claimHostGrants: claimHostGrants,
  };
}));
