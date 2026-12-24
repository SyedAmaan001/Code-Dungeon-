# Prompt for the next game-development session: T-07

Use this in a **local** Claude Code session on a machine with Unity 6000.3.28f1 and an active Unity licence. A cloud session can't run the Editor checks. `CLAUDE.md` loads by itself and its rules apply.

---

**Goal:** finish phase U2 for the Overgrown Gate slice (T-07 in `docs/GAMEDEV_NEXT_STEPS.md`). The player should be able to examine things in the grey box and activate the gate.

**Where things stand**

- Movement (T-05) and cameras (T-06) are built, with 26 PlayMode tests and 1 EditMode test passing. Evidence, known gaps and camera settings that must not change separately: `docs/UNITY_SLICE_REPORT.md` §5 and §6.
- Check whether the owner has played the grey box. If they have feedback on movement or camera feel, deal with that first.
- `PlayerInputReader.Interacted` fires on E and the gamepad button, and nothing listens to it yet.
- `GateRevealCamera.Play()` works, but nothing in the game calls it. It returns false when reduced motion is set, so the gate must still open without it.
- `GatePlaceholder` in the scene is a stand-in for the gate prefab. `CameraRigTests` finds it by name.

**What to build**

- An `Interactable` with an "E: Examine" prompt that shows only within range.
- Three examine points with short, original lore lines.
- A gate prefab with `Sealed`, `Open` and `Opened` states. Unity shows the state it is given and never decides whether a level is unlocked.

**Out of scope:** the web bridge (T-09), art, any change to the web app or backend, and new packages.

**Done when**

- PlayMode tests show the prompt appearing in range and not outside it, and EditMode tests cover the gate states.
- All existing tests still pass, including the camera wall test with the new objects in the scene, with no console errors.
- `docs/UNITY_SLICE_REPORT.md` and `docs/GAMEDEV_NEXT_STEPS.md` record the results, and this file is rewritten for the next task.
