/**
 * World snapshot: the only player state the Unity world client ever receives
 * (docs/UNITY_WORLD_ARCHITECTURE.md §3 and §4).
 *
 * Built field-by-field (a whitelist, like src/learning/projection.ts), so answers, hints,
 * explanations, XP or player identity can never leak because a field was added to the view.
 */
import type { PlayerGameView } from "@/services/game-service";

/** Version of the bridge contract. Unity and the page refuse to talk across versions. */
export const BRIDGE_VERSION = 0;

export interface WorldSnapshotLevel {
  id: string;
  number: number;
  /** The zone's theme key (src/world/catalog.ts), which picks its look in the world. */
  zoneKey: string;
  status: PlayerGameView["levels"][number]["status"];
  mastered: boolean;
}

/**
 * `resumeLevelId` and `lastCheckpoint` are "" when there is none: Unity's JsonUtility cannot
 * represent a null string, so the contract uses the empty string on both sides.
 */
export interface WorldSnapshot {
  bridgeVersion: typeof BRIDGE_VERSION;
  resumeLevelId: string;
  lastCheckpoint: string;
  /** In level order: Unity uses the last one when there is no level to resume. */
  levels: WorldSnapshotLevel[];
}

export function toWorldSnapshot(view: PlayerGameView): WorldSnapshot {
  const themeKeys = new Map(view.zones.map((z) => [z.id, z.themeKey]));
  return {
    bridgeVersion: BRIDGE_VERSION,
    resumeLevelId: view.resumeLevelId ?? "",
    lastCheckpoint: view.lastCheckpoint ?? "",
    levels: [...view.levels]
      .sort((a, b) => a.number - b.number)
      .map((l) => ({
        id: l.levelId,
        number: l.number,
        zoneKey: themeKeys.get(l.zone) ?? "",
        status: l.status,
        mastered: l.mastered,
      })),
  };
}
