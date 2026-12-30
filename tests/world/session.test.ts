/** The handshake, failures and shutdown of one world run, with a stand-in for Unity. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startWorldSession, WORLD_STALL_MS, type WorldSessionOptions } from "@/ui/world/session";
import type { UnityInstance } from "@/ui/world/unity-loader";
import type { WorldSnapshot } from "@/world/snapshot";

const level = { zoneKey: "ember-hall", mastered: false };
const snapshot: WorldSnapshot = {
  bridgeVersion: 1,
  resumeLevelId: "L1",
  lastCheckpoint: "",
  levels: [
    { ...level, id: "L1", number: 1, status: "available" },
    { ...level, id: "L2", number: 2, status: "locked" },
  ],
};

const start = { levelId: "L1", monsters: [{ challengeId: "L1.c1", beaten: false }] };

function setup(overrides: Partial<WorldSessionOptions> = {}) {
  const events = new EventTarget();
  const unity = {
    SendMessage: vi.fn<UnityInstance["SendMessage"]>(),
    Quit: vi.fn(() => Promise.resolve()),
  };
  let started!: (instance: UnityInstance) => void;
  const instance = new Promise<UnityInstance>((resolve) => (started = resolve));
  const createInstance = vi.fn<WorldSessionOptions["createInstance"]>(() => instance);
  const onStatus = vi.fn<WorldSessionOptions["onStatus"]>();
  const onEnter = vi.fn<WorldSessionOptions["onEnter"]>();
  const onLocked = vi.fn<WorldSessionOptions["onLocked"]>();
  const onRune = vi.fn<WorldSessionOptions["onRune"]>();
  const onMonster = vi.fn<WorldSessionOptions["onMonster"]>();
  const onGate = vi.fn<WorldSessionOptions["onGate"]>();
  const session = startWorldSession({
    snapshot,
    level: () => start,
    onRune,
    onMonster,
    onGate,
    reducedMotion: true,
    events,
    support: () => "ok",
    createInstance,
    onStatus,
    onEnter,
    onLocked,
    ...overrides,
  });
  return {
    session,
    unity,
    createInstance,
    onStatus,
    onEnter,
    onLocked,
    onRune,
    onMonster,
    onGate,
    start: async () => {
      started(unity);
      await settle();
    },
    say: (event: string, payload: unknown) =>
      events.dispatchEvent(
        new CustomEvent("codedungeon:world", { detail: JSON.stringify({ event, payload }) }),
      ),
  };
}

const settle = () => vi.advanceTimersByTimeAsync(0);
const failed = (reason: string) => ({ kind: "failed", reason });

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

async function running(overrides?: Partial<WorldSessionOptions>) {
  const world = setup(overrides);
  await settle();
  await world.start();
  world.say("WorldReady", { bridgeVersion: 1 });
  return world;
}

describe("world session", () => {
  it("sends motion and the snapshot only after WorldReady", async () => {
    const world = setup();
    await settle();
    await world.start();
    world.session.setReducedMotion(true);
    expect(world.unity.SendMessage).not.toHaveBeenCalled();
    world.say("WorldReady", { bridgeVersion: 1 });
    expect(world.unity.SendMessage.mock.calls).toEqual([
      ["WorldBridge", "SetReducedMotion", '{"reduced":true}'],
      ["WorldBridge", "ApplySnapshot", JSON.stringify(snapshot)],
      ["WorldBridge", "StartLevel", JSON.stringify(start)],
    ]);
    expect(world.onStatus).toHaveBeenLastCalledWith({ kind: "running" });
  });

  it("waits for Unity's promise when WorldReady comes first", async () => {
    const world = setup();
    await settle();
    world.say("WorldReady", { bridgeVersion: 1 });
    expect(world.onStatus).not.toHaveBeenCalled();
    await world.start();
    expect(world.unity.SendMessage).toHaveBeenCalledTimes(3);
  });

  it("sends a new snapshot and motion changes while running", async () => {
    const world = await running();
    world.unity.SendMessage.mockClear();
    const next = { ...snapshot, resumeLevelId: "L2" };
    world.session.update(next);
    world.session.update(next);
    world.session.setReducedMotion(false);
    expect(world.unity.SendMessage.mock.calls).toEqual([
      ["WorldBridge", "ApplySnapshot", JSON.stringify(next)],
      ["WorldBridge", "SetReducedMotion", '{"reduced":false}'],
    ]);
  });

  it("opens open levels, explains locked ones and ignores unknown ones", async () => {
    const world = await running();
    world.say("RequestEnterLevel", { levelId: "nope" });
    world.say("RequestEnterLevel", { levelId: "L2" });
    expect(world.onEnter).not.toHaveBeenCalled();
    expect(world.onLocked).toHaveBeenCalledExactlyOnceWith(snapshot.levels[1]);
    world.say("RequestEnterLevel", { levelId: "L1" });
    expect(world.onEnter).toHaveBeenCalledExactlyOnceWith("/play/level/L1");
  });

  it("opens panels when Unity asks, and passes outcomes back", async () => {
    const world = await running();
    world.say("RuneTouched", { index: 1 });
    world.say("MonsterEngaged", { challengeId: "L1.c1" });
    world.say("GateReached", { levelId: "L1" });
    expect(world.onRune).toHaveBeenCalledExactlyOnceWith(1);
    expect(world.onMonster).toHaveBeenCalledExactlyOnceWith("L1.c1");
    expect(world.onGate).toHaveBeenCalledExactlyOnceWith("L1");
    world.unity.SendMessage.mockClear();
    world.session.playOutcome("L1.c1", "miss");
    world.session.closePanel();
    expect(world.unity.SendMessage.mock.calls).toEqual([
      ["WorldBridge", "PlayOutcome", '{"challengeId":"L1.c1","outcome":"miss"}'],
      ["WorldBridge", "ClosePanel", "{}"],
    ]);
  });

  it("ignores requests before the handshake", async () => {
    const world = setup();
    await settle();
    world.say("RequestEnterLevel", { levelId: "L1" });
    world.say("MonsterEngaged", { challengeId: "L1.c1" });
    expect(world.onEnter).not.toHaveBeenCalled();
    expect(world.onMonster).not.toHaveBeenCalled();
  });

  it("falls back on another bridge version and quits Unity", async () => {
    const world = setup();
    await settle();
    await world.start();
    world.say("WorldReady", { bridgeVersion: 0 });
    expect(world.onStatus).toHaveBeenLastCalledWith(failed("contract"));
    expect(world.unity.Quit).toHaveBeenCalledOnce();
    expect(world.unity.SendMessage).not.toHaveBeenCalled();
  });

  it("ignores a malformed message while running", async () => {
    const world = await running();
    world.say("AwardXp", { amount: 5 });
    expect(world.onStatus).toHaveBeenLastCalledWith({ kind: "running" });
  });

  it.each([
    ["bad_snapshot", "contract"],
    ["version_mismatch", "contract"],
    ["bad_reduced_motion", "contract"],
    ["bad_level", "contract"],
    ["bad_outcome", "contract"],
    ["something_else", "crashed"],
  ])("falls back on WorldError %s", async (code, reason) => {
    const world = await running();
    world.say("WorldError", { code });
    expect(world.onStatus).toHaveBeenLastCalledWith(failed(reason));
    expect(world.unity.Quit).toHaveBeenCalledOnce();
  });

  it("does not report running when Unity refuses the first snapshot", async () => {
    const world = setup();
    world.unity.SendMessage.mockImplementation((_object, method) => {
      if (method === "ApplySnapshot") world.say("WorldError", { code: "bad_snapshot" });
    });
    await settle();
    await world.start();
    world.say("WorldReady", { bridgeVersion: 1 });
    expect(world.onStatus.mock.calls).toEqual([[failed("contract")]]);
  });

  it("reports a failed download and errors Unity only shows in its banner", async () => {
    const rejected = setup({ createInstance: () => Promise.reject(new Error("404")) });
    await settle();
    expect(rejected.onStatus).toHaveBeenLastCalledWith(failed("load"));

    const banner = setup();
    await settle();
    banner.createInstance.mock.calls[0]![1]("Unable to parse the framework");
    expect(banner.onStatus).toHaveBeenLastCalledWith(failed("load"));
  });

  it("times out only when loading stalls", async () => {
    const world = setup();
    await settle();
    const progress = world.createInstance.mock.calls[0]![0];
    await vi.advanceTimersByTimeAsync(WORLD_STALL_MS - 1);
    progress(0.5);
    await vi.advanceTimersByTimeAsync(WORLD_STALL_MS - 1);
    expect(world.onStatus.mock.calls).toEqual([[{ kind: "loading", progress: 0.5 }]]);
    await vi.advanceTimersByTimeAsync(1);
    expect(world.onStatus).toHaveBeenLastCalledWith(failed("timeout"));
    // Unity finishing late is shut down, not shown.
    await world.start();
    expect(world.unity.Quit).toHaveBeenCalledOnce();
  });

  it("does not time out once running", async () => {
    const world = await running();
    await vi.advanceTimersByTimeAsync(WORLD_STALL_MS * 2);
    expect(world.onStatus).toHaveBeenLastCalledWith({ kind: "running" });
  });

  it("starts nothing when disposed at once, as React strict mode does", async () => {
    const world = setup();
    world.session.dispose();
    await settle();
    expect(world.createInstance).not.toHaveBeenCalled();
  });

  it("quits once on dispose and then stays silent", async () => {
    const world = await running();
    world.session.dispose();
    world.session.dispose();
    world.say("RequestEnterLevel", { levelId: "L1" });
    expect(world.unity.Quit).toHaveBeenCalledOnce();
    expect(world.onEnter).not.toHaveBeenCalled();
  });

  it("downloads nothing when the browser is unsupported or the page is reloading", async () => {
    const no = setup({ support: () => "unsupported" });
    const reload = setup({ support: () => "reload" });
    await settle();
    expect(no.createInstance).not.toHaveBeenCalled();
    expect(no.onStatus).toHaveBeenLastCalledWith(failed("unsupported"));
    expect(reload.createInstance).not.toHaveBeenCalled();
    expect(reload.onStatus).not.toHaveBeenCalled();
  });
});
