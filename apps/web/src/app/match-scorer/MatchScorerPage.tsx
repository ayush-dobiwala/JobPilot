import { Sparkles } from "lucide-react";
import { useState } from "react";
import { AddResumeCard } from "@/app/match-scorer/AddResumeCard";
import { MatchResults } from "@/app/match-scorer/MatchResults";
import { ResumeList } from "@/app/match-scorer/ResumeList";
import { ScoreJobCard } from "@/app/match-scorer/ScoreJobCard";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useMatchScorer } from "@/hooks/useMatchScorer";

export function MatchScorerPage() {
  const {
    resumes,
    usage,
    result,
    loading,
    error,
    saveResume,
    uploadResume,
    renameResume,
    removeResume,
    analyze,
  } = useMatchScorer();
  const [selectedId, setSelectedId] = useState("");

  // If nothing is picked yet (or the picked resume was deleted), score with the first one.
  const selectedResume = resumes.find((row) => row.id === selectedId) ?? resumes[0] ?? null;

  const remainingLabel =
    usage?.limit === null
      ? "Unlimited scans (Pro)"
      : `${Math.max(0, (usage?.limit ?? 5) - (usage?.used ?? 0))} scans left this month`;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold">
            <Sparkles className="h-6 w-6 text-primary" />
            Match Scorer
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Save different versions of your resume with clear names (for example “Backend — APIs” or
            “DevOps — cloud”). When you score a job, pick the version that matches that role.
          </p>
        </div>
        {usage ? (
          <Badge className="w-fit border-border bg-secondary text-muted-foreground">
            {remainingLabel}
          </Badge>
        ) : (
          <Skeleton className="h-6 w-40" />
        )}
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.05fr_0.95fr]">
        <div className="space-y-6">
          <AddResumeCard
            error={error}
            saveResume={saveResume}
            uploadResume={uploadResume}
            onSaved={(resume) => setSelectedId(resume.id)}
          />
          <ResumeList
            resumes={resumes}
            selectedId={selectedResume?.id ?? ""}
            onSelect={setSelectedId}
            renameResume={renameResume}
            removeResume={removeResume}
          />
          <ScoreJobCard
            resume={selectedResume}
            loading={loading}
            error={error}
            onScore={(jobDescription) => {
              if (selectedResume) {
                void analyze(selectedResume.id, jobDescription);
              }
            }}
          />
        </div>
        <MatchResults loading={loading} result={result} resume={selectedResume} />
      </div>
    </div>
  );
}
