/**
 * One run of the Unity world: from download, through the `WorldReady` handshake, to shutdown.
 * Kept free of React and of Unity's loader so the bridge rules can be tested on their own.
 */
import {
  decideEntry,
  MISMATCH_CODES,
  parseWorldEvent,
  WORLD_BRIDGE_OBJECT,
  WORLD_EVENT,
} from "@/world/bridge";
import type { StartLevelMessage } from "@/world/levels";
import type { WorldSnapshot, WorldSnapshotLevel } from "@/world/snapshot";
import type { UnityInstance } from "./unity-loader";

/** Give up after this long without any download progress or a finished handshake. */
export const WORLD_STALL_MS = 60_000;

export type WorldFailure = "unsupported" | "load" | "timeout" | "contract" | "crashed";

export type WorldStatus =
  | { kind: "loading"; progress: number }
  | { kind: "running" }
  | { kind: "failed"; reason: WorldFailure };

export interface WorldSessionOptions {
  snapshot: WorldSnapshot;
  /** The level to play. Read once, when the world is ready. */
  level(): StartLevelMessage;
  reducedMotion: boolean;
  /** Where Unity's events arrive: `window`. */
  events: EventTarget;
  /** Whether this document can run the world. "reload" means a reload is already under way. */
  support(): "ok" | "reload" | "unsupported";
  createInstance(
    onProgress: (progress: number) => void,
    onError: (message: string) => void,
  ): Promise<UnityInstance>;
  onStatus(status: WorldStatus): void;
  onEnter(href: string): void;
  onLocked(level: WorldSnapshotLevel): void;
  /** The player used a rune stone, faced a monster or walked through the last gate. */
  onRune(index: number): void;
  onMonster(challengeId: string): void;
  onGate(levelId: string): void;
}

export interface WorldSession {
  update(snapshot: WorldSnapshot): void;
  setReducedMotion(reduced: boolean): void;
  /** Shows what the server decided about an answer. Never call it for an unknown outcome. */
  playOutcome(challengeId: string, outcome: "hit" | "miss"): void;
  /** Gives the controls back to the player. */
  closePanel(): void;
  dispose(): void;
}

export function startWorldSession(options: WorldSessionOptions): WorldSession {
  const { events, onStatus } = options;
  let { snapshot, reducedMotion } = options;
  let instance: UnityInstance | undefined;
  let ready = false;
  let over = false;
  let stall: ReturnType<typeof setTimeout> | undefined;

  function waitForProgress() {
    clearTimeout(stall);
    stall = setTimeout(() => fail("timeout", "no progress"), WORLD_STALL_MS);
  }

  function end() {
    over = true;
    clearTimeout(stall);
    events.removeEventListener(WORLD_EVENT, onEvent);
    void instance?.Quit().catch(() => {});
    instance = undefined;
  }

  function fail(reason: WorldFailure, detail: unknown) {
    if (over) return;
    console.warn(`[code-dungeon] world stopped (${reason}):`, detail);
    end();
    onStatus({ kind: "failed", reason });
  }

  function send(
    method: "ApplySnapshot" | "SetReducedMotion" | "StartLevel" | "PlayOutcome" | "ClosePanel",
    payload: object,
  ) {
    // Nothing is sent before a valid WorldReady.
    if (!instance || !ready || over) return;
    try {
      instance.SendMessage(WORLD_BRIDGE_OBJECT, method, JSON.stringify(payload));
    } catch (error) {
      fail("crashed", error);
    }
  }

  /** WorldReady can arrive before Unity's own promise settles, so wait for both. */
  function greet() {
    if (!instance || !ready || over) return;
    clearTimeout(stall);
    // Motion first, so the first snapshot is already presented the right way.
    send("SetReducedMotion", { reduced: reducedMotion });
    send("ApplySnapshot", snapshot);
    send("StartLevel", options.level());
    // Unity answers a message it refuses straight away, which ends the session.
    if (!over) onStatus({ kind: "running" });
  }

  function onEvent(event: Event) {
    const message = parseWorldEvent((event as CustomEvent<unknown>).detail);
    if (!message) {
      // Before the handshake this is another bridge version; afterwards, ignore the message.
      if (!ready) fail("contract", "unrecognised message");
      else console.warn("[code-dungeon] ignored an unrecognised world message");
      return;
    }
    if (message.event === "WorldReady") {
      ready = true;
      greet();
    } else if (message.event === "WorldError") {
      const { code } = message.payload;
      fail(MISMATCH_CODES.has(code) ? "contract" : "crashed", code);
    } else if (message.event === "RequestEnterLevel" && ready) {
      const entry = decideEntry(snapshot, message.payload.levelId);
      if (entry.kind === "enter") options.onEnter(entry.href);
      else if (entry.kind === "locked") options.onLocked(entry.level);
      else console.warn("[code-dungeon] the world asked for a level that is not on this path");
    } else if (message.event === "RuneTouched" && ready) options.onRune(message.payload.index);
    else if (message.event === "MonsterEngaged" && ready)
      options.onMonster(message.payload.challengeId);
    else if (message.event === "GateReached" && ready) options.onGate(message.payload.levelId);
    // InteractionShown is cosmetic: nothing to do yet.
  }

  async function run() {
    // React's strict mode mounts, unmounts and mounts again: yield first, so the discarded
    // mount is disposed before it downloads or starts anything.
    await Promise.resolve();
    if (over) return;
    const support = options.support();
    if (support === "reload") return;
    if (support === "unsupported") return fail("unsupported", "this browser can't run it");
    events.addEventListener(WORLD_EVENT, onEvent);
    waitForProgress();
    try {
      const created = await options.createInstance(
        (progress) => {
          if (over || ready) return;
          waitForProgress();
          onStatus({ kind: "loading", progress });
        },
        (message) => fail(ready ? "crashed" : "load", message),
      );
      if (over) {
        void created.Quit().catch(() => {});
        return;
      }
      instance = created;
      greet();
    } catch (error) {
      fail("load", error);
    }
  }
  void run();

  return {
    update(next) {
      if (next === snapshot) return;
      snapshot = next;
      send("ApplySnapshot", snapshot);
    },
    setReducedMotion(reduced) {
      reducedMotion = reduced;
      send("SetReducedMotion", { reduced });
    },
    playOutcome(challengeId, outcome) {
      send("PlayOutcome", { challengeId, outcome });
    },
    closePanel() {
      send("ClosePanel", {});
    },
    dispose() {
      if (!over) end();
    },
  };
}
