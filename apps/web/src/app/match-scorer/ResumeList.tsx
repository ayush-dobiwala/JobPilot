import type { Resume } from "@jobpilot/shared-types";
import { Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

interface ResumeListProps {
  resumes: Resume[];
  selectedId: string;
  onSelect: (id: string) => void;
  renameResume: (id: string, label: string) => Promise<Resume>;
  removeResume: (id: string) => Promise<void>;
}

/** The saved resumes: pick one to score with, rename it, or delete it. */
export function ResumeList({
  resumes,
  selectedId,
  onSelect,
  renameResume,
  removeResume,
}: ResumeListProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editLabel, setEditLabel] = useState("");

  function startRename(resume: Resume) {
    setEditingId(resume.id);
    setEditLabel(resume.label);
  }

  async function handleRename(id: string) {
    if (editLabel.trim() === "") {
      return;
    }
    await renameResume(id, editLabel.trim());
    setEditingId(null);
  }

  async function handleDelete(resume: Resume) {
    const ok = window.confirm(
      `Delete “${resume.label}”? You won’t be able to use it for match scores anymore.`,
    );
    if (!ok) {
      return;
    }
    try {
      await removeResume(resume.id);
    } catch {
      // The hook sets the error message.
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Your resume library</CardTitle>
        <CardDescription>
          Select which version to score against the job below. Rename or delete anytime.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {resumes.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No resumes yet — add one above so you can match it to jobs.
          </p>
        ) : null}

        {resumes.map((resume) => {
          const selected = resume.id === selectedId;
          return (
            <div
              key={resume.id}
              className={`rounded-xl border p-4 transition-colors ${
                selected
                  ? "border-primary bg-primary/5"
                  : "border-border bg-card/60 hover:border-primary/40"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <button
                  type="button"
                  className="min-w-0 flex-1 text-left"
                  onClick={() => onSelect(resume.id)}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium text-foreground">{resume.label}</p>
                    {resume.isPrimary ? (
                      <Badge className="border-primary/30 bg-primary/10 text-primary">
                        Default
                      </Badge>
                    ) : null}
                    {selected ? (
                      <Badge className="border-border bg-secondary text-muted-foreground">
                        Selected for scoring
                      </Badge>
                    ) : null}
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Saved {new Date(resume.uploadedAt).toLocaleDateString()}
                    {resume.storagePath.includes("upload/") ? " · from file" : " · from text"}
                  </p>
                </button>
                <div className="flex gap-1">
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label="Rename resume"
                    onClick={() => startRename(resume)}
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label="Delete resume"
                    onClick={() => void handleDelete(resume)}
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              </div>

              {editingId === resume.id ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  <Input
                    value={editLabel}
                    onChange={(e) => setEditLabel(e.target.value)}
                    className="max-w-sm"
                  />
                  <Button size="sm" onClick={() => void handleRename(resume.id)}>
                    Save name
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setEditingId(null)}>
                    Cancel
                  </Button>
                </div>
              ) : null}
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
