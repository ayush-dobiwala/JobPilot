// Reads plain text out of an uploaded resume file, so the match scorer can compare it to a job.
import { HTTPException } from "hono/http-exception";

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

// pdf-parse and mammoth are imported only when needed: importing them at startup can hang Bun.
async function readPdf(buffer: Buffer): Promise<string> {
  const { PDFParse } = await import("pdf-parse");
  const parser = new PDFParse({ data: buffer });
  try {
    return (await parser.getText()).text;
  } finally {
    await parser.destroy();
  }
}

async function readDocx(buffer: Buffer): Promise<string> {
  const mammoth = await import("mammoth");
  return (await mammoth.extractRawText({ buffer })).value;
}

function checkFile(file: File, name: string) {
  if (file.size === 0) {
    throw new HTTPException(400, { message: "Empty file" });
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new HTTPException(400, { message: "File too large (max 5 MB)" });
  }
  if (name.endsWith(".doc")) {
    throw new HTTPException(400, {
      message: "Old .doc format is not supported. Save as .docx or PDF and try again.",
    });
  }
  if (!name.endsWith(".pdf") && !name.endsWith(".docx")) {
    throw new HTTPException(400, { message: "Upload a PDF or Word file (.pdf, .docx)" });
  }
}

/** Returns the text of an uploaded PDF or .docx resume. Answers 400 if it can't be read. */
export async function extractResumeText(file: File): Promise<string> {
  const name = file.name.toLowerCase();
  checkFile(file, name);

  const buffer = Buffer.from(await file.arrayBuffer());
  let text: string;
  try {
    text = name.endsWith(".pdf") ? await readPdf(buffer) : await readDocx(buffer);
  } catch (error) {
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
