// Saved resumes: paste text or upload a PDF/Word file, rename, pick a primary one, delete.
import { and, desc, eq } from "drizzle-orm";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import { db } from "../db/client.js";
import { resumes } from "../db/schema.js";
import { readJson, type AppEnv } from "../http.js";
import { extractResumeText } from "../resumeText.js";

const createBody = z.object({
  parsedText: z.string({ error: "parsedText is required" }).trim().min(1, "parsedText is required"),
  label: z.string().optional(),
  isPrimary: z.boolean().optional(),
});

const updateBody = z
  .object({ label: z.string().optional(), isPrimary: z.boolean().optional() })
  .refine((body) => Object.keys(body).length > 0, "label or isPrimary is required");

function cleanLabel(label: string | undefined, fallback: string): string {
  return label?.trim().slice(0, 120) || fallback;
}

/** Only one resume can be primary, so clear the flag on the others first. */
async function clearPrimary(userId: string) {
  await db.update(resumes).set({ isPrimary: false }).where(eq(resumes.userId, userId));
}

async function saveResume(
  userId: string,
  resume: {
    id: string;
    parsedText: string;
    label: string;
    isPrimary: boolean;
    storagePath: string;
  },
) {
  if (resume.isPrimary) {
    await clearPrimary(userId);
  }
  const [row] = await db
    .insert(resumes)
    .values({ ...resume, userId })
    .returning();
  return row;
}

export const resumeRoutes = new Hono<AppEnv>();

resumeRoutes.get("/", async (c) => {
  const rows = await db
    .select()
    .from(resumes)
    .where(eq(resumes.userId, c.get("userId")))
    .orderBy(desc(resumes.isPrimary), desc(resumes.uploadedAt));
  return c.json({ data: rows });
});

resumeRoutes.post("/", async (c) => {
  const body = await readJson(c, createBody);
  const id = crypto.randomUUID();
  const resume = await saveResume(c.get("userId"), {
    id,
    parsedText: body.parsedText,
    label: cleanLabel(body.label, "My resume"),
    isPrimary: body.isPrimary ?? false,
    storagePath: `inline/${id}`,
  });
  return c.json(resume, 201);
});

resumeRoutes.post("/upload", async (c) => {
  const form = await c.req.formData().catch(() => {
    throw new HTTPException(400, { message: "Expected multipart form upload" });
  });
  const file = form.get("file");
  if (!(file instanceof File)) {
    throw new HTTPException(400, { message: "file is required (PDF or Word .docx)" });
  }

  const parsedText = await extractResumeText(file);
  const userId = c.get("userId");
  const id = crypto.randomUUID();
  const fileName = file.name || "resume.pdf";
  const label = form.get("label");
  const safeName = fileName.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 120);

  const resume = await saveResume(userId, {
    id,
    parsedText,
    label: cleanLabel(
      typeof label === "string" ? label : undefined,
      fileName.replace(/\.[^.]+$/, "") || "Uploaded resume",
    ),
    isPrimary: ["true", "1"].includes(String(form.get("isPrimary"))),
    storagePath: `upload/${userId}/${id}-${safeName}`,
  });
  return c.json(resume, 201);
});

resumeRoutes.patch("/:id", async (c) => {
  const body = await readJson(c, updateBody);
  const userId = c.get("userId");
  const id = c.req.param("id");
  const own = and(eq(resumes.id, id), eq(resumes.userId, userId));

  const [existing] = await db.select().from(resumes).where(own);
  if (!existing) {
    throw new HTTPException(404, { message: "Resume not found" });
  }
  if (body.isPrimary) {
    await clearPrimary(userId);
  }
  const [row] = await db
    .update(resumes)
    .set({
      ...(body.label !== undefined && { label: cleanLabel(body.label, existing.label) }),
      ...(body.isPrimary !== undefined && { isPrimary: body.isPrimary }),
    })
    .where(own)
    .returning();
  return c.json(row);
});

// Past match scores keep their row; the database sets their resume_id to null.
resumeRoutes.delete("/:id", async (c) => {
  const deleted = await db
    .delete(resumes)
    .where(and(eq(resumes.id, c.req.param("id")), eq(resumes.userId, c.get("userId"))))
    .returning({ id: resumes.id });
  if (deleted.length === 0) {
    throw new HTTPException(404, { message: "Resume not found" });
  }
  return c.json({ ok: true });
});
