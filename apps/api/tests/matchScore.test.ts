import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addUser, call } from "./helpers.js";

async function addResume(text: string, user = "user_test") {
  const response = await call("/api/resumes", { body: { parsedText: text }, user });
  return ((await response.json()) as { id: string }).id;
}

describe("match score", () => {
  beforeEach(() => addUser());
  afterEach(() => {
    process.env.MOCK_MATCH_SCORER = "true";
    delete process.env.OPENAI_API_KEY;
  });

  it("scores with the keyword check and counts usage", async () => {
    const resumeId = await addResume("Built REST APIs in TypeScript");
    const response = await call("/api/match-score", {
      body: { resumeId, jobDescription: "We want TypeScript and Kubernetes" },
    });
    expect(await response.json()).toEqual({
      score: 50,
      missingKeywords: ["kubernetes"],
      suggestions: ["Add a bullet quantifying impact with kubernetes (tool, system, or practice)."],
    });

    const usage = await call("/api/match-score/usage");
    expect(await usage.json()).toEqual({ used: 1, limit: 5, plan: "free" });
  });

  it("stops free users after 5 scores a month", async () => {
    const resumeId = await addResume("TypeScript");
    for (let i = 0; i < 5; i++) {
      await call("/api/match-score", { body: { resumeId, jobDescription: "TypeScript" } });
    }
    const sixth = await call("/api/match-score", {
      body: { resumeId, jobDescription: "TypeScript" },
    });
    expect(sixth.status).toBe(402);
  });

  it("only scores your own resume", async () => {
    await addUser("user_b");
    const resumeId = await addResume("TypeScript", "user_b");
    const response = await call("/api/match-score", {
      body: { resumeId, jobDescription: "TypeScript" },
    });
    expect(response.status).toBe(404);
  });

  it("uses the OpenAI answer when a key is set", async () => {
    process.env.MOCK_MATCH_SCORER = "false";
    process.env.OPENAI_API_KEY = "sk-test";
    const reply = { score: 81, missingKeywords: ["go"], suggestions: ["Mention Go"] };
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(
        Response.json({ choices: [{ message: { content: JSON.stringify(reply) } }] }),
      );

    const resumeId = await addResume("TypeScript");
    const response = await call("/api/match-score", {
      body: { resumeId, jobDescription: "Go" },
    });
    expect(await response.json()).toEqual(reply);
    expect(String(fetchSpy.mock.calls[0]?.[0])).toBe("https://api.openai.com/v1/chat/completions");
  });

  it("reports a bad AI answer as 502", async () => {
    process.env.MOCK_MATCH_SCORER = "false";
    process.env.OPENAI_API_KEY = "sk-test";
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      Response.json({ choices: [{ message: { content: '{"score": "high"}' } }] }),
    );
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    const resumeId = await addResume("TypeScript");
    const response = await call("/api/match-score", {
      body: { resumeId, jobDescription: "Go" },
    });
    expect(response.status).toBe(502);
  });
});
