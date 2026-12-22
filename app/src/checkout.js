/*
 * Stripe test checkout for the static app.
 * Pay asks the Supabase function for a Checkout Session.
 * Tokens and PowerUser are applied only after the webhook marks payment fulfilled.
 * No secret key belongs in this file.
 */
(function () {
  "use strict";

  var SUPABASE_URL = "https://lxgdmsmvlsgndsntyhra.supabase.co";
  var SUPABASE_ANON_KEY = "sb_publishable_epGZ1FRdf63FHE4VrItw_A_26kZ53Ec";
  var PENDING = "traicer.checkoutPending";
  var APPLIED = "traicer.checkoutApplied";

  function storage() {
    try { return window.localStorage; } catch (err) { return null; }
  }

  function readJson(key, fallback) {
    var store = storage();
    if (!store) return fallback;
    try {
      var raw = store.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (err) {
      return fallback;
    }
  }

  function writeJson(key, value) {
    var store = storage();
    if (!store) return;
    store.setItem(key, JSON.stringify(value));
  }

  function accountEmail() {
    var wallet = window.TraicerPricing && window.TraicerPricing.wallet && window.TraicerPricing.wallet();
    return wallet && wallet.email ? String(wallet.email).trim().toLowerCase() : "";
  }

  function functionUrl(name) {
    return SUPABASE_URL + "/functions/v1/" + name;
  }

  function post(name, body) {
    return fetch(functionUrl(name), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: SUPABASE_ANON_KEY,
        Authorization: "Bearer " + SUPABASE_ANON_KEY,
      },
      body: JSON.stringify(body),
    }).then(function (response) {
      return response.json().catch(function () { return {}; }).then(function (data) {
        data.httpStatus = response.status;
        return data;
      });
    });
  }

  function alreadyApplied(sessionId) {
    var applied = readJson(APPLIED, []);
    return applied.indexOf(sessionId) !== -1;
  }

  function markApplied(sessionId) {
    var applied = readJson(APPLIED, []);
    if (applied.indexOf(sessionId) === -1) applied.push(sessionId);
    writeJson(APPLIED, applied);
  }

  function applyGrant(grant) {
    if (!grant || grant.status !== "granted" || !grant.sessionId || !grant.offer) return false;
    if (alreadyApplied(grant.sessionId)) return true;
    var email = accountEmail();
    if (!email || email !== String(grant.email || "").trim().toLowerCase()) return false;
    if (!window.TraicerPricing || !window.TraicerPricing.applyOffer) return false;
    window.TraicerPricing.applyOffer(grant.offer, grant.offer === "poweruser" ? "year" : null);
    markApplied(grant.sessionId);
    writeJson(PENDING, null);
    return true;
  }

  function claim(sessionId) {
    var email = accountEmail();
    if (!sessionId || !email) return Promise.resolve(false);
    return post("checkout-grant", { sessionId: sessionId, email: email }).then(function (grant) {
      return applyGrant(grant);
    }, function () {
      return false;
    });
  }

  function claimPending() {
    var params = new URLSearchParams(location.search || "");
    var sessionId = params.get("session_id") || "";
    var pending = readJson(PENDING, null);
    if (!sessionId && pending && pending.sessionId) sessionId = pending.sessionId;
    if (params.get("checkout") === "cancel") {
      writeJson(PENDING, null);
      return Promise.resolve(false);
    }
    if (!sessionId) return Promise.resolve(false);
    var tries = 0;
    function attempt() {
      tries += 1;
      return claim(sessionId).then(function (granted) {
        if (granted || tries >= 8) return granted;
        return new Promise(function (resolve) {
          window.setTimeout(function () { resolve(attempt()); }, 750);
        });
      });
    }
    return attempt();
  }

  function start(offer) {
    var email = accountEmail();
    if (!email) return Promise.reject(new Error("Sign in before checkout."));
    var returnUrl = location.origin + location.pathname;
    return post("create-checkout-session", {
      offer: offer,
      email: email,
      returnUrl: returnUrl,
    }).then(function (result) {
      if (!result || !result.url || !result.sessionId) {
        throw new Error(result && result.error ? result.error : "Checkout could not start.");
      }
      writeJson(PENDING, { sessionId: result.sessionId, offer: offer, email: email });
      if (!window.__traicerCheckoutNoRedirect) location.assign(result.url);
      return result;
    });
  }

  window.TraicerCheckout = {
    start: start,
    claimPending: claimPending,
    applyGrant: applyGrant,
  };

  function boot() {
    claimPending();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
}());
