// Numbers for the Analytics page: this week's activity, response rate, and the funnel.
import { and, count, eq, gte, inArray, isNotNull, min, sql } from "drizzle-orm";
import { Hono } from "hono";
import { db } from "../db/client.js";
import { applicationEvents, applications } from "../db/schema.js";
import type { AppEnv } from "../http.js";

/** Moving to one of these columns means the company answered. */
const RESPONSE_STATUSES = ["interview", "offer", "rejected"] as const;

/** Monday 00:00 UTC of the current week. */
function startOfWeek(): Date {
  const now = new Date();
  const daysSinceMonday = (now.getUTCDay() + 6) % 7;
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - daysSinceMonday),
  );
}

async function countByStatus(userId: string) {
  const rows = await db
    .select({ status: applications.status, value: count() })
    .from(applications)
    .where(eq(applications.userId, userId))
    .groupBy(applications.status);

  const counts = { wishlist: 0, applied: 0, interview: 0, offer: 0, rejected: 0 };
  for (const row of rows) counts[row.status] = row.value;
  return counts;
}

/**
 * Average days from applying to the company's first answer. For each application with an
 * applied date, the answer is the first move to Interview, Offer or Rejected after that date.
 */
async function averageDaysToResponse(userId: string): Promise<number | null> {
  const rows = await db
    .select({ appliedAt: applications.appliedAt, respondedAt: min(applicationEvents.createdAt) })
    .from(applications)
    .innerJoin(applicationEvents, eq(applicationEvents.applicationId, applications.id))
    .where(
      and(
        eq(applications.userId, userId),
        isNotNull(applications.appliedAt),
        eq(applicationEvents.eventType, "status_change"),
        inArray(sql`${applicationEvents.payload} ->> 'to'`, [...RESPONSE_STATUSES]),
        gte(applicationEvents.createdAt, applications.appliedAt),
      ),
    )
    .groupBy(applications.id);

  const days = rows.map(
    (row) =>
      (new Date(row.respondedAt!).getTime() - new Date(row.appliedAt!).getTime()) / 86_400_000,
  );
  if (days.length === 0) return null;
  const average = days.reduce((sum, value) => sum + value, 0) / days.length;
  return Math.round(average * 10) / 10;
}

export const analyticsRoutes = new Hono<AppEnv>();

analyticsRoutes.get("/summary", async (c) => {
  const userId = c.get("userId");
  const weekStart = startOfWeek();

  const [[thisWeek], [interviews], byStatus, averageDays] = await Promise.all([
    db
      .select({ value: count() })
      .from(applications)
      .where(and(eq(applications.userId, userId), gte(applications.createdAt, weekStart))),
    db
      .select({ value: count() })
      .from(applicationEvents)
      .innerJoin(applications, eq(applicationEvents.applicationId, applications.id))
      .where(
        and(
          eq(applications.userId, userId),
          eq(applicationEvents.eventType, "interview_scheduled"),
          gte(applicationEvents.createdAt, weekStart),
        ),
      ),
    countByStatus(userId),
    averageDaysToResponse(userId),
  ]);

  const responses = byStatus.interview + byStatus.offer + byStatus.rejected;
  const applied = byStatus.applied + responses;

  return c.json({
    applicationsThisWeek: thisWeek?.value ?? 0,
    responseRate: applied === 0 ? 0 : Math.round((responses / applied) * 1000) / 10,
    upcomingInterviews: interviews?.value ?? 0,
    averageDaysToResponse: averageDays,
  });
});

analyticsRoutes.get("/funnel", async (c) => {
  return c.json(await countByStatus(c.get("userId")));
});
