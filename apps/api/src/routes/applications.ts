// The job board: list, add, edit and delete applications, plus each one's history.
import { and, count, desc, eq, ilike, or } from "drizzle-orm";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import { db } from "../db/client.js";
import { applicationEvents, applications, applicationStatusEnum, users } from "../db/schema.js";
import { parse, readJson, type AppEnv } from "../http.js";

const status = z.enum(applicationStatusEnum.enumValues);
const requiredText = (field: string) =>
  z
    .string({ error: `${field} is required` })
    .trim()
    .min(1, `${field} is required`);
const optionalText = z.string().nullable().optional();

const listQuery = z.object({
  page: z.coerce.number().int().min(1).catch(1),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .catch(20)
    .transform((size) => Math.min(size, 100)),
  status: status.optional(),
  search: z.string().trim().optional(),
});

const createBody = z.object({
  company: requiredText("company"),
  roleTitle: requiredText("roleTitle"),
  jobUrl: z.string().optional(),
  status: status.optional(),
  notes: z.string().optional(),
  salaryRange: z.string().optional(),
});

const updateBody = z
  .object({
    company: requiredText("company").optional(),
    roleTitle: requiredText("roleTitle").optional(),
    jobUrl: optionalText,
    status: status.optional(),
    notes: optionalText,
    salaryRange: optionalText,
    appliedAt: z.coerce.date().nullable().optional(),
    matchScore: z.number().int().min(0).max(100).nullable().optional(),
  })
  .refine((body) => Object.keys(body).length > 0, "At least one field is required");

async function findOwnApplication(userId: string, id: string) {
  const [row] = await db
    .select()
    .from(applications)
    .where(and(eq(applications.id, id), eq(applications.userId, userId)));
  if (!row) {
    throw new HTTPException(404, { message: "Application not found" });
  }
  return row;
}

export const applicationRoutes = new Hono<AppEnv>();

applicationRoutes.get("/", async (c) => {
  const query = parse(listQuery, c.req.query());
  const term = query.search ? `%${query.search}%` : undefined;
  const where = and(
    eq(applications.userId, c.get("userId")),
    query.status ? eq(applications.status, query.status) : undefined,
    term ? or(ilike(applications.company, term), ilike(applications.roleTitle, term)) : undefined,
  );

  const [rows, [total]] = await Promise.all([
    db
      .select()
      .from(applications)
      .where(where)
      .orderBy(desc(applications.createdAt))
      .limit(query.pageSize)
      .offset((query.page - 1) * query.pageSize),
    db.select({ value: count() }).from(applications).where(where),
  ]);

  return c.json({
    data: rows,
    page: query.page,
    pageSize: query.pageSize,
    total: total?.value ?? 0,
  });
});

applicationRoutes.post("/", async (c) => {
  const body = await readJson(c, createBody);
  const userId = c.get("userId");

  const [user] = await db.select({ id: users.id }).from(users).where(eq(users.id, userId));
  if (!user) {
    throw new HTTPException(409, { message: "User is not provisioned" });
  }

  const [row] = await db
    .insert(applications)
    .values({ ...body, userId, appliedAt: body.status === "applied" ? new Date() : null })
    .returning();
  return c.json(row, 201);
});

applicationRoutes.patch("/:id", async (c) => {
  const body = await readJson(c, updateBody);
  const userId = c.get("userId");
  const existing = await findOwnApplication(userId, c.req.param("id"));

  // Moving a card to "Applied" stamps today's date, unless a date was already set or sent.
  let appliedAt = existing.appliedAt;
  if (body.appliedAt !== undefined) {
    appliedAt = body.appliedAt;
  } else if (body.status === "applied" && !existing.appliedAt) {
    appliedAt = new Date();
  }

  const [row] = await db
    .update(applications)
    .set({ ...body, appliedAt })
    .where(eq(applications.id, existing.id))
    .returning();

  if (body.status && body.status !== existing.status) {
    await db.insert(applicationEvents).values({
      applicationId: existing.id,
      eventType: "status_change",
      payload: { from: existing.status, to: body.status },
    });
  }

  return c.json(row);
});

applicationRoutes.delete("/:id", async (c) => {
  const existing = await findOwnApplication(c.get("userId"), c.req.param("id"));
  await db.delete(applications).where(eq(applications.id, existing.id));
  return c.body(null, 204);
});

applicationRoutes.get("/:id/events", async (c) => {
  const existing = await findOwnApplication(c.get("userId"), c.req.param("id"));
  const events = await db
    .select()
    .from(applicationEvents)
    .where(eq(applicationEvents.applicationId, existing.id))
    .orderBy(desc(applicationEvents.createdAt));
  return c.json({ data: events });
});
