import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requirePlayer } from "@/auth/server";
import { Icon } from "@/ui/art/icons";
import { MAP_PATH, worldClientEnabled } from "@/ui/world/config";
import { WorldClient } from "@/ui/world/world-client";
import { toWorldSnapshot } from "@/world/snapshot";
import { loadPlayerView } from "../data";

export const metadata: Metadata = { title: "3D world" };

/** The optional Unity world (DEC-023). The 2D map stays the default way to play. */
export default async function WorldPage() {
  const player = await requirePlayer();
  if (!worldClientEnabled(process.env)) redirect(MAP_PATH);
  const view = await loadPlayerView(player.playerId);
  return (
    <div className="stack-l">
      <header className="stack-s">
        <p className="eyebrow">{view.pathTitle}</p>
        <h1>The 3D world</h1>
        <p className="muted">
          An optional preview. Lessons and challenges open as normal pages, and every room is also
          on the 2D map.
        </p>
        {/* A plain link: loading a new document restores the normal security policy. */}
        <a className="btn" href={MAP_PATH}>
          <Icon name="map" size={18} /> Use the 2D map instead
        </a>
      </header>
      <WorldClient snapshot={toWorldSnapshot(view)} />
    </div>
  );
}
