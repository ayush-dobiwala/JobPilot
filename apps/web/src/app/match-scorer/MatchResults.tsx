import type { MatchScoreResponse, Resume } from "@jobpilot/shared-types";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

interface MatchResultsProps {
  loading: boolean;
  result: MatchScoreResponse | null;
  resume: Resume | null;
}

/** The score, missing keywords and suggested edits from the last match score. */
export function MatchResults({ loading, result, resume }: MatchResultsProps) {
  return (
    <Card className="h-fit xl:sticky xl:top-24">
      <CardHeader>
        <CardTitle>Results</CardTitle>
        <CardDescription>Score, missing keywords, and suggested edits.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {loading ? (
          <div className="space-y-3">
            <Skeleton className="mx-auto h-24 w-24 rounded-full" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-3/4" />
          </div>
        ) : null}

        {!loading && !result ? (
          <p className="text-sm text-muted-foreground">
            Pick a named resume, paste a job, and run a score to see fit.
          </p>
        ) : null}

        {result ? <ScoreDetails result={result} resume={resume} /> : null}
      </CardContent>
    </Card>
  );
}

function ScoreDetails({ result, resume }: { result: MatchScoreResponse; resume: Resume | null }) {
  return (
    <>
      {resume ? (
        <p className="rounded-lg bg-muted/50 px-3 py-2 text-sm text-muted-foreground">
          Scored with <span className="font-medium text-foreground">{resume.label}</span>
        </p>
      ) : null}

      <div className="flex flex-col items-center gap-2">
        <div className="flex h-28 w-28 items-center justify-center rounded-full border-4 border-primary/30 bg-primary/10">
          <span className="font-display text-3xl font-bold text-primary">{result.score}%</span>
        </div>
        <p className="text-sm text-muted-foreground">Overall match score</p>
      </div>

      <div className="space-y-2">
        <p className="text-sm font-medium">Missing keywords</p>
        <div className="flex flex-wrap gap-2">
          {result.missingKeywords.length === 0 ? (
            <span className="text-sm text-muted-foreground">None flagged — strong overlap.</span>
          ) : (
            result.missingKeywords.map((keyword) => (
              <Badge key={keyword} className="border-border bg-secondary text-foreground">
                {keyword}
              </Badge>
            ))
          )}
        </div>
      </div>

      <div className="space-y-2">
        <p className="text-sm font-medium">Suggested edits</p>
        <ul className="space-y-2 text-sm text-muted-foreground">
          {result.suggestions.map((suggestion) => (
            <li key={suggestion} className="rounded-md bg-secondary/60 px-3 py-2 text-foreground">
              {suggestion}
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
