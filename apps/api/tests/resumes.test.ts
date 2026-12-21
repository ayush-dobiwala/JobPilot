import { beforeEach, describe, expect, it } from "vitest";
import { addUser, call } from "./helpers.js";

type Resume = { id: string; label: string; isPrimary: boolean; parsedText: string };

// A tiny PDF whose text layer says "Hello Resume Candidate".
const PDF = `%PDF-1.1
1 0 obj<< /Type /Catalog /Pages 2 0 R >>endobj
2 0 obj<< /Type /Pages /Kids [3 0 R] /Count 1 >>endobj
3 0 obj<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources<< /Font<< /F1 5 0 R >> >> >>endobj
4 0 obj<< /Length 55 >>stream
BT /F1 24 Tf 100 700 Td (Hello Resume Candidate) Tj ET
endstream
endobj
5 0 obj<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>endobj
xref
0 6
0000000000 65535 f
0000000009 00000 n
0000000058 00000 n
0000000115 00000 n
0000000266 00000 n
0000000371 00000 n
trailer<< /Size 6 /Root 1 0 R >>
startxref
444
%%EOF`;

async function list() {
  return ((await (await call("/api/resumes")).json()) as { data: Resume[] }).data;
}

describe("resumes", () => {
  beforeEach(() => addUser());

  it("saves pasted text and keeps only one primary resume", async () => {
    await call("/api/resumes", {
      body: { parsedText: "First", label: "Backend", isPrimary: true },
    });
    await call("/api/resumes", {
      body: { parsedText: "Second", label: "Frontend", isPrimary: true },
    });

    const resumes = await list();
    expect(resumes.map((r) => [r.label, r.isPrimary])).toEqual([
      ["Frontend", true],
      ["Backend", false],
    ]);
  });

  it("reads text from an uploaded PDF", async () => {
    const form = new FormData();
    form.append("file", new File([PDF], "my-resume.pdf", { type: "application/pdf" }));
    form.append("label", "Frontend — React");

    const response = await call("/api/resumes/upload", { body: form });
    expect(response.status).toBe(201);
    const resume = (await response.json()) as Resume & { storagePath: string };
    expect(resume.label).toBe("Frontend — React");
    expect(resume.parsedText).toContain("Hello Resume Candidate");
    expect(resume.storagePath).toMatch(/^upload\/user_test\/.+-my-resume\.pdf$/);
  });

  it("rejects uploads that are missing or not PDF/Word", async () => {
    const noFile = await call("/api/resumes/upload", { body: new FormData() });
    expect(noFile.status).toBe(400);

    const form = new FormData();
    form.append("file", new File(["hello"], "notes.txt"));
    const wrongType = await call("/api/resumes/upload", { body: form });
    expect(wrongType.status).toBe(400);
    expect(await wrongType.json()).toEqual({ error: "Upload a PDF or Word file (.pdf, .docx)" });
  });

  it("renames and deletes", async () => {
    const created = (await (
      await call("/api/resumes", { body: { parsedText: "Body", label: "Old" } })
    ).json()) as Resume;

    const renamed = await call(`/api/resumes/${created.id}`, {
      method: "PATCH",
      body: { label: "DevOps — cloud" },
    });
    expect(((await renamed.json()) as Resume).label).toBe("DevOps — cloud");

    const deleted = await call(`/api/resumes/${created.id}`, { method: "DELETE" });
    expect(await deleted.json()).toEqual({ ok: true });
    expect(await list()).toEqual([]);
  });

  it("does not let another user delete my resume", async () => {
    const created = (await (
      await call("/api/resumes", { body: { parsedText: "Body" } })
    ).json()) as Resume;
    const response = await call(`/api/resumes/${created.id}`, { method: "DELETE", user: "user_b" });
    expect(response.status).toBe(404);
  });
});
