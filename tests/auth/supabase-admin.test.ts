import { afterEach, describe, expect, it, vi } from "vitest";
import { deleteSupabaseUser } from "@/auth/supabase-admin";

const config = { url: "https://project.supabase.co", secretKey: "sb_secret_test" };
const USER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const answer = (status: number, body: object) =>
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json(body, { status })),
  );

afterEach(() => vi.unstubAllGlobals());

describe("deleting a Supabase user", () => {
  it("succeeds when the user is deleted or already gone", async () => {
    answer(200, { id: USER });
    await expect(deleteSupabaseUser(config, USER)).resolves.toBeUndefined();
    answer(404, { code: 404, error_code: "user_not_found", msg: "User not found" });
    await expect(deleteSupabaseUser(config, USER)).resolves.toBeUndefined();
  });

  it("does not take another 404 (a wrong URL) for a deleted user", async () => {
    answer(404, { code: 404, error_code: "not_found", msg: "no such route" });
    await expect(deleteSupabaseUser(config, USER)).rejects.toMatchObject({ refused: true });
  });

  it("tells a refusal from an unknown outcome", async () => {
    answer(401, { code: 401, error_code: "not_admin", msg: "no" });
    await expect(deleteSupabaseUser(config, USER)).rejects.toMatchObject({ refused: true });
    answer(503, { msg: "down" });
    await expect(deleteSupabaseUser(config, USER)).rejects.toMatchObject({ refused: false });
  });

  it("gives up when Supabase does not answer", async () => {
    vi.stubGlobal(
      "fetch",
      (_: unknown, init: RequestInit) =>
        new Promise((_resolve, reject) =>
          init.signal!.addEventListener("abort", () => reject(init.signal!.reason)),
        ),
    );
    await expect(deleteSupabaseUser(config, USER, 30)).rejects.toMatchObject({ refused: false });
  });
});
