# CLAUDE.md — Code Dungeon

## Mission

Build Code Dungeon as a real, accurate, extensible learning game. It consists of three separate systems:

1. **Learning engine** — subjects, paths, skills, lessons, challenges, explanations, hints, review and mastery evidence.
2. **Game engine** — worlds/zones, levels, quest state, progression, checkpoints, XP, achievements and leaderboard rules.
3. **Game-world interface** — navigable maps and rooms, readable learning surfaces, quest journal, reward feedback and an original illustrated fantasy art direction.

## Where the project is

The 25-level Python Fundamentals path is playable with saved progress, and private staging runs it on Vercel and Supabase (`docs/cloud-plan.md` §11). The 3D world is now the main way to play (DEC-026): Level 1 is built as a room, and the other levels are still pages. Current backlog: `docs/GAMEDEV_NEXT_STEPS.md`.

| Path | Holds |
|---|---|
| `src/domain`, `src/learning` | Game rules and learning engine; no rendering |
| `src/services`, `src/db`, `db/migrations` | Server-trusted game service, PostgreSQL stores, SQL migrations |
| `src/app`, `src/ui`, `src/auth` | Next.js 16 App Router pages and actions, interface, Supabase Auth |
| `content/python-fundamentals` | Curriculum as validated data |
| `unity/CodeDungeon` | Unity 6.3 LTS URP project |

## Commands

- `npm run check` runs lint, format check, typecheck, tests, content checks and the build. Use Node 22 (`.nvmrc`).
- `npm run play:local` plays the real game with in-memory players, no database. Progress is lost when it stops.
- `npm test` skips the PostgreSQL suites when no test database is configured. Say so when you report results. Setup: `docs/LOCAL_BACKEND_HANDOFF.md`.
- `npm run test:e2e` runs the browser tests. Run it when pages, auth or the proxy change.
- `unity test unity/CodeDungeon --mode EditMode`, then `--mode PlayMode`. The project must not be open in an Editor. CI doesn't run these, so run them locally when Unity files change.

Work on `claude/tender-cerf-ooekni`. Don't commit to or merge into `main`, and never force-push. A PR is not a deployment.

## Read when the task needs it

| Task | Read |
|---|---|
| Unity world | `docs/UNITY_WORLD_ARCHITECTURE.md`, `docs/UNITY_INTEGRATION_PLAN.md`; results so far in `docs/UNITY_SLICE_REPORT.md` |
| Server actions, auth, data | `docs/API_CONTRACTS.md`, `docs/auth-design.md`, `docs/DATA_MODEL.md` |
| Hosting | `docs/cloud-plan.md` |
| Curriculum | `docs/CONTENT_QUALITY_STANDARD.md` |
| Look and feel | `docs/VISUAL_DIRECTION.md`, `docs/DESIGN_SYSTEM.md` |
| Why something is the way it is | Search `docs/decision.md` for the `DEC-` entry |

`docs/00_TO_100.md` and `docs/PRODUCT_BLUEPRINT_AND_MASTER_PROMPT.md` are the original product specification. Use them for product intent, not current state. When docs and code disagree, trust the code and correct the doc.

## Confirmed product constraints

- Product name: **Code Dungeon**.
- Python Fundamentals is the first learning path; the core supports subject-specific content packs.
- Prototype: 25 meaningful levels; the data model supports at least 100 per path and more subjects later.
- Accounts/login, saved progress, quests and a real leaderboard are required for the MVP.
- Single-player first. Do not build multiplayer yet.
- Learning content must be accurate and reviewed/tested; gamification cannot substitute for teaching.
- Visual direction: richly illustrated atmospheric fantasy exploration, distinct biomes, hand-drawn quest/reward items, restrained ornate frames, gold/teal/earth accents, modern readable UI. Not generic SaaS, not exclusively retro pixel art.

## Engineering rules

- Preserve existing work: audit before rewriting, and make one reviewable, reversible change at a time.
- Keep curriculum/content separate from rendering and game rules.
- Keep progression/scoring logic independently testable and server-trusted. Add tests with domain logic and content.
- Make the map/content scalable; do not hardcode 25 nodes as 25 unrelated UI branches.
- Unity is presentation only: it holds no secrets, writes no progress and awards nothing. Lessons and challenges stay in the DOM.
- Reuse mature open-source packages and managed services. Avoid unnecessary microservices, GPUs, Kubernetes, custom authentication, vector databases, AI orchestration, or heavy 3D beyond the approved Unity client.
- Arbitrary learner Python must not run unsandboxed on the app server. Without a suitable sandbox, ship deterministic challenge formats and clearly defer code execution.
- Use original learning content with source references, reviewed answer keys and tests.
- Do not copy proprietary artwork, game logos, characters or UI assets. Record asset licenses/provenance in `docs/ASSETS.md`.
- No fake players, metrics or code execution, and no decorative controls posing as working features.

## Security and spending

- Never commit real `.env` files, API keys, passwords, service-role keys or cloud credentials. Review the diff for secrets before committing.
- Do not print secret values; inspect variable names/presence only.
- Do not trust client-supplied score, XP, user ID, role, unlocks or achievement awards.
- Enforce ownership server-side/database-side; test cross-user isolation.
- Do not attach broad credentials to an unreviewed MCP server.
- The owner’s `$100` is **Claude Cloud session credits**, not production hosting/database money. Verify expiry in the UI. Do not assume any cloud provider is selected for production.
- Do not provision or modify billable external resources until the provider, resources and estimated cost are documented and explicitly approved.
- Do not delete existing external resources or production data as cleanup without explicit approval.

## Reporting and decisions

Report what you ran and its real result, including failures, skipped checks, mocks, and any new risk, external service or cost. Distinguish verified behavior, incomplete behavior, mocks and new implementation. Never claim a feature works without a reproducible check. Update the docs when verified reality or an owner-approved decision changes.

If the repository or docs answer a question, find it instead of asking the owner. If a decision remains genuinely ambiguous, record the alternatives and a recommendation, and continue non-billable work that doesn't depend on it. Ask the owner before destructive operations, production data impacts, credential permission changes, public release or billable infrastructure provisioning.
