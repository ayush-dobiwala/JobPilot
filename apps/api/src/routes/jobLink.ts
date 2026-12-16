// "Add from job link": the worker reads the job page, and we save it to the Wishlist column.
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import { db } from "../db/client.js";
import { applications } from "../db/schema.js";
import { readJson, type AppEnv } from "../http.js";

const requestBody = z.object({
  url: z
    .string({ error: "A job page URL is required" })
    .trim()
    .regex(/^https?:\/\//i, "Job URL must start with http:// or https://"),
});

const workerReply = z.object({
  jobs: z.array(
    z.object({
      title: z.string(),
      company: z.string(),
      url: z.string().nullish(),
      description: z.string().nullish(),
    }),
  ),
});

async function readJobPage(url: string) {
  const workerUrl = (process.env.WORKER_INTERNAL_URL ?? "http://localhost:8000").replace(/\/$/, "");
  try {
    const response = await fetch(`${workerUrl}/scrape`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ url }),
      signal: AbortSignal.timeout(45_000),
    });
    if (!response.ok) {
      throw new Error(`Could not read job page (${response.status})`);
    }
    return workerReply.parse(await response.json()).jobs[0];
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not read job page";
    throw new HTTPException(502, { message });
  }
}

export const jobLinkRoutes = new Hono<AppEnv>();

jobLinkRoutes.post("/wishlist", async (c) => {
  const { url } = await readJson(c, requestBody);
  const job = await readJobPage(url);
  if (!job) {
    throw new HTTPException(502, { message: "No job details found on that page" });
  }

  const [saved] = await db
    .insert(applications)
    .values({
      userId: c.get("userId"),
      company: job.company,
      roleTitle: job.title,
      // The worker may return a link relative to the page it read.
      jobUrl: job.url ? new URL(job.url, url).toString() : url,
      status: "wishlist",
      source: "automation",
      notes: job.description ?? null,
    })
    .returning({
      applicationId: applications.id,
      company: applications.company,
      roleTitle: applications.roleTitle,
      jobUrl: applications.jobUrl,
    });

  return c.json(saved, 201);
});
