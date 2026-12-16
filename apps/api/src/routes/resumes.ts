// Saved resumes: paste text or upload a PDF/Word file, rename, pick a primary one, delete.
import { and, desc, eq } from "drizzle-orm";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import { db } from "../db/client.js";
import { resumes } from "../db/schema.js";
import { readJson, type AppEnv } from "../http.js";

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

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

/** Pulls plain text out of an uploaded PDF or .docx file. */
async function extractText(file: File): Promise<string> {
  if (file.size === 0) throw new HTTPException(400, { message: "Empty file" });
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new HTTPException(400, { message: "File too large (max 5 MB)" });
  }

  const name = file.name.toLowerCase();
  const buffer = Buffer.from(await file.arrayBuffer());
  let text: string;
  try {
    // Loaded only when needed: importing these at startup can hang Bun.
    if (name.endsWith(".pdf")) {
      const { PDFParse } = await import("pdf-parse");
      const parser = new PDFParse({ data: buffer });
      try {
        text = (await parser.getText()).text;
      } finally {
        await parser.destroy();
      }
    } else if (name.endsWith(".docx")) {
      const mammoth = await import("mammoth");
      text = (await mammoth.extractRawText({ buffer })).value;
    } else if (name.endsWith(".doc")) {
      throw new HTTPException(400, {
        message: "Old .doc format is not supported. Save as .docx or PDF and try again.",
      });
    } else {
      throw new HTTPException(400, { message: "Upload a PDF or Word file (.pdf, .docx)" });
    }
  } catch (error) {
    if (error instanceof HTTPException) throw error;
    const message = error instanceof Error ? error.message : "Failed to parse resume";
    throw new HTTPException(400, { message });
  }

  if (!text.trim()) {
    throw new HTTPException(400, {
      message:
        "Could not read text from that file (common with scanned/image PDFs). Export a text PDF, or paste the resume text instead.",
    });
  }
  return text.trim();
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
    return c.json({ error: "file is required (PDF or Word .docx)" }, 400);
  }

  const parsedText = await extractText(file);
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
    return c.json({ error: "Resume not found" }, 404);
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
    return c.json({ error: "Resume not found" }, 404);
  }
  return c.json({ ok: true });
});
