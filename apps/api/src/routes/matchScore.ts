// Match Scorer: scores a saved resume against a job description, within the monthly free limit.
import { FREE_TIER_MATCH_SCORES_PER_MONTH } from "@jobpilot/shared-types";
import { and, count, eq, gte } from "drizzle-orm";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import { db } from "../db/client.js";
import { matchScoreRuns, resumes, users } from "../db/schema.js";
import { readJson, type AppEnv } from "../http.js";
import { scoreResume, type ScoreResult } from "../matchScorer.js";

const requestBody = z.object({
  resumeId: z.string().min(1),
  jobDescription: z.string().trim().min(1),
});

/** Free users get a few scores per calendar month (UTC); Pro is unlimited. */
async function getUsage(userId: string) {
  const [user] = await db.select({ plan: users.plan }).from(users).where(eq(users.id, userId));
  const plan = user?.plan ?? "free";
  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const [usage] = await db
    .select({ value: count() })
    .from(matchScoreRuns)
    .where(and(eq(matchScoreRuns.userId, userId), gte(matchScoreRuns.createdAt, monthStart)));
  return {
    used: usage?.value ?? 0,
    limit: plan === "pro" ? null : FREE_TIER_MATCH_SCORES_PER_MONTH,
    plan,
  };
}

export const matchScoreRoutes = new Hono<AppEnv>();

matchScoreRoutes.get("/usage", async (c) => {
  return c.json(await getUsage(c.get("userId")));
});

matchScoreRoutes.post("/", async (c) => {
  const body = await readJson(c, requestBody).catch(() => {
    throw new HTTPException(400, { message: "resumeId and jobDescription are required" });
  });
  const userId = c.get("userId");

  const usage = await getUsage(userId);
  if (usage.limit !== null && usage.used >= usage.limit) {
    throw new HTTPException(402, { message: "Free tier match score limit reached for this month" });
  }

  const [resume] = await db
    .select()
    .from(resumes)
    .where(and(eq(resumes.id, body.resumeId), eq(resumes.userId, userId)));
  if (!resume?.parsedText?.trim()) {
    throw new HTTPException(404, { message: "Resume not found" });
  }

  let result: ScoreResult;
  try {
    result = await scoreResume(resume.parsedText, body.jobDescription);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Match score failed";
    console.error("match-score failed:", message);
    throw new HTTPException(502, { message });
  }

  await db.insert(matchScoreRuns).values({
    userId,
    resumeId: resume.id,
    jobDescription: body.jobDescription,
    ...result,
  });
  return c.json(result);
});
