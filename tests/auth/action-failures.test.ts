/**
 * Onboarding, profile, deletion and sign-in-link actions when something is refused or down.
 * Uses the real next/navigation, so redirects are Next.js's own thrown errors.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { emailBucket } from "@/services/postgres-rate-limit";

const jar = {
  values: new Map<string, string>(),
  get: (name: string) => (jar.values.has(name) ? { value: jar.values.get(name)! } : undefined),
  getAll: () => [...jar.values].map(([name, value]) => ({ name, value })),
  set: (name: string, value: string) => void jar.values.set(name, value),
  delete: (name: string) => void jar.values.delete(name),
};
vi.mock("next/headers", () => ({ cookies: async () => jar }));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath }));

const SUPABASE = {
  AUTH_MODE: "supabase",
  NEXT_PUBLIC_SUPABASE_URL: "https://project.supabase.co",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
  SUPABASE_SECRET_KEY: "sb_secret_test",
  APP_URL: "https://codedungeon.example",
};
const PLAYER = { playerId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", handle: "Ana", visible: true };
const auth = { signOut: vi.fn(), signInWithOtp: vi.fn(), signInWithOAuth: vi.fn() };
const playerForAction = vi.fn();
let provider = "supabase";
vi.mock("@/auth/server", () => ({
  playerForAction,
  getIdentity: async () => ({
    status: "signed_in",
    identity: { provider, subject: "subject-1" },
    config: { mode: provider },
  }),
  supabaseServerClient: async () => ({ auth }),
}));
const deleteSupabaseUser = vi.fn();
vi.mock("@/auth/supabase-admin", async (original) => ({
  ...(await original<object>()),
  deleteSupabaseUser,
}));
const accounts = {
  create: vi.fn(),
  update: vi.fn(),
  playerIdForIdentity: vi.fn(),
  deleteAccount: vi.fn(),
};
const allow = vi.fn();
vi.mock("@/services/runtime", () => ({
  getRuntime: () => ({ accounts, accountLimiter: { allow } }),
}));

const { completeOnboarding, deleteAccount, updateProfile } = await import("@/app/actions/account");
const { SupabaseDeleteError } = await import("@/auth/supabase-admin");
const { sendMagicLink, signInWithProvider, signOut } = await import("@/app/actions/auth");

const idle = { status: "idle" } as const;
const form = (fields: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
};
const redirectsTo = (path: string) => ({
  digest: expect.stringMatching(
    new RegExp(`^NEXT_REDIRECT;\\w+;${path.replace(/[?/]/g, "\\$&")};`),
  ),
});
const young = () =>
  form({ handle: "Kid", birthMonth: "6", birthYear: String(new Date().getUTCFullYear() - 11) });
const adult = { handle: "Ana", birthMonth: "6", birthYear: "1990", visible: "on" };
const down = () =>
  Object.assign(new Error("connect to db.internal for ana@example.test"), {
    code: "CONNECT_TIMEOUT",
  });
const error = vi.spyOn(console, "error").mockImplementation(() => {});
const logged = () => JSON.stringify(error.mock.calls);

beforeEach(() => {
  vi.resetAllMocks();
  error.mockImplementation(() => {});
  vi.unstubAllEnvs();
  for (const [k, v] of Object.entries(SUPABASE)) vi.stubEnv(k, v);
  provider = "supabase";
  jar.values = new Map([
    ["sb-project-auth-token.0", "a"],
    ["sb-project-auth-token.1", "b"],
    ["theme", "onyx"],
  ]);
  allow.mockResolvedValue(true);
  auth.signOut.mockResolvedValue({ error: null });
  auth.signInWithOtp.mockResolvedValue({ error: null });
  playerForAction.mockResolvedValue(PLAYER);
});

describe("an under-13 answer", () => {
  it("deletes the sign-in and ends the session before saying nothing was saved", async () => {
    await expect(completeOnboarding(idle, young())).rejects.toMatchObject(
      redirectsTo("/onboarding/unavailable?removed=1"),
    );
    expect(deleteSupabaseUser).toHaveBeenCalledWith(expect.anything(), "subject-1");
    expect([...jar.values.keys()]).toEqual(["theme", "cd_age_gate"]);
    expect(accounts.create).not.toHaveBeenCalled();
  });

  it("also removes a new sign-in made while the age gate is closed", async () => {
    jar.set("cd_age_gate", "blocked");
    await expect(completeOnboarding(idle, form(adult))).rejects.toMatchObject(
      redirectsTo("/onboarding/unavailable?removed=1"),
    );
    expect(deleteSupabaseUser).toHaveBeenCalledTimes(1);
  });

  it("signs out without the claim when Supabase is down or no key is configured", async () => {
    deleteSupabaseUser.mockRejectedValueOnce(new SupabaseDeleteError(0));
    auth.signOut.mockRejectedValueOnce(new Error("network"));
    await expect(completeOnboarding(idle, young())).rejects.toMatchObject(
      redirectsTo("/onboarding/unavailable"),
    );
    expect([...jar.values.keys()]).toEqual(["theme", "cd_age_gate"]);
    vi.stubEnv("SUPABASE_SECRET_KEY", "");
    await expect(completeOnboarding(idle, young())).rejects.toMatchObject(
      redirectsTo("/onboarding/unavailable"),
    );
    expect(logged()).toContain("no_deletion_key");
    expect(logged()).not.toContain("subject-1");
  });

  it("never deletes the sign-in of an existing player", async () => {
    accounts.playerIdForIdentity.mockResolvedValue(PLAYER.playerId);
    await expect(completeOnboarding(idle, young())).rejects.toMatchObject(redirectsTo("/play"));
    // A player created by a parallel request after the first check.
    accounts.playerIdForIdentity.mockReset().mockResolvedValueOnce(undefined);
    accounts.playerIdForIdentity.mockResolvedValueOnce(PLAYER.playerId);
    await expect(completeOnboarding(idle, young())).rejects.toMatchObject(
      redirectsTo("/onboarding/unavailable"),
    );
    expect(deleteSupabaseUser).not.toHaveBeenCalled();
  });

  it("answers in place for a development identity, which has no provider record", async () => {
    provider = "dev";
    expect(await completeOnboarding(idle, young())).toEqual({ status: "too_young" });
    expect(deleteSupabaseUser).not.toHaveBeenCalled();
  });
});

describe("onboarding and profile", () => {
  it("send the entered values back after a taken name", async () => {
    accounts.create.mockResolvedValue({ ok: false, reason: "that name is already taken" });
    expect(await completeOnboarding(idle, form(adult))).toEqual({
      status: "error",
      message: "Choose another name: that name is already taken.",
      values: { ...adult, visible: true },
    });
  });

  it("refresh every /play page after a profile save, and only then", async () => {
    accounts.update.mockResolvedValueOnce({ ok: false, reason: "that name is already taken" });
    expect(await updateProfile(idle, form({ handle: "Bea" }))).toMatchObject({ status: "error" });
    expect(revalidatePath).not.toHaveBeenCalled();
    accounts.update.mockResolvedValueOnce({ ok: true, profile: PLAYER });
    expect(await updateProfile(idle, form({ handle: "Ana" }))).toEqual({ status: "saved" });
    expect(revalidatePath).toHaveBeenCalledWith("/play", "layout");
  });

  it("answer calmly when the database is down, logging no personal data", async () => {
    const calm = { status: "error", message: expect.stringContaining("our side") };
    accounts.playerIdForIdentity.mockRejectedValueOnce(down());
    expect(await completeOnboarding(idle, form(adult))).toMatchObject({
      ...calm,
      values: { handle: "Ana" },
    });
    accounts.create.mockRejectedValueOnce(down());
    expect(await completeOnboarding(idle, form(adult))).toMatchObject(calm);
    playerForAction.mockRejectedValueOnce(down());
    expect(await updateProfile(idle, form({ handle: "Ana" }))).toMatchObject(calm);
    playerForAction.mockRejectedValueOnce(down());
    expect(await deleteAccount(idle, form({}))).toMatchObject(calm);
    expect(logged()).toContain("CONNECT_TIMEOUT");
    expect(logged()).not.toMatch(/example\.test|db\.internal/);
  });

  it("still redirect", async () => {
    playerForAction.mockResolvedValue(null);
    await expect(updateProfile(idle, form({}))).rejects.toMatchObject(redirectsTo("/sign-in"));
    accounts.create.mockResolvedValue({ ok: true, profile: PLAYER });
    await expect(completeOnboarding(idle, form(adult))).rejects.toMatchObject(redirectsTo("/play"));
  });
});

describe("account deletion", () => {
  const confirm = () => form({ confirmHandle: "Ana", acknowledge: "on" });
  beforeEach(() => {
    accounts.deleteAccount.mockImplementation(
      async (_id: string, beforeCommit: (i: object) => Promise<void>) => {
        await beforeCommit({ provider: "supabase", subject: "subject-1" });
        return true;
      },
    );
  });

  it("logs only the player id when Supabase's answer is lost, and does not say nothing was deleted", async () => {
    deleteSupabaseUser.mockRejectedValueOnce(new SupabaseDeleteError(504));
    expect(await deleteAccount(idle, confirm())).toMatchObject({
      status: "error",
      message: expect.stringContaining("couldn't confirm"),
    });
    expect(logged()).toContain(PLAYER.playerId);
    expect(logged()).not.toMatch(/subject-1|Ana/);
  });

  it("says nothing was deleted when Supabase refuses", async () => {
    deleteSupabaseUser.mockRejectedValueOnce(new SupabaseDeleteError(401));
    expect(await deleteAccount(idle, confirm())).toMatchObject({
      message: expect.stringContaining("Nothing was deleted"),
    });
    expect(logged()).not.toContain(PLAYER.playerId);
  });

  it("treats a failed commit after the sign-in was deleted as unconfirmed", async () => {
    accounts.deleteAccount.mockImplementationOnce(
      async (_id: string, beforeCommit: (i: object) => Promise<void>) => {
        await beforeCommit({ provider: "supabase", subject: "subject-1" });
        throw down();
      },
    );
    expect(await deleteAccount(idle, confirm())).toMatchObject({
      message: expect.stringContaining("couldn't confirm"),
    });
    expect(logged()).toContain(PLAYER.playerId);
  });
});

describe("sign-in links", () => {
  const ask = (email = "Ana@Example.test") => sendMagicLink(idle, form({ email }));

  it("are limited per address, whatever its case, storing only a hash", async () => {
    expect(await ask()).toEqual({ status: "sent" });
    expect(allow).toHaveBeenCalledWith(emailBucket("ana@example.test"));
    expect(emailBucket("ana@example.test")).toMatch(/^identity:[0-9a-f]{64}:magic_link$/);
    allow.mockResolvedValueOnce(false);
    expect(await ask()).toMatchObject({ status: "error", message: /Too many sign-in links/ });
    expect(auth.signInWithOtp).toHaveBeenCalledTimes(1);
  });

  it("fail calmly when the limiter, the network or Supabase fails", async () => {
    const calm = { status: "error", message: expect.stringContaining("couldn't send") };
    allow.mockRejectedValueOnce(down());
    expect(await ask()).toMatchObject(calm);
    expect(auth.signInWithOtp).not.toHaveBeenCalled();
    auth.signInWithOtp.mockRejectedValueOnce(down());
    expect(await ask()).toMatchObject(calm);
    auth.signInWithOtp.mockResolvedValueOnce({ error: down() });
    expect(await ask()).toMatchObject(calm);
    expect(logged()).not.toMatch(/example\.test/i);
  });
});

it("sign-out clears the session cookies even when Supabase is unreachable", async () => {
  auth.signOut.mockRejectedValueOnce(new Error("network"));
  await expect(signOut()).rejects.toMatchObject(redirectsTo("/"));
  expect([...jar.values.keys()]).toEqual(["theme"]);
});

describe("sign-in methods", () => {
  const github = form({ provider: "github", next: "/play/map" });

  it("starts the chosen provider and comes back to this site only", async () => {
    auth.signInWithOAuth.mockResolvedValue({
      data: { url: "https://project.supabase.co/auth/v1/authorize?provider=github" },
      error: null,
    });
    await expect(signInWithProvider(github)).rejects.toMatchObject({
      digest: expect.stringContaining("https://project.supabase.co/auth/v1/authorize"),
    });
    expect(auth.signInWithOAuth).toHaveBeenCalledWith({
      provider: "github",
      options: { redirectTo: "https://codedungeon.example/auth/callback?next=%2Fplay%2Fmap" },
    });
  });

  it("refuses a provider that is unknown or switched off", async () => {
    for (const fields of [{ provider: "google" }, { provider: "gitlab" }, {}] as Record<
      string,
      string
    >[])
      await expect(signInWithProvider(form(fields))).rejects.toMatchObject(redirectsTo("/sign-in"));
    expect(auth.signInWithOAuth).not.toHaveBeenCalled();
  });

  it("says so when a provider cannot start", async () => {
    auth.signInWithOAuth.mockResolvedValue({ data: { url: null }, error: new Error("off") });
    await expect(signInWithProvider(github)).rejects.toMatchObject(
      redirectsTo("/sign-in?error=provider"),
    );
  });

  it("sends no email when email links are switched off", async () => {
    vi.stubEnv("AUTH_METHODS", "github");
    const result = await sendMagicLink(idle, form({ email: "ana@example.test" }));
    vi.stubEnv("AUTH_METHODS", "");
    expect(result).toMatchObject({ status: "error" });
    expect(auth.signInWithOtp).not.toHaveBeenCalled();
  });
});
