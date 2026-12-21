// Contact details on the Settings page (phone, location, links, work authorization).
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { db } from "../db/client.js";
import { profiles } from "../db/schema.js";
import { readJson, type AppEnv } from "../http.js";

const field = z.string().nullable().optional();
const profileBody = z.object({
  phone: field,
  location: field,
  linkedinUrl: field,
  portfolioUrl: field,
  workAuthStatus: field,
});

export const profileRoutes = new Hono<AppEnv>();

profileRoutes.get("/", async (c) => {
  const [profile] = await db
    .select()
    .from(profiles)
    .where(eq(profiles.userId, c.get("userId")));
  return c.json(profile ?? null);
});

profileRoutes.put("/", async (c) => {
  const body = await readJson(c, profileBody);
  const userId = c.get("userId");
  // Create the profile, or update only the fields that were sent.
  const [profile] = await db
    .insert(profiles)
    .values({ userId, ...body })
    .onConflictDoUpdate({ target: profiles.userId, set: { userId, ...body } })
    .returning();
  return c.json(profile);
});
