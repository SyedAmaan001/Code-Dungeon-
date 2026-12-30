/**
 * Plays the real game on this computer: `npm run play:local`, then open http://localhost:3100.
 * It needs no database, account or internet. Progress lasts until you stop it (Ctrl+C).
 */
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";

const world = existsSync("public/unity/world/Build/world.loader.js");
if (!world)
  console.log("No 3D build in public/unity/world: you will get the page version of every level.");

const port = process.env.PORT ?? "3100";
spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "--port", port], {
  stdio: "inherit",
  env: {
    ...process.env,
    PLAYER_STORE: "memory",
    AUTH_MODE: "dev",
    DEV_AUTH_SECRET: randomBytes(32).toString("hex"),
    CONTENT_RELEASE: "development",
    WORLD_CLIENT: process.env.WORLD_CLIENT ?? (world ? "on" : "off"),
    NEXT_TELEMETRY_DISABLED: "1",
  },
}).on("exit", (code) => process.exit(code ?? 0));
