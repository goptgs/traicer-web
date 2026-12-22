// Returns a grant only after the webhook marked the Checkout Session fulfilled.
// The success page alone does not grant tokens or PowerUser.

import Stripe from "npm:stripe@23.4.0";

const OFFERS = new Set(["topup100", "poweruser"]);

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

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST required" }, 405);

  const secret = Deno.env.get("STRIPE_SECRET_KEY");
  if (!secret) return json({ error: "Checkout is not configured." }, 503);

  let body: { sessionId?: string; email?: string };
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid request." }, 400);
  }

  const sessionId = String(body.sessionId || "");
  const email = String(body.email || "").trim().toLowerCase();
  if (!sessionId.startsWith("cs_") || !email) return json({ error: "Grant request was not accepted." }, 400);

  const stripe = new Stripe(secret, { apiVersion: "2026-12-16.endive" });
  try {
    const session = await stripe.checkout.sessions.retrieve(sessionId);
    const sessionEmail = String(session.metadata?.email || session.customer_email || "").trim().toLowerCase();
    const offer = session.metadata?.offer || "";
    const paid = session.payment_status === "paid" || session.payment_status === "no_payment_required";
    if (sessionEmail !== email || !OFFERS.has(offer)) return json({ status: "rejected" }, 403);
    if (!paid || session.metadata?.traicer_fulfilled !== "1") return json({ status: "pending" });
    return json({ status: "granted", offer, sessionId: session.id, email: sessionEmail });
  } catch {
    return json({ error: "Grant could not be read." }, 502);
  }
});
