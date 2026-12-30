import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requirePlayer } from "@/auth/server";
import { getRuntime } from "@/services/runtime";
import { WORLD_PATH, worldClientEnabled } from "@/ui/world/config";
import { GameStage } from "@/ui/world/game-stage";
import { worldLevel } from "@/world/levels";
import { toWorldSnapshot } from "@/world/snapshot";
import { loadPlayerView } from "../../../play/data";

export const metadata: Metadata = { title: "The dungeon" };
export const dynamic = "force-dynamic";

type SearchParams = Promise<{ level?: string }>;

/**
 * The 3D game (DEC-026), full screen, so it sits outside the /play layout. It opens the player's
 * current level, or the one asked for. Levels without a 3D room are played on their page.
 */
export default async function WorldPage({ searchParams }: { searchParams: SearchParams }) {
  const player = await requirePlayer();
  if (!worldClientEnabled(process.env)) redirect("/play");
  const view = await loadPlayerView(player.playerId);
  const asked = (await searchParams).level;
  const place = worldLevel(typeof asked === "string" ? asked : (view.resumeLevelId ?? ""));
  if (!place) redirect("/play");
  // Keep the level in the address: beating it moves the resume level on, and the refresh after
  // the last answer must not end the game before the player reaches the gate.
  if (asked !== place.levelId) redirect(`${WORLD_PATH}?level=${encodeURIComponent(place.levelId)}`);
  const room = await getRuntime().game.levelRoom(player.playerId, place.levelId);
  if (room.status !== "ok") redirect("/play");
  const next = view.levels.find((l) => l.number === room.level.number + 1);

  return (
    <GameStage
      snapshot={toWorldSnapshot(view)}
      place={place}
      level={room.level}
      progress={room.challenges}
      xp={{ total: view.totalXp, level: room.xp.earned, levelMax: room.xp.available }}
      next={next && { number: next.number, title: next.title, levelId: next.levelId }}
    />
  );
}
