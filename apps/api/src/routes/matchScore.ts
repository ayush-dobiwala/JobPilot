// Match Scorer: compares a saved resume to a job description and suggests improvements.
// Uses OpenAI/OpenRouter if OPENAI_API_KEY is set, else Anthropic, else a simple keyword check.
import { FREE_TIER_MATCH_SCORES_PER_MONTH } from "@jobpilot/shared-types";
import { and, count, eq, gte } from "drizzle-orm";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import { db } from "../db/client.js";
import { matchScoreRuns, resumes, users } from "../db/schema.js";
import { readJson, type AppEnv } from "../http.js";

const requestBody = z.object({
  resumeId: z.string().min(1),
  jobDescription: z.string().trim().min(1),
});

const scoreResult = z.object({
  score: z.number().int().min(0).max(100),
  missingKeywords: z.array(z.string()),
  suggestions: z.array(z.string()),
});
type ScoreResult = z.infer<typeof scoreResult>;

const PROMPT = `You are a resume coach for software engineering roles. Compare the resume to the job description.

Return ONLY valid JSON with this shape:
{"score": number 0-100, "missingKeywords": string[], "suggestions": string[]}

Rules:
- score reflects overall fit for the role (skills + seniority + domain)
- missingKeywords: ATS-relevant skills/tools/qualifications from the JD that are absent or weak in the resume (max 12)
- IGNORE: job IDs, locations, company name fluff, salary, benefits, EEO boilerplate, filler verbs (want/that/millions)
- Prefer concrete terms like "distributed systems", "on-call", "design patterns", languages, cloud, SDLC
- suggestions: concrete resume bullet edits a candidate could paste (max 5), not "add experience with <random word>"`;

/** Reads the JSON object out of the model's reply and checks its shape. */
function readModelReply(text: string): ScoreResult {
  try {
    const json: unknown = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
    return scoreResult.parse(json);
  } catch {
    throw new Error("Failed to parse match score response");
  }
}

async function askOpenAI(apiKey: string, message: string): Promise<string> {
  // OpenRouter keys start with "sk-or-" and need "provider/model" names.
  const isOpenRouter = apiKey.startsWith("sk-or-");
  const baseUrl =
    process.env.OPENAI_BASE_URL ??
    (isOpenRouter ? "https://openrouter.ai/api/v1" : "https://api.openai.com/v1");
  let model = process.env.OPENAI_MODEL ?? "gpt-4o-mini";
  if (isOpenRouter && !model.includes("/")) model = `openai/${model}`;

  const response = await fetch(`${baseUrl.replace(/\/$/, "")}/chat/completions`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${apiKey}`,
      ...(isOpenRouter && {
        "HTTP-Referer": process.env.WEB_APP_URL ?? "http://localhost:5173",
        "X-Title": "JobPilot",
      }),
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: "You return only valid JSON for resume-JD match scoring." },
        { role: "user", content: message },
      ],
    }),
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`LLM API error (${response.status}): ${detail.slice(0, 300)}`);
  }
  const body = (await response.json()) as { choices?: { message?: { content?: string } }[] };
  return body.choices?.[0]?.message?.content ?? "";
}

async function askAnthropic(apiKey: string, message: string): Promise<string> {
  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: "claude-sonnet-4-20250514",
      max_tokens: 1024,
      messages: [{ role: "user", content: message }],
    }),
  });
  if (!response.ok) {
    throw new Error(`Anthropic API error (${response.status})`);
  }
  const body = (await response.json()) as { content?: { type: string; text?: string }[] };
  return body.content?.find((block) => block.type === "text")?.text ?? "";
}

// prettier-ignore
const KNOWN_SKILLS = [
  "typescript", "javascript", "python", "java", "kotlin", "golang", "rust", "c++", "node.js",
  "react", "graphql", "rest apis", "microservices", "distributed systems", "system design",
  "aws", "kubernetes", "docker", "postgresql", "mysql", "redis", "ci/cd", "unit testing",
  "debugging", "design patterns", "code reviews", "on-call", "scalability", "observability",
];

/** Used when no AI key is set: checks which known skills from the job are in the resume. */
function keywordScore(resumeText: string, jobDescription: string): ScoreResult {
  const resume = resumeText.toLowerCase();
  const wanted = KNOWN_SKILLS.filter((skill) => jobDescription.toLowerCase().includes(skill));
  const missing = wanted.filter((skill) => !resume.includes(skill));
  const score =
    wanted.length === 0
      ? 55
      : Math.max(
          25,
          Math.min(92, Math.round(((wanted.length - missing.length) / wanted.length) * 100)),
        );
  return {
    score,
    missingKeywords: missing.slice(0, 8),
    suggestions: missing
      .slice(0, 3)
      .map((skill) => `Add a bullet quantifying impact with ${skill} (tool, system, or practice).`),
  };
}

async function scoreResume(resumeText: string, jobDescription: string): Promise<ScoreResult> {
  const message = `${PROMPT}\n\nRESUME:\n${resumeText}\n\nJOB DESCRIPTION:\n${jobDescription}`;
  const openaiKey = process.env.OPENAI_API_KEY?.trim();
  const anthropicKey = process.env.ANTHROPIC_API_KEY?.trim();

  if (process.env.MOCK_MATCH_SCORER === "true") return keywordScore(resumeText, jobDescription);
  if (openaiKey) return readModelReply(await askOpenAI(openaiKey, message));
  if (anthropicKey) return readModelReply(await askAnthropic(anthropicKey, message));
  return keywordScore(resumeText, jobDescription);
}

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
