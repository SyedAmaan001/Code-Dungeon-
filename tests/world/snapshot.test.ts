/** The snapshot is the only player state Unity gets: a whitelist, with nothing to cheat with. */
import { describe, expect, it } from "vitest";
import { GameService, type PlayerGameView } from "@/services/game-service";
import { InMemoryGameStateStore } from "@/services/game-store";
import { LearningService } from "@/services/learning-service";
import { InMemoryProgressStore } from "@/services/progress-store";
import { toWorldSnapshot } from "@/world/snapshot";
import { loadOrThrow, VALID_SMALL } from "../support/packs";

const pack = loadOrThrow(VALID_SMALL);

async function playerView(): Promise<PlayerGameView> {
  const learning = new LearningService({ pack, store: new InMemoryProgressStore() });
  const game = new GameService({ pack, learning, store: new InMemoryGameStateStore() });
  return game.getView("player-secret-id");
}

describe("world snapshot", () => {
  it("has exactly the fields of the bridge contract", async () => {
    const snapshot = toWorldSnapshot(await playerView());
    expect(Object.keys(snapshot).sort()).toEqual([
      "bridgeVersion",
      "lastCheckpoint",
      "levels",
      "resumeLevelId",
    ]);
    expect(snapshot.bridgeVersion).toBe(0);
    expect(snapshot.levels.length).toBeGreaterThan(0);
    for (const level of snapshot.levels)
      expect(Object.keys(level).sort()).toEqual(["id", "mastered", "number", "status", "zoneKey"]);
  });

  it("carries level state and the zone's theme key, in level order", async () => {
    const view = await playerView();
    const snapshot = toWorldSnapshot({ ...view, levels: [...view.levels].reverse() });
    const numbers = snapshot.levels.map((l) => l.number);
    expect(numbers).toEqual([...numbers].sort((a, b) => a - b));
    const first = view.levels.find((l) => l.levelId === snapshot.levels[0]!.id)!;
    expect(snapshot.levels[0]).toEqual({
      id: first.levelId,
      number: first.number,
      zoneKey: view.zones.find((z) => z.id === first.zone)!.themeKey,
      status: "available",
      mastered: false,
    });
    expect(snapshot.resumeLevelId).toBe(first.levelId);
  });

  it('sends "" instead of null, which Unity cannot read', async () => {
    const view = await playerView();
    const snapshot = toWorldSnapshot({ ...view, resumeLevelId: null, lastCheckpoint: null });
    expect(snapshot.resumeLevelId).toBe("");
    expect(snapshot.lastCheckpoint).toBe("");
    expect(JSON.stringify(snapshot)).not.toContain("null");
  });

  it("drops anything added to the view later, and all content and identity", async () => {
    const view = await playerView();
    const extra = {
      playerId: "player-secret-id",
      handle: "SecretHandle",
      answers: ["SecretAnswer"],
      hints: ["SecretHint"],
      explanation: "SecretExplanation",
    };
    const leaky = {
      ...view,
      ...extra,
      levels: view.levels.map((l) => ({ ...l, ...extra })),
    } as PlayerGameView;
    const snapshot = toWorldSnapshot(leaky);
    expect(snapshot).toEqual(toWorldSnapshot(view));

    const json = JSON.stringify(snapshot);
    expect(json).not.toMatch(/secret/i);
    for (const level of pack.levels) {
      expect(json).not.toContain(level.title);
      for (const c of level.challenges) {
        expect(json).not.toContain(c.id);
        expect(json).not.toContain(c.explanation);
        for (const hint of c.hints) expect(json).not.toContain(hint);
      }
    }
  });
});
