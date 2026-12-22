// Marks a Checkout Session fulfilled only after Stripe reports payment success.
// Reads STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET from function secrets.

import Stripe from "npm:stripe@23.4.0";

const OFFERS = new Set(["topup100", "poweruser"]);

function paid(session: Stripe.Checkout.Session) {
  return session.payment_status === "paid" || session.payment_status === "no_payment_required";
}

async function fulfill(stripe: Stripe, session: Stripe.Checkout.Session) {
  const offer = session.metadata?.offer || "";
  if (!OFFERS.has(offer)) return;
  if (!paid(session)) return;
  if (session.metadata?.traicer_fulfilled === "1") return;
  await stripe.checkout.sessions.update(session.id, {
    metadata: {
      offer,
      email: session.metadata?.email || session.customer_email || "",
      traicer_fulfilled: "1",
    },
  });
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("POST required", { status: 405 });

  const secret = Deno.env.get("STRIPE_SECRET_KEY");
  const webhookSecret = Deno.env.get("STRIPE_WEBHOOK_SECRET");
  if (!secret || !webhookSecret) return new Response("Webhook is not configured.", { status: 503 });

  const signature = req.headers.get("stripe-signature");
  if (!signature) return new Response("Missing signature.", { status: 400 });

  const stripe = new Stripe(secret, { apiVersion: "2026-12-16.endive" });
  const payload = await req.text();
  let event: Stripe.Event;
  try {
    event = await stripe.webhooks.constructEventAsync(payload, signature, webhookSecret);
  } catch {
    return new Response("Invalid signature.", { status: 400 });
  }

  if (
    event.type === "checkout.session.completed" ||
    event.type === "checkout.session.async_payment_succeeded"
  ) {
    const session = event.data.object as Stripe.Checkout.Session;
    const fresh = await stripe.checkout.sessions.retrieve(session.id);
    await fulfill(stripe, fresh);
  }

  return new Response(JSON.stringify({ received: true }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
});
