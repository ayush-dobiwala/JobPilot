import type { Resume } from "@jobpilot/shared-types";
import { FileUp } from "lucide-react";
import { useState, type ChangeEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

interface AddResumeCardProps {
  error: string | null;
  saveResume: (text: string, label: string) => Promise<Resume>;
  uploadResume: (file: File, label: string) => Promise<Resume>;
  onSaved: (resume: Resume) => void;
}

/** Form to save a new resume, from a PDF/Word file or pasted text. */
export function AddResumeCard({ error, saveResume, uploadResume, onSaved }: AddResumeCardProps) {
  const [label, setLabel] = useState("");
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  const canSave = label.trim() !== "" && (file !== null || text.trim() !== "");

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const chosen = event.target.files?.[0] ?? null;
    setFile(chosen);
    if (chosen && label.trim() === "") {
      setLabel(chosen.name.replace(/\.[^.]+$/, ""));
    }
    // Clear the input so choosing the same file again still fires onChange.
    event.target.value = "";
  }

  async function handleSave() {
    if (!canSave) {
      return;
    }
    setSaving(true);
    try {
      const created = file
        ? await uploadResume(file, label.trim())
        : await saveResume(text.trim(), label.trim());
      onSaved(created);
      setText("");
      setFile(null);
      setLabel("");
    } catch {
      // The hook sets the error message, which is shown under the button.
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Add a resume</CardTitle>
        <CardDescription>
          Give it a name you’ll recognize later, then upload a PDF/Word file or paste text.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="resume-label">Resume name</Label>
          <Input
            id="resume-label"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder='e.g. "Frontend — React roles" or "Data analyst"'
          />
          <p className="text-xs text-muted-foreground">
            Tip: include the kind of job this version is for, so it’s easy to choose later.
          </p>
        </div>

        <div className="space-y-2">
          <Label htmlFor="resume-file">Upload PDF or Word</Label>
          <div className="flex flex-wrap items-center gap-3">
            <label
              htmlFor="resume-file"
              className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-border bg-card px-3 py-2 text-sm font-medium text-foreground hover:bg-secondary"
            >
              <FileUp className="h-4 w-4 text-primary" />
              Choose file
            </label>
            <input
              id="resume-file"
              type="file"
              accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              className="sr-only"
              disabled={saving}
              onChange={handleFileChange}
            />
            <span className="text-xs text-muted-foreground">
              {file ? file.name : "PDF or .docx · max 5 MB (not old .doc)"}
            </span>
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="resume-text">Or paste text</Label>
          <Textarea
            id="resume-text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Paste resume text if you don’t have a file handy…"
            className="min-h-[100px]"
            disabled={file !== null}
          />
        </div>

        <Button type="button" disabled={saving || !canSave} onClick={() => void handleSave()}>
          {saving ? "Saving…" : "Save resume"}
        </Button>
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        <p className="text-xs text-muted-foreground">
          Choosing a file alone does not save it — click{" "}
          <span className="font-medium">Save resume</span> after the name and file (or pasted text)
          are set. Image-only PDFs won’t work; use a text PDF or paste the text instead.
        </p>
      </CardContent>
    </Card>
  );
}
