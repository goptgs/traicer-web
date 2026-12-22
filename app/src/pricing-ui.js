/*
 * Plan badge, plan modal, sign-up at Export, and invite links.
 * Test mode applies plans locally. Stripe Checkout stays unwired.
 */
(function () {
  "use strict";

  var guest = null;
  var store = null;

  function pricing() { return window.Pricing; }

  function storage() {
    try { return window.localStorage; } catch (err) { return null; }
  }

  function readStore() {
    if (!store) store = pricing().load(storage());
    return store;
  }

  function writeStore() {
    pricing().save(storage(), readStore());
  }

  function guestWallet() {
    if (!guest) {
      var start = typeof window.__startTokens === "number" ? window.__startTokens : pricing().PLANS.free.tokens;
      guest = { plan: "free", planTokens: start, topupTokens: 0, month: pricing().monthKey() };
    }
    return guest;
  }

  function currentAccount() {
    var data = readStore();
    if (window.__pricingSignedIn && !data.sessionEmail) {
      return null;
    }
    if (!data.sessionEmail) return null;
    var account = data.accounts[data.sessionEmail];
    if (!account) return null;
    pricing().resetMonth(account);
    pricing().claimHostGrants(data, account.email);
    return account;
  }

  function signedIn() {
    if (window.__pricingSignedIn) return true;
    return !!currentAccount();
  }

  function wallet() {
    if (window.__pricingSignedIn) return guestWallet();
    return currentAccount() || guestWallet();
  }

  function planName() {
    var account = window.__pricingSignedIn ? null : currentAccount();
    if (account) return pricing().PLANS[account.plan].name;
    return "Free";
  }

  function balance() {
    if (typeof window.__startTokens === "number" && !currentAccount() && guest) {
      return pricing().balance(guest);
    }
    return pricing().balance(wallet());
  }

  function badgeText() {
    return pricing().tokenWord(balance());
  }

  function paint() {
    var name = document.getElementById("plan-name");
    var count = document.getElementById("token-balance");
    if (name) name.textContent = planName();
    if (count) {
      count.textContent = badgeText();
      count.setAttribute("fill", balance() === 0 ? "#FFD60A" : "#E8F4FA");
    }
    var badge = document.getElementById("plan-badge");
    if (badge) badge.setAttribute("aria-label", planName() + " plan, " + badgeText());
  }

  function ensureBadge() {
    var host = document.getElementById("screen-editor");
    if (!host || document.getElementById("plan-badge")) {
      paint();
      return;
    }
    var pill = document.getElementById("token-pill");
    if (pill) {
      pill.setAttribute("x", "1008");
      pill.setAttribute("width", "252");
    }
    var old = document.getElementById("token-balance");
    if (old && old.parentNode) old.parentNode.removeChild(old);

    var badge = document.createElement("button");
    badge.type = "button";
    badge.id = "plan-badge";
    badge.style.cssText = "position:absolute;right:18px;top:6px;z-index:5;height:28px;padding:0 12px;border:1px solid #16344A;border-radius:14px;background:#0A1C2E;color:#E8F4FA;font:600 12px Inter,sans-serif;cursor:pointer;";
    var name = document.createElement("span");
    name.id = "plan-name";
    var count = document.createElement("span");
    count.id = "token-balance";
    count.style.marginLeft = "8px";
    badge.appendChild(name);
    badge.appendChild(count);
    host.appendChild(badge);
    badge.addEventListener("click", function (event) {
      event.preventDefault();
      event.stopPropagation();
      if (currentAccount() && window.TraicerFlow && window.TraicerFlow.openAccountPlaceholder) {
        window.TraicerFlow.openAccountPlaceholder();
        return;
      }
      openModal("plan");
    });
    paint();
  }

  function closeModal() {
    var modal = document.getElementById("plan-modal");
    if (modal && modal.parentNode) modal.parentNode.removeChild(modal);
  }

  function button(label, id, onClick) {
    var el = document.createElement("button");
    el.type = "button";
    el.textContent = label;
    if (id) el.id = id;
    el.style.cssText = "display:block;width:100%;margin:6px 0;padding:8px 10px;border:1px solid #2EE8FF;border-radius:6px;background:#0D2438;color:#E8F4FA;font:600 13px Inter,sans-serif;cursor:pointer;text-align:left;";
    el.addEventListener("click", onClick);
    return el;
  }

  function note(text, id) {
    var p = document.createElement("p");
    if (id) p.id = id;
    p.textContent = text;
    p.style.cssText = "margin:8px 0;color:#C9D8E3;font:400 13px Inter,sans-serif;";
    return p;
  }

  function openModal(reason) {
    if (reason === "export" && window.TraicerFlow && window.TraicerFlow.askMagicLink) {
      window.TraicerFlow.askMagicLink();
      return;
    }
    closeModal();
    ensureBadge();
    var modal = document.createElement("div");
    modal.id = "plan-modal";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-label", "Pricing Plans");
    modal.style.cssText = "position:fixed;inset:0;z-index:20;background:rgba(7,21,38,0.72);display:flex;align-items:center;justify-content:center;";
    var card = document.createElement("div");
    card.style.cssText = "width:420px;max-height:740px;overflow:auto;padding:18px;border:1px solid #16344A;border-radius:10px;background:#0A1C2E;color:#E8F4FA;";
    var title = document.createElement("h2");
    title.textContent = "Pricing Plans";
    title.style.cssText = "margin:0 0 8px;font:700 22px Rajdhani,sans-serif;";
    card.appendChild(title);
    card.appendChild(note("Plan Tokens reset each month. Top-up Tokens do not expire. Plan Tokens are spent first. Tweaks, adjustments, redoes, and previews do not use an export. An export is used only when you download a result you like."));

    if (reason === "export") {
      card.appendChild(note("Sign up to Export this Traicer.", "signup-at-export"));
    }

    if (!signedIn() || window.__pricingSignedIn && !currentAccount()) {
      if (!signedIn()) {
        var form = document.createElement("form");
        form.id = "plan-signup";
        var label = document.createElement("label");
        label.textContent = "Email";
        label.setAttribute("for", "plan-email");
        var input = document.createElement("input");
        input.id = "plan-email";
        input.type = "email";
        input.autocomplete = "email";
        input.style.cssText = "display:block;width:100%;margin:6px 0 8px;padding:8px;border:1px solid #16344A;border-radius:6px;background:#071526;color:#fff;";
        var submit = button("Sign up", "plan-signup-submit", function () {});
        submit.type = "submit";
        form.appendChild(label);
        form.appendChild(input);
        form.appendChild(submit);
        form.addEventListener("submit", function (event) {
          event.preventDefault();
          signUp(input.value);
        });
        card.appendChild(form);
      }
    } else {
      var account = currentAccount();
      card.appendChild(note("Account: " + account.email, "plan-account"));
      card.appendChild(note("Plan: " + planName(), "plan-status"));
      card.appendChild(note("Token balance: " + badgeText(), "plan-balance"));
    }

    card.appendChild(note("Free: up to 10 exported traicers per month.", "plan-free"));
    card.appendChild(button("Upgrade to PowerUser, $29 a year", "upgrade-poweruser", function () { startCheckout("poweruser"); }));
    card.appendChild(note("PowerUser: all-you-can-eat traicing for $29 a year.", "plan-poweruser"));
    var current = currentAccount();
    if (!current || current.plan === "free") {
      card.appendChild(button("Top-Up, $4.99 per 100 export Tokens", "topup-100", function () { startCheckout("topup100"); }));
    }
    card.appendChild(button("Downgrade to Free", "downgrade-free", function () { choose("free"); }));

    if (currentAccount()) {
      var link = location.origin + location.pathname + "?invite=" + currentAccount().inviteCode;
      card.appendChild(note("Invite a friend. When they make a first Export, you both get the Free export allowance of 10 Tokens.", "invite-note"));
      var invite = document.createElement("p");
      invite.id = "invite-link";
      invite.textContent = link;
      invite.style.cssText = "word-break:break-all;font:400 12px Inter,sans-serif;color:#2EE8FF;";
      card.appendChild(invite);
    }

    card.appendChild(note("Checkout is in test mode. Sandbox price IDs are set. Stripe Checkout stays unwired until a publishable key and a session endpoint exist.", "checkout-note"));
    card.appendChild(button("Close", "plan-close", closeModal));
    modal.appendChild(card);
    modal.addEventListener("click", function (event) {
      if (event.target === modal) closeModal();
    });
    document.body.appendChild(modal);
  }

  function signUp(email) {
    var value = String(email || "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value)) return;
    var data = readStore();
    if (!data.accounts[value]) data.accounts[value] = pricing().blankAccount(value);
    var account = data.accounts[value];
    if (data.pendingInvite && !account.invitedBy && data.pendingInvite !== account.inviteCode) {
      account.invitedBy = data.pendingInvite;
    }
    data.sessionEmail = value;
    data.invites[account.inviteCode] = data.invites[account.inviteCode] || { from: value, pendingHost: 0 };
    pricing().resetMonth(account);
    pricing().claimHostGrants(data, value);
    writeStore();
    paint();
    if (window.TraicerFlow && window.TraicerFlow.paintSessionsEntry) window.TraicerFlow.paintSessionsEntry();
    if (window.TraicerPricing && window.TraicerPricing.onWallet) window.TraicerPricing.onWallet();
  }

  function signOut() {
    var data = readStore();
    data.sessionEmail = null;
    writeStore();
    guest = null;
    paint();
    if (window.TraicerPricing && window.TraicerPricing.onWallet) window.TraicerPricing.onWallet();
  }

  function startCheckout(offer) {
    if (!currentAccount()) {
      if (window.TraicerFlow && window.TraicerFlow.askMagicLink) window.TraicerFlow.askMagicLink();
      else openModal("plan");
      return;
    }
    closeModal();
    if (window.TraicerFlow && window.TraicerFlow.openCheckout) {
      window.TraicerFlow.openCheckout(offer, "account");
      return;
    }
    choose(offer, offer === "poweruser" ? "year" : null);
  }

  function choose(offer, period) {
    if (!signedIn() || (window.__pricingSignedIn && !currentAccount())) {
      openModal("plan");
      var status = document.getElementById("checkout-note");
      if (status) status.textContent = "Sign up before you change plan.";
      return;
    }
    var data = readStore();
    var account = currentAccount();
    var checkout = pricing().checkout(offer, period);
    pricing().applyOffer(account, offer, period);
    account.lastCheckout = checkout;
    writeStore();
    if (guest) {
      guest.planTokens = account.planTokens;
      guest.topupTokens = account.topupTokens;
    }
    paint();
    if (window.TraicerPricing && window.TraicerPricing.onWallet) window.TraicerPricing.onWallet();
  }

  function captureInvite() {
    var match = /[?&]invite=([^&]+)/.exec(location.search || "");
    if (!match) return;
    var data = readStore();
    data.pendingInvite = decodeURIComponent(match[1]);
    writeStore();
  }

  function spend(amount) {
    var target = wallet();
    if (window.__pricingSignedIn && !currentAccount()) target = guestWallet();
    if (!pricing().spend(target, amount)) return false;
    if (currentAccount()) writeStore();
    paint();
    return true;
  }

  function noteExport() {
    var account = currentAccount();
    if (!account) return;
    var data = readStore();
    if (!account.firstExportDone) {
      account.firstExportDone = true;
      pricing().grantInvite(data, account.email);
      writeStore();
      paint();
    }
  }

  function rememberInviteOwner() {
    var account = currentAccount();
    if (!account) return;
    var data = readStore();
    data.invites[account.inviteCode] = data.invites[account.inviteCode] || { from: account.email, pendingHost: 0 };
    writeStore();
  }

  window.TraicerPricing = {
    ensureBadge: ensureBadge,
    paint: paint,
    balance: balance,
    spend: spend,
    signedIn: signedIn,
    hasAccount: function () { return !!currentAccount(); },
    signIn: signUp,
    signOut: signOut,
    applyOffer: function (offer, period) { choose(offer, period); },
    openModal: openModal,
    closeModal: closeModal,
    noteExport: noteExport,
    captureInvite: captureInvite,
    rememberInviteOwner: rememberInviteOwner,
    planName: planName,
    badgeText: badgeText,
    wallet: wallet,
    onWallet: null,
  };

  window.addEventListener("storage", function (event) {
    if (event.key !== pricing().STORE) return;
    store = null;
    paint();
    if (window.TraicerPricing && window.TraicerPricing.onWallet) window.TraicerPricing.onWallet();
  });

  captureInvite();
}());
