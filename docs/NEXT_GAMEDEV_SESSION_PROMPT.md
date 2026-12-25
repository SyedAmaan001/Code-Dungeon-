# Prompt for the next game-development session: T-08 and T-09

`CLAUDE.md` loads by itself and its rules apply. T-09 needs a **local** session with Unity 6000.3.28f1. T-08 needs a working npm.

---

**Goal:** connect the web app's level status to the Unity gate (T-08 and T-09 in `docs/GAMEDEV_NEXT_STEPS.md`).

**Where things stand**

- Movement, cameras, examine points and the gate are built and tested: `docs/UNITY_SLICE_REPORT.md` §5 to §7.
- `GateView.SetState` accepts a state, `GateStates.FromLevelStatus` maps a level status to one, and `GateView.EnterRequested` fires when the player wants to enter. Nothing is connected to them yet.
- `PlayerGameView` in `src/services/game-service.ts` is the server's view of a player. `src/learning/projection.ts` shows the whitelist pattern to follow.
- npm was blocked on the Windows laptop (NVM4306) until Node 22.23.5 was reinstalled on 25 December 2026. Check `npm --version` first. If it still fails, ask the owner to reinstall Node 22 through nvm; don't bypass the check.

**What to build**

- `src/world/snapshot.ts`: a `WorldSnapshot` built field by field from `PlayerGameView`.
- `WorldBridge` in C# with a jslib and the version 0 message schema, and matching Zod schemas in the shell. See `docs/UNITY_WORLD_ARCHITECTURE.md`.

**Out of scope:** the `/play/world` page (T-10), art and hosting.

**Done when**

- A Vitest test pins the snapshot's exact keys and shows that no answers, hints or explanations are included.
- Tests on both sides reject unknown fields and versions, and a snapshot changes the gate in a PlayMode test.
- `npm run check` and all Unity tests pass, and the slice report, backlog and this file are updated.
