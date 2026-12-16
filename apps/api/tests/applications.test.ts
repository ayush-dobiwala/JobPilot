import { beforeEach, describe, expect, it } from "vitest";
import { addUser, call } from "./helpers.js";

type Application = { id: string; company: string; status: string; appliedAt: string | null };

async function create(body: object, user = "user_test") {
  const response = await call("/api/applications", { body, user });
  expect(response.status).toBe(201);
  return (await response.json()) as Application;
}

describe("applications", () => {
  beforeEach(() => addUser());

  it("starts with an empty board", async () => {
    const response = await call("/api/applications");
    expect(await response.json()).toEqual({ data: [], page: 1, pageSize: 20, total: 0 });
  });

  it("creates, moves, records history, and deletes", async () => {
    const created = await create({ company: "  Acme ", roleTitle: "Engineer" });
    expect(created).toMatchObject({ company: "Acme", status: "wishlist", appliedAt: null });

    const moved = await call(`/api/applications/${created.id}`, {
      method: "PATCH",
      body: { status: "applied", notes: "Sent" },
    });
    const updated = (await moved.json()) as Application & { notes: string };
    expect(updated.status).toBe("applied");
    expect(updated.notes).toBe("Sent");
    expect(updated.appliedAt).not.toBeNull();

    const events = await call(`/api/applications/${created.id}/events`);
    const { data } = (await events.json()) as { data: { eventType: string; payload: object }[] };
    expect(data).toHaveLength(1);
    expect(data[0]).toMatchObject({
      eventType: "status_change",
      payload: { from: "wishlist", to: "applied" },
    });

    const deleted = await call(`/api/applications/${created.id}`, { method: "DELETE" });
    expect(deleted.status).toBe(204);
    expect((await call(`/api/applications/${created.id}/events`)).status).toBe(404);
  });

  it("stamps appliedAt when created straight into Applied", async () => {
    const created = await create({ company: "Acme", roleTitle: "Engineer", status: "applied" });
    expect(created.appliedAt).not.toBeNull();
  });

  it("searches by company or role and caps page size at 100", async () => {
    await create({ company: "Acme", roleTitle: "Engineer" });
    await create({ company: "Globex", roleTitle: "Designer" });

    const response = await call("/api/applications?search=design&pageSize=500");
    const body = (await response.json()) as { data: Application[]; pageSize: number };
    expect(body.data.map((app) => app.company)).toEqual(["Globex"]);
    expect(body.pageSize).toBe(100);
  });

  it("hides one user's applications from another", async () => {
    await addUser("user_b");
    const created = await create({ company: "Acme", roleTitle: "Engineer" });

    const other = await call(`/api/applications/${created.id}`, {
      method: "PATCH",
      body: { status: "rejected" },
      user: "user_b",
    });
    expect(other.status).toBe(404);
    const list = await call("/api/applications", { user: "user_b" });
    expect(((await list.json()) as { total: number }).total).toBe(0);
  });

  it("explains what is wrong with a bad request", async () => {
    const missing = await call("/api/applications", { body: { company: "Acme" } });
    expect(missing.status).toBe(400);
    expect(await missing.json()).toEqual({ error: "roleTitle: roleTitle is required" });

    const created = await create({ company: "Acme", roleTitle: "Engineer" });
    const empty = await call(`/api/applications/${created.id}`, { method: "PATCH", body: {} });
    expect(empty.status).toBe(400);
    expect(await empty.json()).toEqual({ error: "At least one field is required" });
  });

  it("refuses to create for a user who was never saved", async () => {
    const response = await call("/api/applications", {
      body: { company: "Acme", roleTitle: "Engineer" },
      user: "user_unknown",
    });
    expect(response.status).toBe(409);
  });
});
