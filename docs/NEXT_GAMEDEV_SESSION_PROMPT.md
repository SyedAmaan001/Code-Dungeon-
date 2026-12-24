# Prompt for the next game-development session: T-06

Use this in a **local** Claude Code session on a machine with Unity 6000.3.28f1 and an active Unity licence. A cloud session can't run the Editor checks. `CLAUDE.md` loads by itself and its rules apply.

---

**Goal:** finish the camera half of phase U2 for the Overgrown Gate slice (T-06 in `docs/GAMEDEV_NEXT_STEPS.md`). The player should be able to walk around the grey box with a third-person camera that never ends up inside a wall, and a second camera should be able to reveal the gate.

**Where things stand**

- T-05 is done: `ThirdPersonMotor`, `PlayerInputReader` and the grey-box `OvergrownGate` scene, with 14 PlayMode tests and 1 EditMode test passing. Evidence and known gaps: `docs/UNITY_SLICE_REPORT.md` §5.
- The scene has a fixed overview camera on `Main Camera`. The motor already moves relative to the camera assigned to it, and `PlayerInputReader.Look` supplies mouse and right-stick input that nothing uses yet.
- Cinemachine 3.1.7 is in the manifest. Camera code belongs in `Runtime/Camera`, whose assembly doesn't reference Cinemachine yet.
- There is no gate in the scene. The gate prefab and its state machine are T-07, so use a simple placeholder for the reveal camera to frame.

**What to build**

- An orbital follow rig with collision deocclusion, driven by the existing Look input for both mouse and gamepad.
- A gate-reveal camera that the follow camera can blend to and back from.
- No camera shake or fast cuts when reduced motion is set (`docs/UNITY_WORLD_ARCHITECTURE.md` §7).

**Out of scope:** interaction and the gate prefab (T-07), the web bridge, art, any change to the web app or backend, and new packages.

**Done when**

- A PlayMode test moves the player along a scripted path beside the walls and shows that the camera never enters a wall collider.
- All existing EditMode and PlayMode tests still pass, with no console errors.
- The owner has played the grey box by hand. Ask for this at the end; tests can't stand in for it.
- `docs/UNITY_SLICE_REPORT.md` and `docs/GAMEDEV_NEXT_STEPS.md` record the results, and this file is rewritten for the next task.
