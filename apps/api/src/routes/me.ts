// The logged-in user. On their first visit we copy their name and email from Clerk.
import { createClerkClient } from "@clerk/backend";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { db } from "../db/client.js";
import { users } from "../db/schema.js";
import type { AppEnv } from "../http.js";

async function findUser(id: string) {
  const [user] = await db.select().from(users).where(eq(users.id, id));
  return user;
}

async function copyUserFromClerk(id: string) {
  const clerk = createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY ?? "" });
  const clerkUser = await clerk.users.getUser(id);
  const email =
    clerkUser.emailAddresses.find((entry) => entry.id === clerkUser.primaryEmailAddressId) ??
    clerkUser.emailAddresses[0];
  const name = [clerkUser.firstName, clerkUser.lastName].filter(Boolean).join(" ").trim();

  await db
    .insert(users)
    .values({ id, email: email?.emailAddress ?? `${id}@users.clerk`, name: name || null })
    .onConflictDoNothing();
}

export const meRoutes = new Hono<AppEnv>();

meRoutes.get("/", async (c) => {
  const userId = c.get("userId");
  const existing = await findUser(userId);
  if (existing) {
    return c.json(existing);
  }

  try {
    await copyUserFromClerk(userId);
  } catch {
    throw new HTTPException(502, { message: "Could not provision user" });
  }
  return c.json(await findUser(userId));
});
