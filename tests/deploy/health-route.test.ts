import { beforeEach, expect, it, vi } from "vitest";

const databaseReady = vi.fn<() => Promise<boolean>>();
vi.mock("@/db/client", () => ({ createSql: () => ({}) }));
vi.mock("@/db/health", () => ({ databaseReady }));
const { GET } = await import("@/app/api/health/route");

beforeEach(() => {
  databaseReady.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

it("answers 200 when the database is ready, uncached", async () => {
  databaseReady.mockResolvedValue(true);
  const res = await GET();
  expect(res.status).toBe(200);
  expect(res.headers.get("cache-control")).toBe("no-store");
  expect(await res.json()).toEqual({ status: "ok" });
});

it("answers 503 without details when a migration is missing or the database is down", async () => {
  databaseReady.mockResolvedValueOnce(false);
  expect((await GET()).status).toBe(503);
  databaseReady.mockRejectedValueOnce(new Error("connect ECONNREFUSED db.internal:5432"));
  const down = await GET();
  expect(down.status).toBe(503);
  expect(await down.text()).toBe('{"status":"unavailable"}');
  expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain("db.internal");
});

it("shares one query between requests that arrive together, then asks again", async () => {
  databaseReady.mockResolvedValue(true);
  await Promise.all([GET(), GET(), GET()]);
  expect(databaseReady).toHaveBeenCalledTimes(1);
  await GET();
  expect(databaseReady).toHaveBeenCalledTimes(2);
});
