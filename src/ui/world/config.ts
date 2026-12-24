/** Where the optional Unity world lives, and whether it is switched on. */
export const WORLD_PATH = "/play/world";
export const MAP_PATH = "/play/map";

/** Unity's Web build, copied here at deploy time (never committed). */
export const WORLD_BUILD = "/unity/world/Build/world";

/** Read on the server only. Anything but `WORLD_CLIENT=on` keeps the world off. */
export function worldClientEnabled(env: Record<string, string | undefined>): boolean {
  return env.WORLD_CLIENT === "on";
}
