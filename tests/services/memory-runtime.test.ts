/** `npm run play:local` keeps players in memory, and a production server must refuse that. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { InMemoryPlayerAccounts } from "@/services/memory-runtime";
import { getRuntime } from "@/services/runtime";

const shared = globalThis as { __codeDungeonRuntime?: unknown };
afterEach(() => {
  vi.unstubAllEnvs();
  delete shared.__codeDungeonRuntime;
});

describe("in-memory runtime", () => {
  it("is refused in production", () => {
    vi.stubEnv("PLAYER_STORE", "memory");
    vi.stubEnv("NODE_ENV", "production");
    expect(() => getRuntime()).toThrow(/production refuses it/);
  });

  it("judges answers with the real rules and keeps players apart", async () => {
    vi.stubEnv("PLAYER_STORE", "memory");
    vi.stubEnv("CONTENT_RELEASE", "development");
    const { game } = getRuntime();
    const answer = (submissionId: string, output: string) =>
      game.submit("a", {
        submissionId,
        levelId: "py.L001",
        challengeId: "py.L001.c1",
        answer: { output },
      });
    expect((await answer("memory-0001", "Door open")).learning).toMatchObject({ correct: false });
    expect((await answer("memory-0002", "Torch lit\nDoor open")).learning).toMatchObject({
      correct: true,
    });
    expect((await game.getView("a")).totalXp).toBeGreaterThan(0);
    expect((await game.getView("b")).totalXp).toBe(0);
  });

  it("creates, finds, renames and deletes accounts like the database", async () => {
    const accounts = new InMemoryPlayerAccounts();
    const identity = { provider: "dev", subject: "one" };
    const ageCheck = { policy: "13+", at: new Date() };
    expect(await accounts.create({ handle: "Morwen", identity })).toMatchObject({ ok: false });
    const made = await accounts.create({ handle: "Morwen", identity, ageCheck });
    if (!made.ok) throw new Error(made.reason);
    const { playerId } = made.profile;
    expect(await accounts.create({ handle: "morwen" })).toMatchObject({ ok: false });
    expect(await accounts.playerIdForIdentity("dev", "one")).toBe(playerId);
    expect(await accounts.update(playerId, { visible: false })).toMatchObject({
      ok: true,
      profile: { handle: "Morwen", visible: false },
    });
    expect(await accounts.deleteAccount(playerId)).toBe(true);
    expect(await accounts.get(playerId)).toBeUndefined();
  });
});
