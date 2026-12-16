import { useAuth } from "@clerk/clerk-react";
import type { MatchScoreResponse, MatchScoreUsageResponse, Resume } from "@jobpilot/shared-types";
import { useCallback, useEffect, useState } from "react";
import { ApiError, apiRequest } from "@/lib/api";

function getUsage(token: string | null) {
  return apiRequest<MatchScoreUsageResponse>("/api/match-score/usage", token);
}

function uploadForm(file: File, label: string, isPrimary: boolean): FormData {
  const form = new FormData();
  form.append("file", file);
  if (label.trim()) {
    form.append("label", label.trim());
  }
  form.append("isPrimary", isPrimary ? "true" : "false");
  return form;
}

export function useMatchScorer() {
  const { getToken, isLoaded, isSignedIn } = useAuth();
  const [resumes, setResumes] = useState<Resume[]>([]);
  const [usage, setUsage] = useState<MatchScoreUsageResponse | null>(null);
  const [result, setResult] = useState<MatchScoreResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!isLoaded || !isSignedIn) return;
    const token = await getToken();
    const [resumeList, usageRow] = await Promise.all([
      apiRequest<{ data: Resume[] }>("/api/resumes", token),
      getUsage(token),
    ]);
    setResumes(resumeList.data);
    setUsage(usageRow);
  }, [getToken, isLoaded, isSignedIn]);

  useEffect(() => {
    void refresh().catch(() => {
      setError("Failed to load match scorer data");
    });
  }, [refresh]);

  const saveResume = useCallback(
    async (parsedText: string, label: string) => {
      try {
        const token = await getToken();
        const created = await apiRequest<Resume>("/api/resumes", token, {
          method: "POST",
          // The first resume a user saves becomes their primary one.
          body: { parsedText, label, isPrimary: resumes.length === 0 },
        });
        setResumes((prev) => [created, ...prev.filter((row) => row.id !== created.id)]);
        setError(null);
        return created;
      } catch (err) {
        const message = err instanceof Error ? err.message : "Could not save resume";
        setError(message);
        throw err;
      }
    },
    [getToken, resumes.length],
  );

  const uploadResume = useCallback(
    async (file: File, label: string) => {
      try {
        const token = await getToken();
        const created = await apiRequest<Resume>("/api/resumes/upload", token, {
          method: "POST",
          body: uploadForm(file, label, resumes.length === 0),
        });
        setResumes((prev) => [created, ...prev.filter((row) => row.id !== created.id)]);
        setError(null);
        return created;
      } catch (err) {
        const message = err instanceof Error ? err.message : "Could not upload resume";
        setError(message);
        throw err;
      }
    },
    [getToken, resumes.length],
  );

  const renameResume = useCallback(
    async (id: string, label: string) => {
      try {
        const token = await getToken();
        const updated = await apiRequest<Resume>(`/api/resumes/${id}`, token, {
          method: "PATCH",
          body: { label },
        });
        setResumes((prev) => prev.map((row) => (row.id === id ? updated : row)));
        setError(null);
        return updated;
      } catch (err) {
        const message = err instanceof Error ? err.message : "Could not rename resume";
        setError(message);
        throw err;
      }
    },
    [getToken],
  );

  const removeResume = useCallback(
    async (id: string) => {
      const token = await getToken();
      try {
        await apiRequest(`/api/resumes/${id}`, token, { method: "DELETE" });
        setResumes((prev) => prev.filter((row) => row.id !== id));
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not delete resume");
        throw err;
      }
    },
    [getToken],
  );

  const analyze = useCallback(
    async (resumeId: string, jobDescription: string) => {
      setLoading(true);
      setError(null);
      setResult(null);
      try {
        const token = await getToken();
        const score = await apiRequest<MatchScoreResponse>("/api/match-score", token, {
          method: "POST",
          body: { resumeId, jobDescription },
        });
        setResult(score);
        setUsage(await getUsage(token));
      } catch (err) {
        if (err instanceof ApiError && err.status === 402) {
          setError("Free tier limit reached (5 scans/month). Upgrade to Pro for unlimited scans.");
        } else {
          setError(err instanceof Error ? err.message : "Match score failed");
        }
      } finally {
        setLoading(false);
      }
    },
    [getToken],
  );

  return {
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
    refresh,
  };
}
