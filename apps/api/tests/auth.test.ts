import { describe, expect, it } from "vitest";
import { call } from "./helpers.js";

describe("login check", () => {
  it("serves /health without a token", async () => {
    const response = await call("/health", { user: null });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok" });
  });

  it("rejects /api calls without a token", async () => {
    const response = await call("/api/applications", { user: null });
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "Missing token" });
  });

  it("lets a logged-in user through", async () => {
    const response = await call("/api/applications");
    expect(response.status).toBe(200);
  });
});
