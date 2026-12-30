/**
 * The page's half of the Unity bridge, contract v1 (docs/UNITY_WORLD_ARCHITECTURE.md §4).
 *
 * Everything Unity sends is untrusted input: it is parsed with strict schemas, and unknown
 * events, fields and versions are refused. Unity can only ask; the server still decides.
 */
import { z } from "zod";
import { BRIDGE_VERSION, type WorldSnapshot, type WorldSnapshotLevel } from "./snapshot";

// In a browser, Zod tests for eval support when a schema is built. The page's
// Content-Security-Policy refuses that and logs a violation, so turn the test off there.
if (typeof window !== "undefined") z.config({ jitless: true });

/** The DOM event Unity's jslib dispatches on `window`; `detail` is a JSON string. */
export const WORLD_EVENT = "codedungeon:world";

/** The Unity GameObject that receives the page's messages. */
export const WORLD_BRIDGE_OBJECT = "WorldBridge";

const id = z.string().min(1).max(200);

const worldEventSchema = z.discriminatedUnion("event", [
  z.strictObject({
    event: z.literal("WorldReady"),
    payload: z.strictObject({ bridgeVersion: z.literal(BRIDGE_VERSION) }),
  }),
  z.strictObject({
    event: z.literal("RequestEnterLevel"),
    payload: z.strictObject({ levelId: id }),
  }),
  z.strictObject({
    event: z.literal("RuneTouched"),
    payload: z.strictObject({ index: z.number().int().min(0).max(9) }),
  }),
  z.strictObject({
    event: z.literal("MonsterEngaged"),
    payload: z.strictObject({ challengeId: id }),
  }),
  z.strictObject({ event: z.literal("GateReached"), payload: z.strictObject({ levelId: id }) }),
  z.strictObject({ event: z.literal("InteractionShown"), payload: z.strictObject({ id }) }),
  z.strictObject({ event: z.literal("WorldError"), payload: z.strictObject({ code: id }) }),
]);

export type WorldEvent = z.infer<typeof worldEventSchema>;

/** The event in a `codedungeon:world` detail, or null when it breaks the contract. */
export function parseWorldEvent(detail: unknown): WorldEvent | null {
  if (typeof detail !== "string") return null;
  let data: unknown;
  try {
    data = JSON.parse(detail);
  } catch {
    return null;
  }
  const result = worldEventSchema.safeParse(data);
  return result.success ? result.data : null;
}

/** Codes Unity sends when it refuses one of the page's messages (WorldBridge.cs). */
export const MISMATCH_CODES: ReadonlySet<string> = new Set([
  "bad_snapshot",
  "version_mismatch",
  "bad_reduced_motion",
  "bad_level",
  "bad_outcome",
]);

export type EntryDecision =
  | { kind: "enter"; href: string }
  | { kind: "locked"; level: WorldSnapshotLevel }
  | { kind: "unknown" };

/**
 * What to do when the world asks to enter a level. This only picks the right message; the
 * level page checks the lock again on the server, as it does for a typed address.
 */
export function decideEntry(snapshot: WorldSnapshot, levelId: string): EntryDecision {
  const level = snapshot.levels.find((l) => l.id === levelId);
  if (!level) return { kind: "unknown" };
  if (level.status === "locked") return { kind: "locked", level };
  return { kind: "enter", href: `/play/level/${encodeURIComponent(level.id)}` };
}
