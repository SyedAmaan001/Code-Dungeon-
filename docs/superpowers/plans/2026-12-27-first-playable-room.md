# First playable room: build plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Level 1 plays from sign-in to victory inside a moody 3D graveyard, with questions fought as monsters.

**Architecture:** Unity draws the scene, movement, cameras and fights. The page draws every panel in HTML over the canvas, sends answers to the existing server actions, then tells Unity which outcome to play. A versioned message bridge links them.

**Tech stack:** Unity 6.3 LTS with URP, Cinemachine 3 and Input System; Next.js 16, React 19, Zod, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-27-first-playable-room-design.md` (approved by the owner on 27 December 2026)

## Global constraints

- Unity never receives questions, answers, hints, explanations, XP or identity.
- The server judges every answer. Nothing is animated before its reply.
- Every level keeps its page version.
- Compressed download of 30 MB or less; at least 60 frames a second at 1280 × 720 on the laptop's built-in graphics.
- $0, and CC0 art only, recorded in `docs/ASSETS.md`.
- Reduced motion: cuts instead of swings, and no shake.
- Commits stay on `claude/tender-cerf-ooekni`. A push deploys staging, so each push needs the owner's yes.

## Review focus

1. The connection drops during a cast: no animation, Retry appears, and the answer is not counted twice.
2. A refresh after beating one monster: it stays beaten and the next one is waiting.
3. Keyboard only: focus moves into the panel, and back to the world when it closes.
4. Letters typed into an answer box must not move the hero.
5. An outcome or panel message arrives for a monster that isn't engaged: ignored, with no crash.

## Files

| File | Responsibility |
|---|---|
| `unity/.../Assets/CodeDungeon/Art/<Pack>/` | Only the kit pieces used |
| `unity/.../Runtime/Presentation/CharacterView.cs` | Plays one character's animations |
| `unity/.../Runtime/Presentation/MonsterView.cs` | One monster: buried, risen, fighting, beaten |
| `unity/.../Runtime/Presentation/LevelDirector.cs` | Turns bridge messages into runes, fights and the gate |
| `unity/.../Runtime/Camera/FightCamera.cs` | Swings to the fight view and back |
| `unity/.../Runtime/Bridge/WorldBridge.cs` | Bridge version 1 |
| `src/world/bridge.ts`, `src/world/snapshot.ts` | The page's half of version 1 |
| `src/world/levels.ts` | Which rune shows which lesson part; which monster is which question |
| `src/ui/world/game-stage.tsx` | Full-screen world, HUD and panel state |
| `src/ui/world/spell-panel.tsx`, `rune-panel.tsx`, `victory-panel.tsx` | The three panels |
| `src/ui/level-room/use-challenge.ts` | Submit, retry and hint logic shared by both versions |

## Interfaces

```ts
// src/world/bridge.ts (BRIDGE_VERSION = 1)
type StartLevel = { levelId: string; runes: number; monsters: { challengeId: string; beaten: boolean }[] };
type PlayOutcome = { challengeId: string; outcome: "hit" | "miss" };
type PanelClosed = Record<string, never>;
// Unity to page, added to the existing events
{ event: "RuneTouched"; payload: { index: number } }
{ event: "MonsterEngaged"; payload: { challengeId: string } }
{ event: "GateReached"; payload: { levelId: string } }

// src/world/levels.ts
interface RunePart { title: string; paragraphs: number[]; examples: number[]; misconceptions: boolean }
interface WorldLevel { levelId: string; runes: RunePart[]; monsters: { challengeId: string; name: string }[] }
export function worldLevel(levelId: string): WorldLevel | null;
export function startLevelMessage(level: WorldLevel, solved: ReadonlySet<string>): StartLevel;

// src/ui/level-room/use-challenge.ts
export function useChallenge(levelId: string, challenge: PublicChallenge, progress?: ChallengeProgress): {
  draft: Draft; setDraft(d: Draft): void; submit(): void; retry(): void; hint(): void;
  result?: SubmitView; hints: string[]; hintsLeft: number; missing?: string; busy: "submit" | "hint" | null;
};
```

```csharp
// CodeDungeon.Presentation
public class CharacterView : MonoBehaviour { public void SetSpeed(float metresPerSecond); public float Play(string clip); }
public enum MonsterState { Buried, Risen, Fighting, Beaten }
public class MonsterView : MonoBehaviour { public string ChallengeId; public MonsterState State; public void Show(MonsterState s); public IEnumerator Rise(); public IEnumerator TakeHit(); public IEnumerator Strike(); }
public class LevelDirector : MonoBehaviour { public MonsterView Engaged { get; } }
// CodeDungeon.Camera
public class FightCamera : MonoBehaviour { public bool ReducedMotion { get; set; } public void Enter(Transform hero, Transform monster); public void Exit(); }
```

## Tasks

### Task 1: Art in Unity

- [ ] Import the mage, staff, three skeletons with weapons, and the graveyard and gate pieces. Keep each pack's licence file beside its pieces.
- [ ] Prove that Idle, Running_A, Spellcast_Shoot, Hit_A, Spawn_Ground_Skeletons, Death_C_Skeletons and 1H_Melee_Attack_Chop play on the models.
- [ ] Record every pack in `docs/ASSETS.md` and `THIRD_PARTY_NOTICES.md`.
- **Passes when:** a rendered picture shows posed, textured characters and the console has no errors.

### Task 2: The graveyard

- [ ] Replace the grey boxes in `OvergrownGate.unity`: path, graves, fences, dead trees, lanterns, crypt gate. Keep simple colliders.
- [ ] Dusk light, teal fog layers, warm lantern pools, embers and leaves, bloom, vignette and colour grading.
- [ ] Two rune stones and three monster graves on the path, in play order.
- **Passes when:** pictures from the start, the middle and the gate match the first reference scene's mood, and the existing movement and camera tests still pass.

### Task 3: Fights in Unity

- [ ] Tests first (PlayMode): a rune raises `RuneTouched` once per use; walking near a buried monster raises `MonsterEngaged` and turns input off; `PlayOutcome` with `miss` leaves it fighting; `hit` makes it `Beaten`; `PanelClosed` gives input back; an outcome for another monster changes nothing; the gate opens only when all three are beaten; monsters marked `beaten` start as bones and the hero starts beyond them.
- [ ] Implement bridge version 1, `CharacterView`, `MonsterView`, `LevelDirector` and `FightCamera`.
- **Passes when:** EditMode and PlayMode suites are green.

### Task 4: The page's half of the bridge

- [ ] Tests first (Vitest): version 1 messages parse; unknown fields and version 0 are refused; `startLevelMessage` marks solved questions as beaten; every paragraph, example and question of Level 1 appears exactly once in `worldLevel("py.L001")`; no message contains question text.
- [ ] Implement `src/world/levels.ts` and the bridge and session changes.
- **Passes when:** `npx vitest run tests/world` is green.

### Task 5: Panels over the world

- [ ] Move submit, retry and hint logic into `useChallenge` without changing behaviour. The existing tests must pass unchanged.
- [ ] Build the full-screen stage, HUD, spell, rune and victory panels. Keys typed in a panel don't reach Unity.
- [ ] `/play` opens the world when `WORLD_CLIENT=on` and the device supports it. Every failure offers the page version.
- [ ] Playwright, with the stand-in loader: a wrong answer sends `miss`, a right one sends `hit`, a dropped connection sends nothing and shows Retry, and victory appears after the third.
- **Passes when:** lint, types, tests and build are green, and pictures of each panel are checked by eye.

### Task 6: Entry screens

- [ ] Render the graveyard as still pictures and use them behind home, sign-in and character creation. Apply the stone-and-gold frame to the remaining pages.
- **Passes when:** pictures at 1440 × 900 and 390 × 844 are checked by eye and text contrast is at least 4.5:1.

### Task 7: Publish and measure

- [ ] Build for the web. Record size, frame rate and memory.
- [ ] Prove a free way to upload the build to Vercel, which can't see it in git. Ask the owner before publishing.
- [ ] Add a DEC entry that makes the 3D world the main way to play. Update `docs/UNITY_SLICE_REPORT.md`, `docs/UNITY_WORLD_ARCHITECTURE.md` and `CHANGELOG.md`.
- **Passes when:** the owner plays Level 1 on staging.
