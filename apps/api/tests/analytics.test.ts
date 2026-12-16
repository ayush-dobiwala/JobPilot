import { describe, expect, it } from "vitest";
import { applicationEvents, applications } from "../src/db/schema.js";
import { addUser, call, db } from "./helpers.js";

const day = 86_400_000;
const daysAgo = (n: number) => new Date(Date.now() - n * day);

/** Saves an application and, optionally, the date it moved to a new column. */
async function addApplication(options: {
  status: "wishlist" | "applied" | "interview" | "offer" | "rejected";
  createdAt: Date;
  appliedAt?: Date;
  movedTo?: { status: string; at: Date };
}) {
  const [app] = await db
    .insert(applications)
    .values({
      userId: "user_test",
      company: "Acme",
      roleTitle: "Engineer",
      status: options.status,
      createdAt: options.createdAt,
      appliedAt: options.appliedAt ?? null,
    })
    .returning();
  if (options.movedTo) {
    await db.insert(applicationEvents).values({
      applicationId: app!.id,
      eventType: "status_change",
      payload: { from: "applied", to: options.movedTo.status },
      createdAt: options.movedTo.at,
    });
  }
}

describe("analytics", () => {
  it("measures average days from applying to the first answer", async () => {
    await addUser();
    // Saved 30 days ago, applied 10 days ago, interview invite 4 days ago: 6 days.
    await addApplication({
      status: "interview",
      createdAt: daysAgo(30),
      appliedAt: daysAgo(10),
      movedTo: { status: "interview", at: daysAgo(4) },
    });
    // Applied 5 days ago, rejected 3 days ago: 2 days.
    await addApplication({
      status: "rejected",
      createdAt: daysAgo(5),
      appliedAt: daysAgo(5),
      movedTo: { status: "rejected", at: daysAgo(3) },
    });
    // No answer yet: not counted.
    await addApplication({ status: "applied", createdAt: daysAgo(2), appliedAt: daysAgo(2) });

    const response = await call("/api/analytics/summary");
    const summary = (await response.json()) as Record<string, number | null>;
    expect(summary.averageDaysToResponse).toBe(4); // (6 + 2) / 2
    expect(summary.responseRate).toBe(66.7); // 2 answers out of 3 applied
  });

  it("has no average before any company answers", async () => {
    await addUser();
    await addApplication({ status: "applied", createdAt: daysAgo(1), appliedAt: daysAgo(1) });
    const summary = (await (await call("/api/analytics/summary")).json()) as {
      averageDaysToResponse: number | null;
      applicationsThisWeek: number;
    };
    expect(summary.averageDaysToResponse).toBeNull();
  });

  it("counts applications per column for the funnel", async () => {
    await addUser();
    await addApplication({ status: "wishlist", createdAt: daysAgo(1) });
    await addApplication({ status: "wishlist", createdAt: daysAgo(1) });
    await addApplication({ status: "offer", createdAt: daysAgo(1) });

    const response = await call("/api/analytics/funnel");
    expect(await response.json()).toEqual({
      wishlist: 2,
      applied: 0,
      interview: 0,
      offer: 1,
      rejected: 0,
    });
  });
});
