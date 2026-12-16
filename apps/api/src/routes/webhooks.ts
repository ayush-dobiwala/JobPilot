// Called by Clerk and Stripe, not by the browser, so these need no login.
// Each request is signed; we check the signature before trusting the body.
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import Stripe from "stripe";
import { Webhook } from "svix";
import { z } from "zod";
import { db } from "../db/client.js";
import { subscriptions, users } from "../db/schema.js";

const clerkEvent = z.object({
  type: z.string(),
  data: z.object({
    id: z.string().min(1),
    email_addresses: z.array(z.object({ email_address: z.string() })).default([]),
    first_name: z.string().nullish(),
    last_name: z.string().nullish(),
  }),
});

export const webhookRoutes = new Hono();

/** Clerk: when someone signs up, create their user row. */
webhookRoutes.post("/clerk", async (c) => {
  const secret = process.env.CLERK_WEBHOOK_SIGNING_SECRET;
  if (!secret) {
    return c.json({ error: "Webhook is not configured" }, 503);
  }

  let payload: unknown;
  try {
    payload = new Webhook(secret).verify(await c.req.text(), {
      "svix-id": c.req.header("svix-id") ?? "",
      "svix-timestamp": c.req.header("svix-timestamp") ?? "",
      "svix-signature": c.req.header("svix-signature") ?? "",
    });
  } catch {
    return c.json({ error: "Invalid webhook signature" }, 401);
  }

  const event = clerkEvent.safeParse(payload);
  if (!event.success) {
    return c.json({ error: "Invalid webhook payload" }, 400);
  }
  const { type, data } = event.data;
  const email = data.email_addresses[0]?.email_address;
  if (type !== "user.created" || !email) {
    return c.json({ received: true });
  }

  const name = [data.first_name?.trim(), data.last_name?.trim()].filter(Boolean).join(" ");
  await db
    .insert(users)
    .values({ id: data.id, email, name: name || null })
    .onConflictDoNothing();
  return c.json({ received: true }, 201);
});

/** Stripe: when a subscription starts, changes or ends, update the user's plan. */
webhookRoutes.post("/stripe", async (c) => {
  const signature = c.req.header("stripe-signature");
  if (!signature) {
    return c.json({ error: "Missing stripe-signature" }, 400);
  }
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const stripeKey = process.env.STRIPE_SECRET_KEY;
  if (!secret || !stripeKey) {
    return c.json({ error: "Stripe webhook is not configured" }, 400);
  }

  let event: Stripe.Event;
  try {
    // The async version is needed on Bun, which only has async crypto.
    event = await new Stripe(stripeKey).webhooks.constructEventAsync(
      await c.req.text(),
      signature,
      secret,
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Invalid webhook";
    return c.json({ error: message }, 400);
  }

  if (
    event.type === "customer.subscription.created" ||
    event.type === "customer.subscription.updated" ||
    event.type === "customer.subscription.deleted"
  ) {
    await saveSubscription(event.data.object, event.type === "customer.subscription.deleted");
  }
  return c.json({ received: true });
});

async function saveSubscription(subscription: Stripe.Subscription, deleted: boolean) {
  const customerId =
    typeof subscription.customer === "string" ? subscription.customer : subscription.customer.id;
  const [row] = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.stripeCustomerId, customerId));
  if (!row) {
    return; // Not a customer we created.
  }

  const active = subscription.status === "active" || subscription.status === "trialing";
  const plan = active && !deleted ? "pro" : "free";
  // Newer Stripe API versions put the period end on the item, older ones on the subscription.
  const periodEnd =
    subscription.items?.data[0]?.current_period_end ??
    (subscription as { current_period_end?: number }).current_period_end;

  await db
    .update(subscriptions)
    .set({
      stripeSubscriptionId: subscription.id,
      plan,
      status: deleted ? "canceled" : (subscription.status as typeof row.status),
      currentPeriodEnd: periodEnd ? new Date(periodEnd * 1000) : null,
    })
    .where(eq(subscriptions.userId, row.userId));
  await db.update(users).set({ plan }).where(eq(users.id, row.userId));
}
