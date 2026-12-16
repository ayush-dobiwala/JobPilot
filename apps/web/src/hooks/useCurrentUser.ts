import { useAuth } from "@clerk/clerk-react";
import type { User } from "@jobpilot/shared-types";
import { useEffect } from "react";
import { create } from "zustand";
import { apiFetch } from "@/lib/api";

type Status = "idle" | "loading" | "ready" | "error";

interface CurrentUserState {
  user: User | null;
  status: Status;
  errorMessage: string | null;
  load: (getToken: () => Promise<string | null>) => Promise<void>;
}

// One shared copy, so the app shell, Dashboard and Billing make a single /api/me request between them.
const useCurrentUserStore = create<CurrentUserState>((set, get) => ({
  user: null,
  status: "idle",
  errorMessage: null,

  load: async (getToken) => {
    const { status } = get();
    if (status === "loading" || status === "ready") {
      return;
    }

    set({ status: "loading", errorMessage: null });
    try {
      const token = await getToken();
      if (!token) {
        set({ user: null, status: "error", errorMessage: "Not signed in" });
        return;
      }

      const response = await apiFetch("/api/me", token);
      if (!response.ok) {
        set({ user: null, status: "error", errorMessage: `API error ${response.status}` });
        return;
      }

      const user = (await response.json()) as User;
      set({ user, status: "ready" });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not reach the API";
      set({ user: null, status: "error", errorMessage: message });
    }
  },
}));

/** The signed-in user's JobPilot account (name, email, plan), loaded once from the API. */
export function useCurrentUser() {
  const { getToken, isLoaded, isSignedIn } = useAuth();
  const user = useCurrentUserStore((state) => state.user);
  const status = useCurrentUserStore((state) => state.status);
  const errorMessage = useCurrentUserStore((state) => state.errorMessage);
  const load = useCurrentUserStore((state) => state.load);

  useEffect(() => {
    if (!isLoaded || !isSignedIn) {
      return;
    }
    void load(getToken);
  }, [getToken, isLoaded, isSignedIn, load]);

  return { user, status, errorMessage };
}
