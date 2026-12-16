// Billing page: show the plan, send the user to Stripe Checkout or the Stripe customer portal.
// Stripe tells us about plan changes through the webhook in webhooks.ts.
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import Stripe from "stripe";
import { db } from "../db/client.js";
import { subscriptions, users } from "../db/schema.js";
import type { AppEnv } from "../http.js";

const appUrl = () => process.env.WEB_APP_URL ?? "http://localhost:5173";

function stripeClient(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) {
    throw new HTTPException(503, { message: "Stripe billing is not configured" });
  }
  return new Stripe(key);
}

/** Returns the user's Stripe customer id, creating the customer the first time. */
async function stripeCustomerId(stripe: Stripe, userId: string): Promise<string> {
  const [existing] = await db.select().from(subscriptions).where(eq(subscriptions.userId, userId));
  if (existing?.stripeCustomerId) {
    return existing.stripeCustomerId;
  }

  const [user] = await db.select().from(users).where(eq(users.id, userId));
  if (!user) {
    throw new HTTPException(404, { message: "User not found" });
  }
  const customer = await stripe.customers.create({
    email: user.email,
    ...(user.name && { name: user.name }),
    metadata: { clerkUserId: userId },
  });
  await db
    .insert(subscriptions)
    .values({ userId, stripeCustomerId: customer.id })
    .onConflictDoUpdate({ target: subscriptions.userId, set: { stripeCustomerId: customer.id } });
  return customer.id;
}

export const billingRoutes = new Hono<AppEnv>();

billingRoutes.get("/subscription", async (c) => {
  const [row] = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.userId, c.get("userId")));
  return c.json(row ?? null);
});

billingRoutes.post("/checkout-session", async (c) => {
  const stripe = stripeClient();
  const priceId = process.env.STRIPE_PRICE_ID_PRO;
  if (!priceId) {
    throw new HTTPException(503, { message: "Stripe billing is not configured" });
  }
  const userId = c.get("userId");
  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer: await stripeCustomerId(stripe, userId),
    line_items: [{ price: priceId, quantity: 1 }],
    success_url: `${appUrl()}/billing?checkout=success`,
    cancel_url: `${appUrl()}/billing?checkout=cancel`,
    metadata: { clerkUserId: userId },
  });
  return c.json({ url: session.url });
});

billingRoutes.post("/portal-session", async (c) => {
  const stripe = stripeClient();
  const session = await stripe.billingPortal.sessions.create({
    customer: await stripeCustomerId(stripe, c.get("userId")),
    return_url: `${appUrl()}/billing`,
  });
  return c.json({ url: session.url });
});
