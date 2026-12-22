// Creates a Stripe Checkout Session. Reads STRIPE_SECRET_KEY from function secrets.
// Never returns or logs the secret.

import Stripe from "npm:stripe@23.4.0";

const PRICES: Record<string, { price: string; mode: "payment" | "subscription" }> = {
  topup100: { price: "price_1UlK7PLKWbqQ4f8ylsIrIF6r", mode: "payment" },
  poweruser: { price: "price_1UlKSoLKWbqQ4f8yzhera1oV", mode: "subscription" },
};

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}

function allowedReturn(raw: string) {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  const local = url.hostname === "127.0.0.1" || url.hostname === "localhost";
  const live = url.hostname === "traicer.golf" || url.hostname === "www.traicer.golf";
  if (!local && !live) return null;
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (!url.pathname.startsWith("/app")) return null;
  return url.origin + url.pathname;
}

function suffix() {
  const letters = "abcdefghijklmnopqrstuvwxyz";
  let out = "";
  for (let i = 0; i < 8; i += 1) out += letters[Math.floor(Math.random() * 26)];
  return out;
}

function validEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST required" }, 405);

  const secret = Deno.env.get("STRIPE_SECRET_KEY");
  if (!secret) return json({ error: "Checkout is not configured." }, 503);

  let body: { offer?: string; email?: string; returnUrl?: string };
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid request." }, 400);
  }

  const offer = String(body.offer || "");
  const chosen = PRICES[offer];
  const email = String(body.email || "").trim().toLowerCase();
  const returnUrl = allowedReturn(String(body.returnUrl || ""));
  if (!chosen || !validEmail(email) || !returnUrl) {
    return json({ error: "Checkout request was not accepted." }, 400);
  }

  const stripe = new Stripe(secret, { apiVersion: "2026-12-16.endive" });
  const join = returnUrl.includes("?") ? "&" : "?";
  try {
    const session = await stripe.checkout.sessions.create({
      mode: chosen.mode,
      line_items: [{ price: chosen.price, quantity: 1 }],
      customer_email: email,
      client_reference_id: email,
      metadata: { offer, email },
      success_url: returnUrl + join + "checkout=success&session_id={CHECKOUT_SESSION_ID}",
      cancel_url: returnUrl + join + "checkout=cancel",
      integration_identifier: "traicer_checkout_" + suffix(),
    });
    if (!session.url || !session.id) return json({ error: "Checkout could not start." }, 502);
    return json({ url: session.url, sessionId: session.id });
  } catch {
    return json({ error: "Checkout could not start." }, 502);
  }
});
