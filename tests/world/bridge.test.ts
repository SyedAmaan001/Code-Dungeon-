/** Unity's messages are untrusted input: only the exact v0 contract is accepted. */
import { describe, expect, it } from "vitest";
import { decideEntry, parseWorldEvent } from "@/world/bridge";
import type { WorldSnapshot } from "@/world/snapshot";

const send = (event: string, payload: unknown, extra: object = {}) =>
  parseWorldEvent(JSON.stringify({ event, payload, ...extra }));

describe("world events", () => {
  it("accepts each event of the contract", () => {
    for (const [event, payload] of [
      ["WorldReady", { bridgeVersion: 0 }],
      ["RequestEnterLevel", { levelId: "py.L001" }],
      ["InteractionShown", { id: "gate" }],
      ["WorldError", { code: "bad_snapshot" }],
    ] as const)
      expect(send(event, payload)).toEqual({ event, payload });
  });

  it("refuses other versions, unknown events and unknown fields", () => {
    expect(send("WorldReady", { bridgeVersion: 1 })).toBeNull();
    expect(send("WorldReady", { bridgeVersion: "0" })).toBeNull();
    expect(send("WorldReady", {})).toBeNull();
    expect(send("AwardXp", { amount: 100 })).toBeNull();
    expect(send("RequestEnterLevel", { levelId: "py.L001", unlock: true })).toBeNull();
    expect(send("WorldReady", { bridgeVersion: 0 }, { playerId: "x" })).toBeNull();
  });

  it("refuses empty, oversized and wrongly typed ids", () => {
    expect(send("RequestEnterLevel", { levelId: "" })).toBeNull();
    expect(send("RequestEnterLevel", { levelId: 1 })).toBeNull();
    expect(send("RequestEnterLevel", { levelId: "x".repeat(201) })).toBeNull();
  });

  it("refuses anything that is not a JSON string", () => {
    for (const detail of [undefined, null, 7, { event: "WorldReady" }, "", "{", "null", "[]"])
      expect(parseWorldEvent(detail)).toBeNull();
  });
});

describe("entering a level", () => {
  const level = { number: 1, zoneKey: "ember-hall", mastered: false };
  const snapshot: WorldSnapshot = {
    bridgeVersion: 0,
    resumeLevelId: "a/b?c",
    lastCheckpoint: "",
    levels: [
      { ...level, id: "a/b?c", status: "available" },
      { ...level, id: "sealed", status: "locked" },
    ],
  };

  it("opens a level from the snapshot, with its id encoded", () => {
    expect(decideEntry(snapshot, "a/b?c")).toEqual({
      kind: "enter",
      href: "/play/level/a%2Fb%3Fc",
    });
  });

  it("explains a locked level and refuses one that is not in the snapshot", () => {
    expect(decideEntry(snapshot, "sealed")).toMatchObject({ kind: "locked" });
    expect(decideEntry(snapshot, "../../profile")).toEqual({ kind: "unknown" });
  });
});
