import { describe, expect, it } from "vitest";
import { addUser, call } from "./helpers.js";

describe("GET /api/me", () => {
  it("copies a new user's details from Clerk on first visit", async () => {
    const response = await call("/api/me", { user: "user_new" });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      id: "user_new",
      email: "user_new@example.com",
      name: "Test User",
      plan: "free",
    });
  });

  it("returns a user who already exists", async () => {
    await addUser("user_test", "pro");
    const response = await call("/api/me");
    expect(await response.json()).toMatchObject({ email: "user_test@example.com", plan: "pro" });
  });
});

describe("profile", () => {
  it("is empty until saved, then updates only the fields sent", async () => {
    await addUser();
    expect(await (await call("/api/profile")).json()).toBeNull();

    await call("/api/profile", { method: "PUT", body: { phone: "555", location: "Toronto" } });
    const response = await call("/api/profile", { method: "PUT", body: { location: null } });
    expect(await response.json()).toMatchObject({
      userId: "user_test",
      phone: "555",
      location: null,
    });
  });
});
