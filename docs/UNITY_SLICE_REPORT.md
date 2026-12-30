# Code Dungeon — Unity slice report

- **Scope so far:** T-04 / phase U1 (§1–§4) and T-05 and T-06, the movement and camera parts of phase U2 (§5, §6). Later work appends its own sections.
- **Environment for the T-04 results (§1–§4):** the owner's Mac (Darwin 25.6.0 arm64, macOS 26.6), local Claude Code 2.1.311 session, Node v26.13.0, Unity CLI 1.0.1, Unity Editor 6000.3.28f1 arm64 with Web Build Support. **Nothing here ran in a cloud session or CI.**
- **Date:** 19 November 2026.

## 1. T-04 gate summary

| # | Gate | Result | Evidence (§ below) |
|---|---|---|---|
| 1 | Editor opens the correct project and reaches `ready` | **PASS** | §3.1 |
| 2 | Pipeline connection visible to `unity command` | **PASS** | §3.1 |
| 3 | `Boot` and `OvergrownGate` saved, opened by exact path, in build order Boot → OvergrownGate | **PASS** | §3.2 |
| 4 | Package resolution; no missing package, assembly or compile errors | **PASS** | §3.3 |
| 5 | Batch-mode compile | **PASS** | §3.4 |
| 6 | EditMode smoke test, results XML outside the repo | **PASS** (1/1) | §3.5 |
| 7 | PlayMode runner discovers the PlayMode assembly | **PASS (qualified)** — compiles as a test assembly; PlayMode run completes with 0 tests | §3.5 |
| 8 | Empty WebGL build to a temporary directory | **PASS** | §3.6 |
| 9 | Served over localhost and loaded in a Chromium-based browser | **PASS** (headless Google Chrome 157, software GL) | §3.7 |
| 10 | WebGL console checked; build size recorded | **PASS with notes** — 0 JS exceptions; 3 URP shader-support log lines under SwiftShader | §3.7 |

## 2. What the scaffold contains

```
unity/CodeDungeon/
  .gitignore, .gitattributes (LFS patterns only; LFS not installed)
  THIRD_PARTY_NOTICES.md
  Packages/manifest.json, packages-lock.json
  ProjectSettings/ (URP template defaults; build scene list = Boot, OvergrownGate)
  Assets/
    CodeDungeon/
      Runtime/{Bridge,Presentation,Player,Camera,Interaction,Data}/CodeDungeon.Runtime.<X>.asmdef + AssemblyInfo.cs
      Tests/EditMode/CodeDungeon.Tests.EditMode.asmdef + ScaffoldSmokeTests.cs
      Tests/PlayMode/CodeDungeon.Tests.PlayMode.asmdef + AssemblyInfo.cs (no tests yet)
      Scenes/Boot.unity, OvergrownGate.unity (empty: 0 root objects)
    Settings/ (URP template: PC/Mobile RP assets, renderers, volume profiles)
    Settings/Build Profiles/WebGL.asset (Unity 6 build profile; uses the global scene list)
    Scenes/SampleScene.unity, TutorialInfo/, Readme.asset, InputSystem_Actions.inputactions (template files, kept)
```

- **Assemblies:** all six runtime assemblies have **no references** to each other or to packages. Nothing needs one yet, so the graph is trivially acyclic and `Bridge` is independent of `Presentation`. T-05/T-06 add `Unity.InputSystem` (Player) and `Unity.Cinemachine` (Camera) when code needs them. Each runtime assembly has `autoReferenced: false`. The `AssemblyInfo.cs` files only grant `InternalsVisibleTo` to the two test assemblies, so every assembly compiles to a real DLL.
- **Test assemblies:** `UnityEngine.TestRunner` + `UnityEditor.TestRunner`, `overrideReferences` with `nunit.framework.dll`, `defineConstraints: UNITY_INCLUDE_TESTS` (excluded from player builds). EditMode is `includePlatforms: [Editor]`; PlayMode is all platforms.
- **Smoke test:** `ScaffoldSmokeTests.BootAndOvergrownGateScenesExistAndAreFirstInBuildOrder` loads both `SceneAsset`s by exact path and asserts the enabled build list equals `[Boot, OvergrownGate]`.
- **Not built (by design):** no movement, input handling, camera rig, greybox, art, fog, interaction, bridge, jslib or Next.js changes.

### Packages (pinned exactly in `Packages/manifest.json`)

| Package | Version | Unity 6.3 status (Editor `PackageInfo.versions`) | Licence (file read) |
|---|---|---|---|
| `com.unity.render-pipelines.universal` | 17.3.0 | recommended = latestCompatible = 17.3.0 (template version, unchanged) | Unity Companion License |
| `com.unity.inputsystem` | 1.20.1 | recommended = latestCompatible = 1.20.1 | Unity Companion License |
| `com.unity.cinemachine` | 3.1.7 | recommended = latestCompatible = 3.1.7 | Unity Companion License (`LICENSE.md`) / Unity Companion Cinemachine Code License 1.0 (`license.txt`) |
| `com.unity.test-framework` | 1.6.0 | recommended = latestCompatible = 1.6.0 | Unity Companion License |
| `com.unity.pipeline` | 1.0.0 | latestCompatible = 1.0.0 | **Unity Terms of Service** (not UCL) |

The other template packages and all indirect dependencies, with licences, are in `unity/CodeDungeon/THIRD_PARTY_NOTICES.md`.

## 3. Exact commands and outputs

### 3.1 Environment, project creation, Editor

```text
$ node -v                         → v26.13.0
$ claude --version                → 2.1.311 (Claude Code)
$ unity --version                 → 1.0.1
$ unity editors --installed --long
6000.3.28f1  arm64  /Applications/Unity/Hub/Editor/6000.3.28f1/Unity.app  Web Build Support
$ unity doctor --format json      → checks: binary-on-path pass, path-duplicates pass, git-credential-helper pass,
                                    credential-store pass, credential-store-orphans pass, fex-emu info (skipped)
```

The T-03 ConnectorTest Editor (PID 11542, `ready`) was the only Editor running. It was closed with `unity close ~/UnityScratch/ConnectorTest --if-saved --timeout 60` → `closed true, method graceful`. The disposable project is kept on disk.

```text
$ unity templates --editor-version 6000.3.28f1 --type core --format json
  com.unity.template.urp-blank  "Universal 3D"  17.1.0   (first entry)
$ unity projects create CodeDungeon --output-dir <repo>/unity --editor-version 6000.3.28f1 \
    --template com.unity.template.urp-blank --no-cloud --non-interactive          → exit 0
  steps: template done, pipeline done, cinemachine done, runInBackground done, urpMaterials done,
         cloudLink skipped (NO_CLOUD), playerAuth/remoteConfig/cloudSave skipped (NO_CLOUD), vcs skipped (NOT_REQUESTED)
  diagnostics.cloud.linked false
```

Result: exactly `unity/CodeDungeon/` (not nested), no `.git` inside it. Unlike T-03, the CLI's Pipeline **and** Cinemachine steps both succeeded. It added `com.unity.cinemachine` 3.1.7 and `com.unity.pipeline` 1.0.0 to the manifest.

```text
$ unity open <repo>/unity/CodeDungeon
$ unity status --until-ready --project-path <repo>/unity/CodeDungeon --format json
  port 7800, state "ready", version 6000.3.28f1, pid 13609, project <repo>/unity/CodeDungeon
$ unity command console status → cursor 0; groundTruth compilationFailed false, consoleErrors 0, consoleWarnings 0
$ unity command --project-path …   → 38 command groups listed (asset, build, console, editor, package, scene, script, test, …)
```

### 3.2 Scenes

Created with `EditorSceneManager.NewScene(NewSceneSetup.EmptyScene)` and `SaveScene` through `unity command script eval --file`; then `EditorBuildSettings.scenes` was set to Boot, OvergrownGate:

```text
saved:Assets/CodeDungeon/Scenes/Boot.unity=True; saved:Assets/CodeDungeon/Scenes/OvergrownGate.unity=True;
```

Read back by opening each exact path (`EditorSceneManager.OpenScene(path, Single)`):

```text
opened path=Assets/CodeDungeon/Scenes/Boot.unity name=Boot valid=True loaded=True roots=0 dirty=False buildIndex=0
opened path=Assets/CodeDungeon/Scenes/OvergrownGate.unity name=OvergrownGate valid=True loaded=True roots=0 dirty=False buildIndex=1
active=Assets/CodeDungeon/Scenes/OvergrownGate.unity
build: Assets/CodeDungeon/Scenes/Boot.unity, Assets/CodeDungeon/Scenes/OvergrownGate.unity
```

`ProjectSettings/EditorBuildSettings.asset` lists the same two paths, both `enabled: 1`, in that order. This resolves the T-03 unsaved-`Untitled` qualification.

### 3.3 Package resolution and Editor compile

`Packages/packages-lock.json` after resolution: cinemachine 3.1.7 (registry), inputsystem 1.20.1 (registry), pipeline 1.0.0 (registry), render-pipelines.universal 17.3.0 (builtin), splines 2.9.1 (registry, Cinemachine dependency), test-framework 1.6.0 (builtin).

`Library/ScriptAssemblies` contains `CodeDungeon.Runtime.{Bridge,Camera,Data,Interaction,Player,Presentation}.dll` and `CodeDungeon.Tests.{EditMode,PlayMode}.dll`. The console showed 0 errors and 0 warnings; `console get --since 0 --level error` returned 0 entries.

### 3.4 Batch-mode compile (Editor closed first, gracefully, scene not dirty)

```text
$ unity run <project> --timeout 600 --log-file <scratch>/batch_compile.log --no-tail -- -nographics   → exit 0
  log: CompileScripts: 2677.714ms; "Exiting batchmode successfully now!"; 0 matches for "error CS|Compilation failed"
```

(The log's single `ExitCode: 4` line comes from `bee_backend` reporting an out-of-date build graph before it regenerates it and compiles. It is not a failure.)

### 3.5 Tests (reports in the session scratchpad, outside the repository)

```text
$ unity test <project> --mode EditMode --output <scratch>/reports/editmode.xml --timeout 600   → exit 0
  <test-run testcasecount="1" result="Passed" total="1" passed="1" failed="0" …>
  test-case CodeDungeon.Tests.EditMode.ScaffoldSmokeTests.BootAndOvergrownGateScenesExistAndAreFirstInBuildOrder result="Passed"

$ unity test <project> --mode PlayMode --output <scratch>/reports/playmode.xml --timeout 600   → exit 0
  <test-run testcasecount="0" result="Passed" total="0" …>  platform PlayMode
```

PlayMode discovery qualification: NUnit omits assemblies that have no tests, so the PlayMode tree (`TestRunnerApi.RetrieveTestList(PlayMode)`) shows only the root `CodeDungeon testCount=0`. The evidence that the assembly is discoverable:

- `CodeDungeon.Tests.PlayMode.dll` compiles;
- `CompilationPipeline` lists it among Editor assemblies and excludes it from `PlayerWithoutTestAssemblies`, so Unity classifies it as a test assembly;
- the PlayMode run completes without errors.

The first PlayMode test (T-05) will show up as a child of that assembly.

### 3.6 Empty WebGL build

`unity build --target WebGL` refused with exit 2: *"Target WebGL has no built-in command-line build. Pass --execute-method, or use a Unity 6+ build profile with --profile."* So a profile was created and used:

```text
$ unity build <project> --create-profile WebGL           → Assets/Settings/Build Profiles/WebGL.asset (m_OverrideGlobalSceneList: 0)
$ unity build <project> --profile WebGL --output <scratch>/webgl --allow-dirty-build --timeout 1800
  "Build Finished, Result: Success."  provenance: outcome success, exitCode 0, 09:03:54Z → 09:16:13Z (~12.3 min, first IL2CPP build)
  0 error lines in the build log
```

`--allow-dirty-build` was needed because the scaffold was not committed yet. The provenance file records `source.dirty: true` at base revision `504b617`.

**Size (empty scaffold, default settings, Brotli):**

| File | Bytes |
|---|---|
| `Build/webgl.wasm.br` | 9,575,054 |
| `Build/webgl.data.br` | 4,600,784 |
| `Build/webgl.framework.js.br` | 76,535 |
| `Build/webgl.loader.js` | 26,983 |
| **Build/ total** | **14,279,356 (≈13.6 MiB)** |
| Whole output dir incl. `TemplateData/` | ≈15 MB (`du -sh`) |

Unity's build report: "Complete build size 13.6 mb". The biggest single entry is the built-in Unity splash-screen logo texture at 2.7 MB (19.6%). Template/URP textures are 81.3% of user-asset usage. That is inside the ≤ 30 MB compressed slice target, but leaves little headroom for an "empty" project. T-13 should look at the splash screen, stripping and the unused template packages.

The perf-testing dependency's pre-build hook wrote `Assets/Resources/PerformanceTestRun*.json` during the build; the build removed them again (the folder no longer exists).

### 3.7 Browser load (Chromium-based)

- **Browser:** Google Chrome 157.0.8103.79 was already installed; nothing was installed.
- **Launch:** headless (`--headless=new --use-angle=swiftshader --enable-unsafe-swiftshader`) with a throwaway `--user-data-dir` in the session scratchpad.
- **Server:** a 30-line Python `http.server` on `127.0.0.1:8765`. It sends `Content-Encoding: br` for `.br` files and `application/wasm` for wasm.
- **Driver:** a Node CDP script (browser-level session, `Target.attachToTarget` with `flatten`) watched the page.
- **Readiness signal:** the template hides `#unity-loading-bar` only inside `createUnityInstance(...).then(...)`.

The first attempt used a page-level CDP socket, which closed with code 1006 on navigation, so it was replaced.

```text
ready: true; title "Unity Web Player | CodeDungeon"; canvas 960x600; exceptions: []
every request 200: index.html, loader.js, framework.js.br, wasm.br, data.br, TemplateData/*
Unity log: "Initialize engine version: 6000.3.28f1", "Creating WebGL 2.0 context.", "Input System initialize..."
```

Console notes:

- **Three Unity log lines:** `ERROR: Shader Hidden/CoreSRP/CoreCopy`, `Hidden/Universal Render Pipeline/StencilDitherMaskSeed` and `Hidden/Universal/HDRDebugView` "is not supported on this GPU". They come from SwiftShader, Chrome's software WebGL in headless mode, and these are URP internal or debug shaders. They are **not verified on real GPU hardware**. Re-check in a headed browser on the reference laptop (T-13).
- **Warnings (expected):** AudioContext autoplay blocked without a user gesture; "GPU stall due to ReadPixels"; "Additional Lights Cookie Format (GrayscaleHigh) is not supported… falling back to RGBA8".
- **Screenshot:** a dark canvas with the template footer. The scenes are empty and have no camera, so this is expected.

## 4. Limitations and follow-ups

- The browser check used **headless Chrome with software rendering**, not a headed browser with a real GPU and not the Next.js shell. The `/play/world` integration, CSP and react-unity-webgl are U3.
- **Resolved 19 November 2026 (owner request, cloud session):** `Assets/TutorialInfo/` (whose `Layout.wlt` held the template author's path `/Users/danielbrauer/...`) and `Assets/Readme.asset`, the only asset that referenced it, were deleted. Nothing else referenced either GUID. `companyName` changed from `DefaultCompany` to `Code Dungeon` (Project Settings → Player). The app identifiers (`com.Unity-Technologies.com.unity.template.urp-blank`) are unchanged; they only matter for non-web builds. **Not yet re-verified in the Editor**: the next Mac session should open the project and confirm 0 console errors and EditMode 1/1.
- The unused template packages (`ai.navigation`, `visualscripting`, `multiplayer.center`, `collab-proxy`, `timeline`) were kept, as T-04 asked to preserve the template. Pruning them is a T-13 build-size item.
- Git LFS is not installed. `.gitattributes` holds patterns only, and no binary art exists.
- Unity tests run only on the owner's Mac. CI is owner decision O-G4.
- Disposable `~/UnityScratch/ConnectorTest` is still on disk; the owner may delete it.

## 5. T-05 movement and grey box — 24 December 2026

**Environment:** the owner's Windows laptop (`docs/GAMEDEV_TOOLCHAIN.md` §8), Unity CLI 1.0.1, headless Unity Editor 6000.3.28f1 (`-batchmode`), driven through the Pipeline package.

### What was built

- **`ThirdPersonMotor`**: camera-relative walk (4 m/s), sprint (7 m/s), turning, gravity, 45° slope limit and 0.3 m step on a `CharacterController`.
- **`PlayerInputReader` + `PlayerControls.inputactions`**: Move, Look, Sprint and Interact for keyboard/mouse and gamepad. Look and Interact are read, but nothing uses them until T-06 and T-07.
- **`OvergrownGate.unity`**: 30 × 30 m ground, four boundary walls, a 20° ramp, a 0.2 m step, a directional light, a fixed overview camera and a capsule player. Unity primitives only; no art. `Boot.unity` is still empty and does not load this scene.

### Test results

| Suite | Result |
|---|---|
| EditMode | **1/1 passed** |
| PlayMode | **14/14 passed**, two consecutive full runs |
| Console errors after the runs | 0 |

`ThirdPersonMotorTests` (7) covers walk, sprint, stop, slope climbed and blocked, step and wall on rigs built in code. `OvergrownGateInputTests` (7) loads the real scene and uses simulated keyboard and gamepad input, including walking into all four boundary walls.

### Defects found and fixed

1. **Movement dropped at very high frame rates.** The first PlayMode run failed 3 of 14 (walked 1.30 m instead of 4 m). `CharacterController.minMoveDistance` defaults to 0.001 m. In a one-second probe at 5000 fps the default walked 0.00 m, and 0 walked 4.00 m; both were correct at 60, 240 and 2000 fps. The motor now sets it to 0.
2. **Player kept walking when input was disabled with a key held.** `PlayerInputReader` now clears the motor's input in `OnDisable`. With the fix removed, its test fails (still moving at 4 m/s).

### Not verified

- Nobody has played it by hand with a physical keyboard or gamepad. The owner play check belongs to T-06.
- No WebGL build was made with these changes.

## 6. T-06 cameras — 24 December 2026

**Environment:** the same as §5.

### What was built

- **`FollowCamera`**: Cinemachine 3 orbital follow, 4.5 m behind a pivot at 1.6 m on the player, looking from -20° to 60°. `CinemachineDeoccluder` pulls it in front of anything between it and the player.
- **`OrbitLookInput`**: mouse and right stick turn the camera. Mouse movement is used per frame and stick position as a turning rate, so neither depends on frame rate.
- **`GateRevealCamera`**: blends to a fixed shot of the gate, holds for 1.5 s and blends back. Player input is off meanwhile. With reduced motion set it does nothing, because a sweep is motion and a cut is a fast cut.
- **`CursorLockOnClick`**: clicking the game captures the mouse.
- **Scene**: the fixed overview camera is replaced, and a plain `GatePlaceholder` stands at the north wall until T-07.

Nothing in the game starts the reveal yet; T-07's gate will call `GateRevealCamera.Play()`. Until then, use **Play reveal (Play mode)** in the component's menu on the `GateReveal` object.

### Test results

| Suite | Result |
|---|---|
| EditMode | **1/1 passed** |
| PlayMode | **26/26 passed** (12 new in `CameraRigTests`) |
| Console errors after the runs | 0 |

The wall test sprints along all four walls, the corners, gate, ramp and step while the camera spins through its whole range, at 20, 60 and 240 fps. Each frame it checks that the camera and the four corners of its near plane (at 21:9) are not in or behind a surface. Two controls show the check can fail: the route clips with the deoccluder off, and with avoidance settings close to Cinemachine's defaults (164 of 596 frames at 20 fps).

### Settings that must stay together

`CameraRadius` (0.2) plus `MinimumDistanceFromTarget` (0.01) must stay below the player's 0.3 m radius, and `DampingWhenOccluded` must stay 0. Otherwise the camera enters walls the player leans on, or passes through them for a few frames.

### Not verified

- ~~Nobody has played it by hand.~~ The owner played it on 24 December 2026: "it feels alright".
- When the player's back is against a wall, the camera ends up about 0.2 m from the pivot, inside the capsule. Whether to fade the character there is a look decision.
- The reveal blend moves in a straight line. It was tested only from the spawn point; new buildings near the gate need the same check.
- No WebGL build was made with these changes.

## 7. T-07 interaction and gate — 24 December 2026

**Environment:** the same as §5.

### What was built

- **`Interactable`, `PlayerInteractor`, `InteractionPrompt`**: the nearest object in range shows "E: Examine", or the gamepad button if that was used last. Interact opens a short message; pressing again or walking away closes it.
- **Three examine points** with original lore lines: an old well, a mile marker and a weathered slab.
- **`Gate.prefab` with `GateView`**: `Sealed` (shut, dark sigil), `Open` (shut, lit sigil, can be opened) and `Opened` (doors open). The prefab starts `Sealed`. The scene's gate is set to `Open` so the grey box can be played before the bridge exists.
- **`GateStates.FromLevelStatus`** maps the level status to a state. Anything unknown is `Sealed`.
- **Opening the gate** plays the reveal, swings the doors and raises `EnterRequested` once. With reduced motion the doors are open at once. `EnterRequested` is only a request: nothing listens yet, and an invisible barrier keeps the player out because only the web page can take them into a level.

### Fault found and fixed

`PlayerInputReader` used the shared input asset directly, and that asset kept stale state between scene loads, so input stopped working in later tests. Each player now uses its own copy.

### Test results

| Suite | Result |
|---|---|
| EditMode | **10/10 passed** (9 new) |
| PlayMode | **36/36 passed** (10 new in `InteractionTests`), including the camera wall test with the new objects |
| Console | 1 error, from the tooling: a save-scene dialog that a windowless Editor can't show. None from the game |

### Not verified

- Nobody has played T-07 by hand.
- The prompt uses Unity's built-in font and plain panels until T-12.
- Screen readers can't read text drawn by Unity. The shell needs to offer these lines in the DOM (T-10).
- No WebGL build was made.

## 8. Bridge, world page and first browser build (25 December 2026)

**Environment:** the same as §5, plus Playwright's Chromium.

### What was built

- **Bridge v0 (T-08, T-09):** `WorldBridge`, `WorldSnapshot` and `WebBridge.jslib` in Unity; `src/world/snapshot.ts` and `src/world/bridge.ts` on the page. Unity gets level ids, numbers, zone keys and statuses only. Unknown fields and other bridge versions are refused.
- **`LevelGate`** connects the gate to the player's current level. The scene's gate now starts `Sealed` until the page sends a snapshot.
- **`/play/world` (T-10):** off unless `WORLD_CLIENT=on`. It uses Unity's own loader, not react-unity-webgl. It has a loading screen, a link to the 2D map and a CSP that allows WebAssembly on this route only.
- **Fault fixed:** the build would have opened on an empty Boot scene. `BootLoader` now loads Overgrown Gate.

### Browser build

| File | Bytes | T-04 empty project |
|---|---|---|
| `world.wasm.br` | 9,571,083 | 9,575,054 |
| `world.data.br` | 4,848,627 | 4,600,784 |
| `world.framework.js.br` | 76,809 | 76,535 |
| `world.loader.js` | 26,983 | 26,983 |
| **Total** | **14,523,502** | 14,279,356 |

The budget is 30 MB. The build took about 13 minutes. An earlier attempt hit its 45-minute limit while the laptop was busy.

### Measured in Chromium, 1280 × 720, on the Intel UHD graphics

| Measure | Result |
|---|---|
| Unity ready / world ready | 2.1 s / 4.3 s, served from the same laptop, so download time is not included |
| Standing still, 8 s | 144 fps (the screen's limit); 99% of frames within 7.2 ms |
| Walking to the gate, 8 s | 143 fps; one frame of 56 ms |
| Unity memory | 96 MB |
| Policy | Ran with a nonce, `strict-dynamic` and `'wasm-unsafe-eval'` policy and no violations |
| Behaviour | `WorldReady`, snapshot, "E: Open the gate", `RequestEnterLevel` with the right id, Tab leaves the canvas, `Quit()` works |

Three Unity shaders log "not supported on this GPU" (`CoreCopy`, `StencilDitherMaskSeed`, `HDRDebugView`). The scene draws correctly.

### Tests

EditMode 10/10, PlayMode 43/43. Vitest covers the page side.

### Not verified

- The real build inside the real `/play/world` page: it needs a signed-in player and PostgreSQL, which this laptop doesn't have. The measurements used a small test page.
- `e2e/world.spec.ts` passes in GitHub CI run 51714351592, but with a stand-in for Unity's loader, so it doesn't cover the real build (T-11).
- Slower laptops, phones, Safari, Firefox, real download times, and any scene with art.

## 9. Level 1 as a playable room (30 December 2026)

**Environment:** the same as §8. The real build ran inside the real `/play/world` page, on `npm run play:local`.

### What was built

The Silent Graveyard: a hero, two rune stones that hold the lesson, three skeletons that hold the challenges, and the gate. Art is CC0 (`docs/ASSETS.md`). The page shows every panel and the server judges every answer.

### Faults found by playing the real build, and fixed

- Moving the mouse towards a page button turned the camera, so the hero then walked off the path. The mouse now looks around only after a click in the game has captured it, and closing a panel asks for it back.
- The first rune stone was out of reach from the middle of the path. Its range is now 3.6 m, up from 2.6 m.
- Links in the answer feedback left the game in the middle of a fight. They are plain text in the 3D world.

### Browser build

| File | Bytes |
|---|---|
| `world.wasm.br` | 9,669,792 |
| `world.data.br` | 7,115,504 |
| `world.framework.js.br` | 76,842 |
| `world.loader.js` | 26,983 |
| **Total** | **16,889,121** |

The budget is 30 MB. §8 measured 14,523,502 before the art. The build took 23 minutes.

### Measured in Chromium, 1280 × 720, on the Intel UHD graphics

One scripted player signed in, read both stones, answered wrongly once, won three fights and went through the gate.

| Measure | Result |
|---|---|
| World page to playable | 6 to 10 s on a quiet laptop, 31 s on a busy one; served locally, so download time is not included |
| Average frame rate | 52 to 80 fps; the lowest was the walk to the first fight |
| 99% of frames within | 21 to 63 ms, depending on the section |
| Longest pause | 0.6 s, once, on the walk to the first fight |
| `npm run play:local` from cold | 26 s to the first page, 38 s to playable |

### Tests

PlayMode 55/55, EditMode 10/10. Vitest 434 passed and 77 skipped (no PostgreSQL here). `npm run test:e2e:world` 10/10, with a stand-in for Unity's loader. Lint, format, types, content checks and the production build pass.

### Not verified

- The other browser tests and the PostgreSQL suites on this change: they run in CI after a push.
- Mouse look inside a real browser by hand, phones, Safari, Firefox, slower laptops and real download times.
- Hosting: staging has no 3D build, because Vercel builds from git and the build is git-ignored.
- There is no sound.
