// Scores how well a resume fits a job description, with OpenAI/OpenRouter or a keyword check.
import { z } from "zod";

const scoreResult = z.object({
  score: z.number().int().min(0).max(100),
  missingKeywords: z.array(z.string()),
  suggestions: z.array(z.string()),
});
export type ScoreResult = z.infer<typeof scoreResult>;

const PROMPT = `You are a resume coach for software engineering roles. Compare the resume to the job description.

Return ONLY valid JSON with this shape:
{"score": number 0-100, "missingKeywords": string[], "suggestions": string[]}

Rules:
- score reflects overall fit for the role (skills + seniority + domain)
- missingKeywords: ATS-relevant skills/tools/qualifications from the JD that are absent or weak in the resume (max 12)
- IGNORE: job IDs, locations, company name fluff, salary, benefits, EEO boilerplate, filler verbs (want/that/millions)
- Prefer concrete terms like "distributed systems", "on-call", "design patterns", languages, cloud, SDLC
- suggestions: concrete resume bullet edits a candidate could paste (max 5), not "add experience with <random word>"`;

// prettier-ignore
const SKILLS = [
  "typescript", "javascript", "python", "java", "kotlin", "golang", "rust", "c++", "node.js",
  "react", "graphql", "rest apis", "microservices", "distributed systems", "system design",
  "aws", "kubernetes", "docker", "postgresql", "mysql", "redis", "ci/cd", "unit testing",
  "debugging", "design patterns", "code reviews", "on-call", "scalability", "observability",
];

/** Used when there's no AI key (and in tests): checks which skills the job asks for are in the resume. */
function keywordScore(resumeText: string, jobDescription: string): ScoreResult {
  const resume = resumeText.toLowerCase();
  const job = jobDescription.toLowerCase();
  const wanted = SKILLS.filter((skill) => job.includes(skill));
  if (wanted.length === 0) {
    return { score: 55, missingKeywords: [], suggestions: [] };
  }

  const missing = wanted.filter((skill) => !resume.includes(skill));
  const percent = Math.round(((wanted.length - missing.length) / wanted.length) * 100);
  // A keyword count is a rough guess, so it never claims a perfect or hopeless fit.
  const score = Math.min(92, Math.max(25, percent));

  return {
    score,
    missingKeywords: missing.slice(0, 8),
    suggestions: missing
      .slice(0, 3)
      .map((skill) => `Add a bullet quantifying impact with ${skill} (tool, system, or practice).`),
  };
}

async function askOpenAI(apiKey: string, message: string): Promise<string> {
  // OpenRouter keys start with "sk-or-" and need "provider/model" names.
  const isOpenRouter = apiKey.startsWith("sk-or-");
  const baseUrl =
    process.env.OPENAI_BASE_URL ??
    (isOpenRouter ? "https://openrouter.ai/api/v1" : "https://api.openai.com/v1");
  let model = process.env.OPENAI_MODEL ?? "gpt-4o-mini";
  if (isOpenRouter && !model.includes("/")) {
    model = `openai/${model}`;
  }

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

/** Reads the JSON object out of the model's reply and checks its shape. */
function readModelReply(text: string): ScoreResult {
  try {
    // Models sometimes wrap the JSON in extra text, so keep only the outer { ... }.
    const json: unknown = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
    return scoreResult.parse(json);
  } catch {
    throw new Error("Failed to parse match score response");
  }
}

export async function scoreResume(
  resumeText: string,
  jobDescription: string,
): Promise<ScoreResult> {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (process.env.MOCK_MATCH_SCORER === "true" || !apiKey) {
    return keywordScore(resumeText, jobDescription);
  }

  const message = `${PROMPT}\n\nRESUME:\n${resumeText}\n\nJOB DESCRIPTION:\n${jobDescription}`;
  return readModelReply(await askOpenAI(apiKey, message));
}
