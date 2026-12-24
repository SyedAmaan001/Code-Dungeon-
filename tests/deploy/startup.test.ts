import { afterEach, describe, expect, it, vi } from "vitest";
import { assertDeployable, isRealDeployment } from "@/deploy/startup";
import { register } from "@/instrumentation";

/** What playwright.config.ts gives the production server it tests with the mocked Supabase. */
const E2E = {
  NODE_ENV: "production",
  APP_URL: "http://localhost:3101",
  AUTH_MODE: "supabase",
  NEXT_PUBLIC_SUPABASE_URL: "http://localhost:54400",
  CONTENT_RELEASE: "development",
};
const BROKEN = {
  NODE_ENV: "production",
  APP_URL: "https://staging.example.org",
  DATABASE_URL: "postgresql://u:hunter2@db.example.org/postgres?sslmode=require",
};

afterEach(() => vi.unstubAllEnvs());

describe("startup preflight", () => {
  it("applies to production servers only: not builds, development or local trials", () => {
    expect(isRealDeployment(BROKEN)).toBe(true);
    expect(isRealDeployment({ NODE_ENV: "production" })).toBe(true); // APP_URL forgotten
    expect(isRealDeployment({ ...E2E, VERCEL: "1" })).toBe(true);
    expect(isRealDeployment({ ...BROKEN, APP_URL: "http://localhost.evil.example" })).toBe(true);
    expect(isRealDeployment(E2E)).toBe(false);
    expect(isRealDeployment({ ...BROKEN, NODE_ENV: "development" })).toBe(false);
    expect(isRealDeployment({ ...BROKEN, NEXT_PHASE: "phase-production-build" })).toBe(false);
  });

  it("stops a misconfigured deployment, naming variables but no values", () => {
    let message = "";
    try {
      assertDeployable(BROKEN, () => {});
    } catch (err) {
      message = (err as Error).message;
    }
    expect(message).toContain("AUTH_MODE");
    expect(message).toContain("DATABASE_URL");
    expect(message).not.toContain("hunter2");
    expect(() => assertDeployable(E2E)).not.toThrow();
  });

  it("runs from the instrumentation hook in the Node.js runtime", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    for (const [name, value] of Object.entries(BROKEN)) vi.stubEnv(name, value);
    vi.stubEnv("NEXT_RUNTIME", "edge");
    await expect(register()).resolves.toBeUndefined();
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    await expect(register()).rejects.toThrow(/not configured for production/);
  });
});
