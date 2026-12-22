/*
 * Locked early-user flow. Behavior only.
 *
 * Account and Payment are functional placeholders. They reuse the
 * existing plan-modal card. They are not a designed Account or Payment
 * page. UX Design & Research owns those designs.
 *
 * Guest clips stay in this page load. A reload still drops them.
 * Sign Up is not added on guest upload.
 */
(function () {
  "use strict";

  var MAGIC_STORE = "traicer.magic";
  var SESSION_STORE = "traicer.daySession";
  var TAB_KEY = "traicer.exportTab";
  var SUPABASE_URL = "https://lxgdmsmvlsgndsntyhra.supabase.co";
  var SUPABASE_ANON_KEY = "sb_publishable_epGZ1FRdf63FHE4VrItw_A_26kZ53Ec";

  var pendingExport = false;
  var checkoutFrom = null;
  var checkoutOffer = null;

  function pricing() { return window.Pricing; }
  function walletUi() { return window.TraicerPricing; }

  function storage() {
    try { return window.localStorage; } catch (err) { return null; }
  }

  function sessionStore() {
    try { return window.sessionStorage; } catch (err) { return null; }
  }

  function todayKey(date) {
    var d = date || new Date();
    var m = d.getMonth() + 1;
    var day = d.getDate();
    return d.getFullYear() + "-" + (m < 10 ? "0" : "") + m + "-" + (day < 10 ? "0" : "") + day;
  }

  function localMailFallback() {
    var host = location.hostname;
    return host === "127.0.0.1" || host === "localhost";
  }

  function mailConfigured() {
    return typeof SUPABASE_ANON_KEY === "string"
      && SUPABASE_ANON_KEY.trim() !== ""
      && SUPABASE_ANON_KEY !== "REPLACE_WITH_SUPABASE_ANON_KEY";
  }

  function validEmail(value) {
    var email = String(value || "").trim().toLowerCase();
    if (!email || email.length > 254) return "";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return "";
    return email;
  }

  function randomToken() {
    var bytes = new Uint8Array(16);
    if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(bytes);
    else for (var i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
    return Array.prototype.map.call(bytes, function (n) {
      return (n < 16 ? "0" : "") + n.toString(16);
    }).join("");
  }

  function readMagic() {
    var store = storage();
    if (!store) return {};
    try { return JSON.parse(store.getItem(MAGIC_STORE) || "{}") || {}; } catch (err) { return {}; }
  }

  function writeMagic(data) {
    var store = storage();
    if (store) store.setItem(MAGIC_STORE, JSON.stringify(data));
  }

  function markExportTab() {
    var store = sessionStore();
    if (!store) return;
    if (!store.getItem(TAB_KEY)) store.setItem(TAB_KEY, randomToken());
  }

  function exportTabId() {
    var store = sessionStore();
    return store ? store.getItem(TAB_KEY) : null;
  }

  function cardStyle() {
    return "width:420px;max-height:740px;overflow:auto;padding:18px;border:1px solid #16344A;border-radius:10px;background:#0A1C2E;color:#E8F4FA;";
  }

  function overlayStyle() {
    return "position:fixed;inset:0;z-index:20;background:rgba(7,21,38,0.72);display:flex;align-items:center;justify-content:center;";
  }

  function buttonStyle() {
    return "display:block;width:100%;margin:6px 0;padding:8px 10px;border:1px solid #2EE8FF;border-radius:6px;background:#0D2438;color:#E8F4FA;font:600 13px Inter,sans-serif;cursor:pointer;text-align:left;";
  }

  function noteStyle() {
    return "margin:8px 0;color:#C9D8E3;font:400 13px Inter,sans-serif;";
  }

  function button(label, id, onClick) {
    var el = document.createElement("button");
    el.type = "button";
    el.textContent = label;
    if (id) el.id = id;
    el.style.cssText = buttonStyle();
    el.addEventListener("click", onClick);
    return el;
  }

  function note(text, id) {
    var p = document.createElement("p");
    if (id) p.id = id;
    p.textContent = text;
    p.style.cssText = noteStyle();
    return p;
  }

  function closeOverlay(id) {
    var node = document.getElementById(id);
    if (node && node.parentNode) node.parentNode.removeChild(node);
  }

  function openCard(id, label) {
    closeOverlay(id);
    var modal = document.createElement("div");
    modal.id = id;
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-label", label);
    modal.style.cssText = overlayStyle();
    var card = document.createElement("div");
    card.style.cssText = cardStyle();
    modal.appendChild(card);
    modal.addEventListener("click", function (event) {
      if (event.target === modal && id !== "magic-gate") closeOverlay(id);
    });
    document.body.appendChild(modal);
    return card;
  }

  function title(card, text) {
    var h = document.createElement("h2");
    h.textContent = text;
    h.style.cssText = "margin:0 0 8px;font:700 22px Rajdhani,sans-serif;";
    card.appendChild(h);
  }

  function returnToEditor() {
    closeOverlay("magic-gate");
    closeOverlay("checkout-placeholder");
    closeOverlay("account-placeholder");
    closeOverlay("plan-modal");
    var editor = document.getElementById("screen-editor");
    var screenA = document.getElementById("screen-a");
    var sessions = document.getElementById("screen-sessions");
    if (sessions) sessions.hidden = true;
    if (editor) {
      editor.hidden = false;
      if (screenA) screenA.hidden = true;
    } else if (screenA) {
      screenA.hidden = false;
    }
  }

  function signedIn() {
    return !!(walletUi() && walletUi().signedIn());
  }

  function askMagicLink() {
    markExportTab();
    pendingExport = true;
    saveExportSession();
    var card = openCard("magic-gate", "Export");
    title(card, "Export");
    card.appendChild(note("You have 10 free export tokens.", "magic-tokens"));
    card.appendChild(note("Do the magic email link to activate them.", "magic-lead"));
    var label = document.createElement("label");
    label.textContent = "Email";
    label.setAttribute("for", "magic-email");
    label.style.cssText = noteStyle();
    var input = document.createElement("input");
    input.id = "magic-email";
    input.type = "email";
    input.autocomplete = "email";
    input.style.cssText = "display:block;width:100%;margin:6px 0 8px;padding:8px;border:1px solid #16344A;border-radius:6px;background:#071526;color:#fff;";
    card.appendChild(label);
    card.appendChild(input);
    card.appendChild(button("Send magic link", "magic-send", function () {
      sendMagicLink(input.value);
    }));
    card.appendChild(note("", "magic-status"));
    card.appendChild(button("Close — keep preview", "magic-close", function () {
      pendingExport = false;
      returnToEditor();
    }));
  }

  function setMagicStatus(text) {
    var status = document.getElementById("magic-status");
    if (status) status.textContent = text;
  }

  function magicUrl(token) {
    return location.origin + location.pathname + "?magic=" + encodeURIComponent(token);
  }

  function sendMagicLink(raw) {
    var email = validEmail(raw);
    if (!email) {
      setMagicStatus("Enter a valid email address.");
      return;
    }
    var token = randomToken();
    var pending = readMagic();
    pending[token] = {
      email: email,
      tab: exportTabId(),
      resumeExport: true,
      created: Date.now()
    };
    writeMagic(pending);
    markExportTab();
    saveExportSession();

    if (mailConfigured()) {
      setMagicStatus("Sending your magic link.");
      var createClient = window.supabase && window.supabase.createClient;
      if (typeof createClient !== "function") {
        setMagicStatus("We could not send the magic link. Please try again.");
        return;
      }
      var client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
      client.auth.signInWithOtp({
        email: email,
        options: { emailRedirectTo: magicUrl(token) }
      }).then(function (result) {
        if (result && result.error) setMagicStatus("We could not send the magic link. Please try again.");
        else setMagicStatus("Check your inbox for your magic link.");
      }, function () {
        setMagicStatus("We could not send the magic link. Please try again.");
      });
      return;
    }

    setMagicStatus("Sign-up is not configured yet.");
    if (!localMailFallback()) return;
    var link = document.getElementById("local-magic-link");
    if (!link) {
      link = document.createElement("a");
      link.id = "local-magic-link";
      link.style.cssText = "display:block;margin:8px 0;color:#2EE8FF;font:400 12px Inter,sans-serif;word-break:break-all;";
      var status = document.getElementById("magic-status");
      if (status && status.parentNode) status.parentNode.insertBefore(link, status.nextSibling);
    }
    link.href = magicUrl(token);
    link.target = "_blank";
    link.rel = "opener";
    link.textContent = "Open the magic link in this browser";
  }

  function completeMagic(token) {
    var pending = readMagic();
    var record = pending[token];
    if (!record || !record.email) return false;
    delete pending[token];
    writeMagic(pending);
    if (walletUi() && walletUi().signIn) walletUi().signIn(record.email);
    recordSession();
    var sameTab = record.tab && record.tab === exportTabId();
    if (sameTab) {
      returnToEditor();
      paintSessionsEntry();
      if (record.resumeExport) resumeExportSoon();
      return true;
    }
    try {
      var channel = new BroadcastChannel("traicer-export");
      channel.postMessage({ type: "magic-complete", email: record.email, resumeExport: !!record.resumeExport });
      window.setTimeout(function () { channel.close(); }, 500);
    } catch (err) { /* the originating tab may be gone */ }
    if (window.opener && !window.opener.closed) {
      var card = openCard("magic-return", "Magic link");
      title(card, "Magic link");
      card.appendChild(note("Return to the editor tab to finish the export.", "magic-return-note"));
      return true;
    }
    openCannotReturn(record.resumeExport);
    return true;
  }

  function resumeExportSoon() {
    // A save dialog opens only inside the Customer's own Export click.
    // After the magic link, leave that click for them.
    pendingExport = false;
    returnToEditor();
  }

  function openCannotReturn(resumeExport) {
    var url = location.origin + location.pathname + "?resume=export";
    var next = window.open(url, "traicer-export-session");
    if (resumeExport) {
      window.open(location.origin + location.pathname + "?download=1", "traicer-download");
    }
    if (!next) {
      returnToEditor();
      if (resumeExport) resumeExportSoon();
    }
  }

  function openCheckout(offer, from) {
    checkoutFrom = from || "editor";
    checkoutOffer = offer || null;
    markExportTab();
    var card = openCard("checkout-placeholder", "Checkout placeholder");
    card.setAttribute("data-placeholder", "payment");
    title(card, "Checkout");
    card.appendChild(note("Functional placeholder. Account and Payment pages are not designed here.", "checkout-placeholder-note"));
    if (!checkoutOffer) {
      card.appendChild(note("Top-Up: $4.99 for 100 export tokens. For a Free account.", "offer-topup"));
      card.appendChild(button("Top-Up", "checkout-topup", function () { openCheckout("topup100", checkoutFrom); }));
      card.appendChild(note("PowerUser: $29 a year. Unlimited traicer editing and export.", "offer-poweruser"));
      card.appendChild(button("PowerUser", "checkout-poweruser", function () { openCheckout("poweruser", checkoutFrom); }));
    } else if (checkoutOffer === "topup100") {
      card.appendChild(note("Top-Up", "checkout-offer-name"));
      card.appendChild(note("$4.99 for 100 export tokens", "checkout-offer-price"));
      card.appendChild(note("Added to the Free balance.", "checkout-offer-detail"));
      card.appendChild(button("Pay", "checkout-pay", payCheckout));
    } else {
      card.appendChild(note("PowerUser", "checkout-offer-name"));
      card.appendChild(note("$29 a year", "checkout-offer-price"));
      card.appendChild(note("Unlimited traicer editing and export.", "checkout-offer-detail"));
      card.appendChild(button("Pay", "checkout-pay", payCheckout));
    }
    card.appendChild(button("Cancel", "checkout-cancel", cancelCheckout));
    card.appendChild(note("Pay opens Stripe test checkout. Tokens or PowerUser arrive only after payment succeeds.", "checkout-unwired"));
  }

  function payCheckout() {
    if (!signedIn() || !checkoutOffer) {
      cancelCheckout();
      return;
    }
    var status = document.getElementById("checkout-status");
    if (!status) {
      status = note("Opening Stripe test checkout.", "checkout-status");
      var overlay = document.getElementById("checkout-placeholder");
      var card = overlay && overlay.firstElementChild;
      if (card) card.appendChild(status);
    } else {
      status.textContent = "Opening Stripe test checkout.";
    }
    if (!window.TraicerCheckout || !window.TraicerCheckout.start) {
      status.textContent = "Checkout could not start.";
      return;
    }
    window.TraicerCheckout.start(checkoutOffer).catch(function () {
      status.textContent = "Checkout could not start.";
    });
  }

  function cancelCheckout() {
    var from = checkoutFrom;
    checkoutOffer = null;
    checkoutFrom = null;
    closeOverlay("checkout-placeholder");
    if (from === "account") {
      openAccountPlaceholder();
      return;
    }
    returnToEditor();
  }

  function openAccountPlaceholder() {
    var card = openCard("account-placeholder", "Account placeholder");
    card.setAttribute("data-placeholder", "account");
    title(card, "Account");
    card.appendChild(note("Functional placeholder. This is not a designed Account page.", "account-placeholder-note"));
    var ui = walletUi();
    var plan = ui ? ui.planName() : "Free";
    card.appendChild(note("Plan: " + plan, "account-plan"));
    if (plan === "PowerUser") {
      card.appendChild(note("$29 a year", "account-price"));
      card.appendChild(note("Unlimited traicer editing and export.", "account-unlimited"));
      card.appendChild(note("This plan does not use export tokens.", "account-no-meter"));
    } else {
      var left = ui ? ui.badgeText() : "";
      card.appendChild(note("Export tokens left this month: " + left, "account-tokens"));
      card.appendChild(note("Free includes 10 export tokens each month.", "account-free"));
      card.appendChild(note("The free balance resets monthly.", "account-reset"));
      card.appendChild(note("Editing and preview do not use an export token.", "account-edit"));
      card.appendChild(button("Top up or PowerUser", "account-buy", function () {
        closeOverlay("account-placeholder");
        openCheckout(null, "account");
      }));
    }
    card.appendChild(button("Log out", "account-logout", logOut));
    card.appendChild(button("Back to My TrAIces", "account-back", function () {
      closeOverlay("account-placeholder");
      showSessions();
    }));
  }

  function logOut() {
    if (walletUi() && walletUi().signOut) walletUi().signOut();
    closeOverlay("account-placeholder");
    closeOverlay("plan-modal");
    var sessions = document.getElementById("screen-sessions");
    if (sessions) sessions.hidden = true;
    var editor = document.getElementById("screen-editor");
    var screenA = document.getElementById("screen-a");
    if (!editor && screenA) screenA.hidden = false;
    paintSessionsEntry();
  }

  function readDay() {
    var store = storage();
    if (!store) return { date: todayKey(), clips: [] };
    try {
      var data = JSON.parse(store.getItem(SESSION_STORE) || "null");
      if (!data || data.date !== todayKey()) return { date: todayKey(), clips: [] };
      data.clips = data.clips || [];
      return data;
    } catch (err) {
      return { date: todayKey(), clips: [] };
    }
  }

  function writeDay(data) {
    var store = storage();
    if (store) store.setItem(SESSION_STORE, JSON.stringify(data));
  }

  function recordSession() {
    if (!signedIn() || !window.TraicerClips || !window.TraicerClips.snapshot) return;
    var snap = window.TraicerClips.snapshot();
    var day = readDay();
    var kept = {};
    day.clips.forEach(function (clip) { kept[clip.name] = clip; });
    var live = {};
    snap.forEach(function (clip) {
      live[clip.name] = true;
      kept[clip.name] = {
        name: clip.name,
        deleted: false,
        exported: !!(kept[clip.name] && kept[clip.name].exported)
      };
    });
    // A page with no editor has no live clips. That is not a user delete.
    if (document.getElementById("screen-editor")) {
      Object.keys(kept).forEach(function (name) {
        if (!live[name]) kept[name].deleted = true;
      });
    }
    day.clips = Object.keys(kept).map(function (name) {
      var clip = kept[name];
      snap.forEach(function (liveClip) {
        if (liveClip.name === name && liveClip.work) clip.work = liveClip.work;
      });
      return clip;
    });
    writeDay(day);
    persistBlobs(snap);
    paintSessionsEntry();
  }

  function saveExportSession() {
    if (!window.TraicerClips || !window.TraicerClips.snapshot) return;
    if (!document.getElementById("screen-editor")) return;
    var snap = window.TraicerClips.snapshot();
    var store = storage();
    if (store) {
      store.setItem("traicer.exportSession", JSON.stringify({
        date: todayKey(),
        clips: snap.map(function (clip) {
          return { name: clip.name, deleted: false, exported: !!clip.exported, work: clip.work || null };
        })
      }));
    }
    persistBlobs(snap, true);
  }

  function readExportSession() {
    var store = storage();
    if (!store) return [];
    try {
      var data = JSON.parse(store.getItem("traicer.exportSession") || "null");
      if (!data || data.date !== todayKey() || !data.clips) return [];
      return data.clips.filter(function (clip) { return !clip.deleted; });
    } catch (err) {
      return [];
    }
  }

  function openDb() {
    return new Promise(function (resolve, reject) {
      if (!window.indexedDB) {
        reject(new Error("no indexedDB"));
        return;
      }
      var req = window.indexedDB.open("traicer-day", 1);
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains("clips")) db.createObjectStore("clips");
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
  }

  function persistBlobs(snap, force) {
    if (!force && !signedIn()) return;
    snap.forEach(function (clip) {
      if (!clip.src) return;
      fetch(clip.src).then(function (res) { return res.blob(); }).then(function (blob) {
        return openDb().then(function (db) {
          return new Promise(function (resolve, reject) {
            var tx = db.transaction("clips", "readwrite");
            tx.objectStore("clips").put({ blob: blob, name: clip.name, date: todayKey(), work: clip.work || null }, todayKey() + ":" + clip.name);
            tx.oncomplete = function () { resolve(); };
            tx.onerror = function () { reject(tx.error); };
          });
        });
      }).catch(function () { /* a clip that cannot be copied stays in this page only */ });
    });
  }

  function loadBlob(name) {
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction("clips", "readonly");
        var req = tx.objectStore("clips").get(todayKey() + ":" + name);
        req.onsuccess = function () { resolve(req.result || null); };
        req.onerror = function () { reject(req.error); };
      });
    });
  }

  function loadBlobSoon(name) {
    var tries = 0;
    function attempt() {
      return loadBlob(name).then(function (record) {
        if (record && record.blob) return record;
        tries += 1;
        if (tries >= 8) return record;
        return new Promise(function (resolve) {
          window.setTimeout(resolve, 150);
        }).then(attempt);
      });
    }
    return attempt();
  }

  function activeClips() {
    return readDay().clips.filter(function (clip) { return !clip.deleted; });
  }

  function paintSessionsEntry() {
    var screenA = document.getElementById("screen-a");
    if (!screenA) return;
    var existing = document.getElementById("day-session-entry");
    var clips = signedIn() ? activeClips() : [];
    if (!clips.length) {
      if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
      var accountBtn = document.getElementById("account-entry");
      if (!signedIn() && accountBtn && accountBtn.parentNode) accountBtn.parentNode.removeChild(accountBtn);
      return;
    }
    if (!existing) {
      existing = document.createElement("div");
      existing.id = "day-session-entry";
      existing.style.cssText = "position:absolute;left:36px;top:64px;z-index:4;color:#E8F4FA;font:500 13px Inter,sans-serif;";
      screenA.appendChild(existing);
    }
    existing.textContent = "";
    var dateBtn = document.createElement("button");
    dateBtn.type = "button";
    dateBtn.id = "session-date";
    dateBtn.textContent = todayKey();
    dateBtn.style.cssText = buttonStyle() + "width:auto;display:inline-block;margin-right:8px;";
    dateBtn.addEventListener("click", function () { openDaySession(); });
    existing.appendChild(dateBtn);
    var edit = document.createElement("button");
    edit.type = "button";
    edit.id = "session-edit";
    edit.textContent = "EDIT";
    edit.style.cssText = buttonStyle() + "width:auto;display:inline-block;margin-right:8px;";
    edit.addEventListener("click", function () { openDaySession(); });
    existing.appendChild(edit);
    var names = document.createElement("span");
    names.id = "session-clip-names";
    names.textContent = clips.map(function (clip) { return clip.name; }).join(", ");
    existing.appendChild(names);

    if (signedIn() && !document.getElementById("account-entry")) {
      var account = document.createElement("button");
      account.type = "button";
      account.id = "account-entry";
      account.textContent = "Account";
      account.style.cssText = "position:absolute;right:18px;top:14px;z-index:4;height:28px;padding:0 12px;border:1px solid #16344A;border-radius:14px;background:#0A1C2E;color:#E8F4FA;font:600 12px Inter,sans-serif;cursor:pointer;";
      account.addEventListener("click", openAccountPlaceholder);
      screenA.appendChild(account);
    }
  }

  function showSessions() {
    var editor = document.getElementById("screen-editor");
    if (editor) editor.hidden = true;
    var screenA = document.getElementById("screen-a");
    if (screenA) screenA.hidden = true;
    var host = document.getElementById("screen-sessions");
    if (!host) {
      host = document.createElement("main");
      host.id = "screen-sessions";
      host.style.cssText = "width:1280px;height:800px;background:#071526;color:#E8F4FA;padding:24px 36px;box-sizing:border-box;font:400 14px Inter,sans-serif;";
      document.body.appendChild(host);
    }
    host.hidden = false;
    host.textContent = "";
    var h = document.createElement("h1");
    h.textContent = "My TrAIces";
    h.style.cssText = "margin:0 0 12px;font:700 26px Rajdhani,sans-serif;";
    host.appendChild(h);
    var clips = activeClips();
    if (!clips.length) {
      var empty = document.createElement("p");
      empty.textContent = "No traices yet.";
      host.appendChild(empty);
    } else {
      var dateBtn = document.createElement("button");
      dateBtn.type = "button";
      dateBtn.id = "sessions-date";
      dateBtn.textContent = todayKey();
      dateBtn.style.cssText = buttonStyle() + "width:auto;";
      dateBtn.addEventListener("click", function () { openDaySession(); });
      host.appendChild(dateBtn);
      clips.forEach(function (clip) {
        var row = document.createElement("label");
        row.style.cssText = "display:block;margin:8px 0;";
        var box = document.createElement("input");
        box.type = "checkbox";
        box.className = "session-select";
        box.value = clip.name;
        box.checked = true;
        row.appendChild(box);
        row.appendChild(document.createTextNode(" " + clip.name));
        host.appendChild(row);
      });
      var edit = document.createElement("button");
      edit.type = "button";
      edit.id = "sessions-edit";
      edit.textContent = "EDIT";
      edit.style.cssText = buttonStyle() + "width:auto;";
      edit.addEventListener("click", function () { openDaySession(); });
      host.appendChild(edit);
    }
    if (signedIn()) {
      var account = document.createElement("button");
      account.type = "button";
      account.id = "sessions-account";
      account.textContent = "Account";
      account.style.cssText = buttonStyle() + "width:auto;";
      account.addEventListener("click", openAccountPlaceholder);
      host.appendChild(account);
    }
  }

  function openSavedClips(clips) {
    if (!clips.length) return Promise.resolve();
    if (document.getElementById("screen-editor") && window.TraicerClips && window.TraicerClips.list().length) {
      clips.forEach(function (clip) {
        if (clip.work && window.TraicerClips.restoreWork) window.TraicerClips.restoreWork(clip.name, clip.work);
      });
      returnToEditor();
      return Promise.resolve();
    }
    var chain = Promise.resolve();
    clips.forEach(function (clip) {
      chain = chain.then(function () {
        return loadBlobSoon(clip.name).then(function (record) {
          if (!record || !record.blob || !window.ClipIntake) return null;
          var file = new File([record.blob], clip.name, { type: record.blob.type || "video/mp4" });
          return window.ClipIntake.prepare(file, Date.now()).then(function (ready) {
            if (window.TraicerIntake && window.TraicerIntake.arrive) window.TraicerIntake.arrive(ready);
            var work = clip.work || (record && record.work);
            if (work && window.TraicerClips && window.TraicerClips.restoreWork) {
              window.TraicerClips.restoreWork(clip.name, work);
            }
            return ready;
          });
        });
      });
    });
    return chain.then(function () {
      var sessions = document.getElementById("screen-sessions");
      if (sessions) sessions.hidden = true;
    });
  }

  function openDaySession() {
    return openSavedClips(activeClips());
  }

  function resumeActiveSession() {
    if (document.getElementById("screen-editor")) {
      returnToEditor();
      return;
    }
    var clips = signedIn() && activeClips().length ? activeClips() : readExportSession();
    if (clips.length) {
      openSavedClips(clips);
      return;
    }
    returnToEditor();
  }

  function gateExport() {
    if (!walletUi()) return false;
    if (!walletUi().signedIn()) {
      askMagicLink();
      return true;
    }
    return false;
  }

  function gateNoTokens() {
    if (!walletUi() || !walletUi().signedIn()) return false;
    if (walletUi().balance() > 0) return false;
    if (walletUi().planName && walletUi().planName() === "PowerUser") return false;
    openCheckout(null, "editor");
    return true;
  }

  function afterExport() {
    recordSession();
    returnToEditor();
  }

  function consumeQuery() {
    var params = new URLSearchParams(location.search || "");
    var magic = params.get("magic");
    if (magic) completeMagic(magic);
    if (params.get("resume") === "export") {
      resumeActiveSession();
    }
    if (params.get("download") === "1") {
      document.body.textContent = "";
      var main = document.createElement("main");
      main.id = "download-window";
      main.style.cssText = "width:1280px;min-height:800px;background:#071526;color:#E8F4FA;padding:36px;font:400 16px Inter,sans-serif;";
      var line = document.createElement("p");
      line.textContent = "Save the traicer file.";
      main.appendChild(line);
      var free = document.createElement("p");
      free.textContent = "Free: 1 export token when the file saves.";
      main.appendChild(free);
      var power = document.createElement("p");
      power.textContent = "PowerUser: no export token.";
      main.appendChild(power);
      document.body.appendChild(main);
    }
  }

  function acceptMagicReturn(email, resumeExport) {
    if (email && walletUi() && walletUi().signIn) walletUi().signIn(email);
    recordSession();
    returnToEditor();
    paintSessionsEntry();
    if (resumeExport) resumeExportSoon();
  }

  try {
    var channel = new BroadcastChannel("traicer-export");
    channel.onmessage = function (event) {
      var data = event && event.data;
      if (!data || data.type !== "magic-complete") return;
      acceptMagicReturn(data.email, !!data.resumeExport);
    };
  } catch (err) { /* BroadcastChannel is optional */ }

  window.addEventListener("storage", function (event) {
    if (event.key !== "traicer.pricing") return;
    if (!document.getElementById("magic-gate")) return;
    if (!signedIn()) return;
    acceptMagicReturn(null, pendingExport);
  });

  window.TraicerFlow = {
    askMagicLink: askMagicLink,
    gateExport: gateExport,
    gateNoTokens: gateNoTokens,
    openCheckout: openCheckout,
    openAccountPlaceholder: openAccountPlaceholder,
    returnToEditor: returnToEditor,
    afterExport: afterExport,
    recordSession: recordSession,
    showSessions: showSessions,
    openDaySession: openDaySession,
    paintSessionsEntry: paintSessionsEntry
  };

  function boot() {
    consumeQuery();
    paintSessionsEntry();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
}());
