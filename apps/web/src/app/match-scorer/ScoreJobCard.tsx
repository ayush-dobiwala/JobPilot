import type { Resume } from "@jobpilot/shared-types";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

interface ScoreJobCardProps {
  resume: Resume | null;
  loading: boolean;
  error: string | null;
  onScore: (jobDescription: string) => void;
}

/** Paste a job description and score the selected resume against it. */
export function ScoreJobCard({ resume, loading, error, onScore }: ScoreJobCardProps) {
  const [jobDescription, setJobDescription] = useState("");
  const canScore = !loading && resume !== null && jobDescription.trim() !== "";

  return (
    <Card>
      <CardHeader>
        <CardTitle>Score a job</CardTitle>
        <CardDescription>
          {resume
            ? `Using “${resume.label}”. Paste the job description and run the score.`
            : "Save a resume first, then paste a job description."}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="jd">Job description</Label>
          <Textarea
            id="jd"
            value={jobDescription}
            onChange={(e) => setJobDescription(e.target.value)}
            placeholder="Paste the full job posting here…"
            className="min-h-[180px]"
          />
        </div>
        <Button type="button" disabled={!canScore} onClick={() => onScore(jobDescription.trim())}>
          {loading ? "Analyzing…" : "Run match score"}
        </Button>
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
      </CardContent>
    </Card>
  );
}
