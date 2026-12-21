import { beforeEach, describe, expect, it, vi } from "vitest";
import { addUser, call } from "./helpers.js";

/** Pretends to be the worker answering POST /scrape. */
function workerReplies(body: unknown, status = 200) {
  return vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json(body, { status }));
}

describe("add from job link", () => {
  beforeEach(() => addUser());

  it("saves the job the worker read to the Wishlist", async () => {
    const fetchSpy = workerReplies({
      jobs: [{ title: "Engineer", company: "Acme", url: "/jobs/1", description: "Build" }],
      logs: [],
    });

    const response = await call("/api/automation/wishlist", {
      body: { url: "https://acme.example/careers" },
    });
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({
      company: "Acme",
      roleTitle: "Engineer",
      jobUrl: "https://acme.example/jobs/1",
    });
    expect(String(fetchSpy.mock.calls[0]?.[0])).toBe("http://localhost:8000/scrape");

    const board = await call("/api/applications");
    const { data } = (await board.json()) as { data: { status: string; source: string }[] };
    expect(data[0]).toMatchObject({ status: "wishlist", source: "automation" });
  });

  it("needs an http(s) link", async () => {
    const response = await call("/api/automation/wishlist", { body: { url: "acme.example" } });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: "url: Job URL must start with http:// or https://",
    });
  });

  it("reports worker problems as 502", async () => {
    workerReplies({ detail: "boom" }, 500);
    const failed = await call("/api/automation/wishlist", { body: { url: "https://a.example" } });
    expect(failed.status).toBe(502);

    workerReplies({ jobs: [], logs: [] });
    const empty = await call("/api/automation/wishlist", { body: { url: "https://a.example" } });
    expect(await empty.json()).toEqual({ error: "No job details found on that page" });
  });
});
