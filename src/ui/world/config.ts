/** Where the optional Unity world lives, and whether it is switched on. */
export const WORLD_PATH = "/play/world";
export const MAP_PATH = "/play/map";

/** The world is drawn over this still while it loads, and it is the backdrop of the entry pages. */
export const WORLD_STILL = "/art/graveyard.webp";

/** Unity's Web build, copied here at deploy time (never committed). */
export const WORLD_BUILD = "/unity/world/Build/world";

/** Read on the server only. Anything but `WORLD_CLIENT=on` keeps the world off. */
export function worldClientEnabled(env: Record<string, string | undefined>): boolean {
  return env.WORLD_CLIENT === "on";
}

/** Where a player goes after signing in or choosing a handle: into the world when it is on. */
export const startPath = (env: Record<string, string | undefined>): string =>
  worldClientEnabled(env) ? WORLD_PATH : "/play";
