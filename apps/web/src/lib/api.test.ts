import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, apiRequest, getApiBaseUrl } from "@/lib/api";

describe("getApiBaseUrl", () => {
  it("uses the Vite proxy in development", () => {
    expect(getApiBaseUrl()).toBe("");
  });
});

describe("apiRequest", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("sends the token and a JSON body, and returns the JSON reply", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ id: "a1" }));

    const reply = await apiRequest<{ id: string }>("/api/applications", "tok_1", {
      method: "POST",
      body: { company: "Acme" },
    });

    expect(reply).toEqual({ id: "a1" });
    const [url, init] = fetchSpy.mock.calls[0]!;
    const headers = new Headers(init?.headers);
    expect(url).toBe("/api/applications");
    expect(init?.method).toBe("POST");
    expect(init?.body).toBe('{"company":"Acme"}');
    expect(headers.get("Authorization")).toBe("Bearer tok_1");
    expect(headers.get("Content-Type")).toBe("application/json");
  });

  it("throws the server's error message with the status code", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      Response.json({ error: "Free tier match score limit reached" }, { status: 402 }),
    );

    const request = apiRequest("/api/match-score", "tok_1", { method: "POST", body: {} });

    await expect(request).rejects.toEqual(new ApiError("Free tier match score limit reached", 402));
    await expect(request).rejects.toHaveProperty("status", 402);
  });
});
