import { eq } from "drizzle-orm";
import Stripe from "stripe";
import { Webhook } from "svix";
import { afterEach, describe, expect, it } from "vitest";
import { subscriptions, users } from "../src/db/schema.js";
import { addUser, call, db } from "./helpers.js";

afterEach(() => {
  delete process.env.STRIPE_SECRET_KEY;
  delete process.env.STRIPE_WEBHOOK_SECRET;
  delete process.env.CLERK_WEBHOOK_SIGNING_SECRET;
});

describe("billing", () => {
  it("has no subscription for a new user", async () => {
    await addUser();
    expect(await (await call("/api/billing/subscription")).json()).toBeNull();
  });

  it("answers 503 when Stripe is not set up", async () => {
    await addUser();
    const response = await call("/api/billing/checkout-session", { method: "POST" });
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "Stripe billing is not configured" });
  });
});

describe("Stripe webhook", () => {
  it("upgrades the user to Pro when their subscription becomes active", async () => {
    process.env.STRIPE_SECRET_KEY = "sk_test_123";
    process.env.STRIPE_WEBHOOK_SECRET = "whsec_test";
    await addUser();
    await db.insert(subscriptions).values({ userId: "user_test", stripeCustomerId: "cus_1" });

    const payload = JSON.stringify({
      id: "evt_1",
      object: "event",
      type: "customer.subscription.updated",
      data: {
        object: {
          id: "sub_1",
          customer: "cus_1",
          status: "active",
          items: { data: [{ current_period_end: 1_900_000_000 }] },
        },
      },
    });
    const signature = new Stripe("sk_test_123").webhooks.generateTestHeaderString({
      payload,
      secret: "whsec_test",
    });

    const unsigned = await call("/api/webhooks/stripe", { body: payload, user: null });
    expect(unsigned.status).toBe(400);

    const signed = await call("/api/webhooks/stripe", {
      body: payload,
      user: null,
      headers: { "stripe-signature": signature },
    });
    expect(signed.status).toBe(200);

    const [user] = await db.select().from(users).where(eq(users.id, "user_test"));
    const [subscription] = await db.select().from(subscriptions);
    expect(user?.plan).toBe("pro");
    expect(subscription).toMatchObject({
      plan: "pro",
      status: "active",
      stripeSubscriptionId: "sub_1",
    });
  });
});

describe("Clerk webhook", () => {
  const secret = `whsec_${Buffer.from("test-secret-test-secret").toString("base64")}`;

  async function send(payload: object) {
    const body = JSON.stringify(payload);
    const id = "msg_1";
    const timestamp = new Date();
    const signature = new Webhook(secret).sign(id, timestamp, body);
    return call("/api/webhooks/clerk", {
      body,
      user: null,
      headers: {
        "svix-id": id,
        "svix-timestamp": String(Math.floor(timestamp.getTime() / 1000)),
        "svix-signature": signature,
      },
    });
  }

  it("creates the user when someone signs up", async () => {
    process.env.CLERK_WEBHOOK_SIGNING_SECRET = secret;
    const response = await send({
      type: "user.created",
      data: {
        id: "user_123",
        email_addresses: [{ email_address: "ada@example.com" }],
        first_name: "Ada",
        last_name: "Lovelace",
      },
    });
    expect(response.status).toBe(201);
    const [user] = await db.select().from(users).where(eq(users.id, "user_123"));
    expect(user).toMatchObject({ email: "ada@example.com", name: "Ada Lovelace", plan: "free" });
  });

  it("rejects a bad signature", async () => {
    process.env.CLERK_WEBHOOK_SIGNING_SECRET = secret;
    const response = await call("/api/webhooks/clerk", { body: "{}", user: null });
    expect(response.status).toBe(401);
  });

  it("answers 503 when the signing secret is missing", async () => {
    const response = await call("/api/webhooks/clerk", { body: "{}", user: null });
    expect(response.status).toBe(503);
  });
});
