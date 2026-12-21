// The one way the web app talks to the JobPilot API.
const TIMEOUT_MS = 12_000;

export function getApiBaseUrl(): string {
  // In development Vite forwards /api to the local API, so the path alone is enough.
  if (import.meta.env.DEV) {
    return "";
  }
  return import.meta.env.VITE_API_URL ?? "";
}

/** An error the API answered with. `status` lets pages react to codes like 402. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function readErrorMessage(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { error?: string };
    if (body.error) {
      return body.error;
    }
  } catch {
    // The body wasn't JSON; fall back to the status below.
  }
  return response.statusText || `Request failed (${response.status})`;
}

interface RequestOptions {
  method?: string;
  /** A plain object is sent as JSON; FormData is sent as a file upload. */
  body?: unknown;
}

/**
 * Calls the API with the user's Clerk token and returns the JSON reply.
 * Throws ApiError with the server's message, or a timeout message after 12 seconds.
 */
export async function apiRequest<T>(
  path: string,
  token: string | null,
  options: RequestOptions = {},
): Promise<T> {
  const headers = new Headers();
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  const init: RequestInit = {
    method: options.method ?? "GET",
    headers,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  };

  if (options.body instanceof FormData) {
    // The browser sets the multipart Content-Type itself.
    init.body = options.body;
  } else if (options.body !== undefined) {
    headers.set("Content-Type", "application/json");
    init.body = JSON.stringify(options.body);
  }

  let response: Response;
  try {
    response = await fetch(`${getApiBaseUrl()}${path}`, init);
  } catch (error) {
    if (error instanceof DOMException && error.name === "TimeoutError") {
      throw new Error("API timed out. The server may be waking up — try again.");
    }
    throw error;
  }

  if (!response.ok) {
    throw new ApiError(await readErrorMessage(response), response.status);
  }
  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

/** Wakes the free-tier API host, which sleeps when idle, before the user needs it. */
export function warmApi(): void {
  void fetch(`${getApiBaseUrl()}/health`, {
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  }).catch(() => undefined);
}
