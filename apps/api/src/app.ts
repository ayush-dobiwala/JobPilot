// Puts the API together: one router per feature, all under /api.
import { Hono } from "hono";
import { cors } from "hono/cors";
import { HTTPException } from "hono/http-exception";
import { rateLimit, requireAuth, type AppEnv } from "./http.js";
import { analyticsRoutes } from "./routes/analytics.js";
import { applicationRoutes } from "./routes/applications.js";
import { billingRoutes } from "./routes/billing.js";
import { jobLinkRoutes } from "./routes/jobLink.js";
import { matchScoreRoutes } from "./routes/matchScore.js";
import { meRoutes } from "./routes/me.js";
import { profileRoutes } from "./routes/profile.js";
import { resumeRoutes } from "./routes/resumes.js";
import { webhookRoutes } from "./routes/webhooks.js";

export const app = new Hono<AppEnv>();

app.use("*", cors());
app.get("/health", (c) => c.json({ status: "ok" }));

// Webhooks are registered before the login check, so they answer without a token.
app.route("/api/webhooks", webhookRoutes);

app.use("/api/*", requireAuth, rateLimit);
app.route("/api/me", meRoutes);
app.route("/api/applications", applicationRoutes);
app.route("/api/automation", jobLinkRoutes); // POST /api/automation/wishlist
app.route("/api/resumes", resumeRoutes);
app.route("/api/match-score", matchScoreRoutes);
app.route("/api/analytics", analyticsRoutes);
app.route("/api/billing", billingRoutes);
app.route("/api/profile", profileRoutes);

// Routes throw HTTPException for expected problems (bad input, not found, ...).
app.onError((error, c) => {
  if (error instanceof HTTPException) {
    return c.json({ error: error.message }, error.status);
  }
  console.error(error);
  return c.json({ error: "Something went wrong" }, 500);
});
