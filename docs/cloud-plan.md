# Code Dungeon — hosted staging plan (for owner approval)

- **Status:** **Option A APPROVED for Mumbai (DEC-022, 18 October 2026).** The Supabase project exists since 25 December 2026; nothing else does (§11).
- **Original status (October 2026):** PROPOSAL. Nothing in this document had been created. No account, project, key or paid resource exists. Each resource below needs the owner's explicit approval, and most need the owner to create the account themselves.
- **Purpose:** this is Phase 7 of `docs/PHASE_6_REPORT.md` §8: a private hosted staging environment. It is the first time real Google sign-in, real Supabase email and real account deletion can be verified (R-47, R-51), and the first check of the database roles on a managed host (R-44).
- **Setup steps:** §11 (added 25 December 2026) is the order to follow. It starts with GitHub sign-in and email links through Gmail, which need no domain.
- **Pricing date:** 25 December 2026 for Supabase, Vercel, Resend and Google (first read 18 October 2026; the figures below had not changed), from the official pages listed in §9. Prices and limits change, so re-check them on the day you approve.
- **Rules this follows:** `CLAUDE.md` § Security and spending; `docs/EXECUTION.md` (cloud-plan requirement); DEC-009 (Supabase Auth: Google plus magic link); DEC-013 (Supabase and Vercel intended, nothing provisioned); DEC-015 (account deletion needs a server-only key).

## 1. What would exist

| # | Resource | Provider | Name (proposed) | Region (proposed) | Used for |
|---|---|---|---|---|---|
| 1 | Supabase organisation and project | Supabase | `code-dungeon-staging` | `ap-south-1` (Mumbai) | Auth (Google OAuth, magic link) and PostgreSQL 15+ for game data |
| 2 | Vercel project | Vercel | `code-dungeon-staging` | functions in `bom1` (Mumbai), next to the database | Hosts the Next.js app from branch `claude/tender-cerf-ooekni` |
| 3 | Google Cloud project and OAuth client (web) | Google | `code-dungeon-staging` | global | "Sign in with Google" through Supabase |
| 4 | Transactional email sender | Resend (alternatives: AWS SES, Postmark, Brevo) | API key `code-dungeon-staging-smtp` plus a sending domain the owner controls | n/a | Magic-link and confirmation emails through Supabase custom SMTP |

**Region assumption:** Mumbai is suggested because the laptop's locale suggests India. The launch jurisdictions are still undecided (DEC-010, R-49). If learners will mostly be elsewhere, or a jurisdiction needs data kept in a particular place, choose the region before creating anything. Changing a Supabase project's region later means creating a new project and moving the data.

## 2. Two options and the recommendation

| | **A. Free-tier private staging (recommended now)** | **B. Paid tiers (before any public use)** |
|---|---|---|
| Supabase | Free: 500 MB database, 50,000 monthly active users, 5 GB egress, 2 active projects. **Paused after 1 week of inactivity. No automatic backups.** | Pro: from **$25/month**, with $10 compute credit covering one Micro instance. Daily backups kept 7 days. Never paused. Spend cap on by default |
| Vercel | Hobby: **$0**, but **"for personal, non-commercial use"**. 1M function invocations, 100 GB data transfer, 4 h active CPU per month. Can't buy more usage. Vercel Authentication can protect every URL, production included, with one shareable link per account for testers. No password protection | Pro: **$20 per developer seat per month**, including $20 usage credit and 1 TB data transfer. Password protection is $20/project/month extra. Default on-demand budget $200, which can be lowered, with optional auto-pause at 100% |
| Email | Resend Free: 3,000/month, **100/day**, 3 domains | Resend Pro: $20/month for 50,000 emails |
| Google OAuth | Free. With only `openid email profile` scopes, the 100-test-user cap and unverified-app warning don't apply | Same |
| **Monthly estimate** | **$0** | **Low: $45** (Supabase Pro plus 1 Vercel seat, Resend Free). **Moderate: $65** (plus Resend Pro). Optional point-in-time recovery adds $100/month per 7 days of retention |

**Recommendation:** use Option A for a private staging run of a few weeks with the owner and a handful of invited testers, then decide on B before any public launch.

Two caveats the owner must accept or reject:
1. **Vercel Hobby's non-commercial terms.** A private, unpaid playtest is arguably non-commercial, but if Code Dungeon is a commercial venture, use Vercel Pro ($20/month) from the start. This is the owner's call; the plan doesn't assume it.
2. **Supabase Free has no backups and pauses after a week of inactivity.** That's acceptable for staging data that can be lost, and not acceptable for real learners' progress.

**What is variable:**
- Supabase Pro bills compute hourly, plus overage above the included quota (MAU beyond 100,000 at $0.00325 each, disk beyond 8 GB at $0.125/GB, egress beyond 250 GB at $0.09/GB). Staging stays far below all of these.
- Vercel Pro charges usage beyond the $20 credit.

**Alerts vs hard caps:**
- Supabase's Pro spend cap is a hard cap on overage while it stays on. Keep it on.
- Vercel's on-demand budget sends alerts by default and becomes a hard stop only if "pause projects" is enabled. Set the budget to $10 and enable the pause.
- The Free and Hobby tiers can't incur charges.

## 3. Secrets and configuration

Set every value in the Vercel project's environment settings (Production and Preview), **never in the repository, chat or logs**. The names come from `.env.example`.

| Variable | Value source | Secret? | Notes |
|---|---|---|---|
| `AUTH_MODE` | `supabase` | no | |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase › Project settings › API | no (public) | `https://<ref>.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase › API keys › publishable | no (public by design) | Starts `sb_publishable_` |
| `SUPABASE_SECRET_KEY` | Supabase › API keys › secret | **yes, server only** | Used only for account deletion (DEC-015). Never use a `NEXT_PUBLIC_` name for it: the app refuses to start. Owner holds it. Rotate it if exposed |
| `AUTH_METHODS` | `github,email` | no | Sign-in methods to offer: `github`, `google`, `email`. Each must also be on in Supabase. Empty means `github,email`; an unknown name stops the server |
| `APP_URL` | the Vercel staging URL | no | Must be https (`config:check` enforces this) |
| `DATABASE_URL` | Supabase › Connect › **shared pooler, transaction mode** (port 6543) | **yes** | Must include `?sslmode=verify-full`: the driver (postgres 3.4.9) encrypts with `require` but does not check the server's certificate. Its password is the database password |
| `DATABASE_CA_CERT` | Supabase › Database settings › SSL configuration › download certificate | no | The certificate's PEM text, not a path. Supabase signs its database certificates with its own authority, so `verify-full` is expected to fail without it. Confirm on the real project |
| `DATABASE_PREPARE` | `false` | no | Required behind the transaction pooler, which doesn't support prepared statements |
| `DATABASE_POOL_MAX` | `1` | no | One connection per serverless instance (Supabase's guidance for serverless) |
| `CONTENT_RELEASE` | `development` for private staging; `public` for any public release | no | 0 of 25 levels are human-reviewed (DEC-011), so `public` would serve no levels yet |
| `SITE_PUBLIC` | empty on staging; `true` only on the public site | no | Anything else makes `robots.txt` turn search engines away |
| `WORLD_CLIENT` | empty; `on` once a Unity build is in `public/unity/world` | no | Offers the optional 3D world at `/play/world` |
| `DEV_AUTH_SECRET` | **not set** | — | The development sign-in is refused in production builds |

Before every deployment, run `npm run config:check` with the deployment's variables. It reports problems by name only, never values, and exits 1 on any error. The server runs the same check when it starts (`src/instrumentation.ts`) and refuses to start on an error, unless `APP_URL` is on localhost and it isn't running on Vercel.

## 4. Database setup

1. **Connections:**
   - Vercel functions use IPv4, and Supabase's direct connection is IPv6-only unless you buy the IPv4 add-on. So the app uses the **shared pooler in transaction mode (port 6543)**.
   - Every query the app runs is inside a transaction (`scoped()` in `src/services/postgres-player-store.ts`). So `SET LOCAL ROLE` and `set_config(..., true)`, which only last for one transaction, behave correctly through that pooler.
   - The DB test suite passes with `DATABASE_PREPARE=false` locally (63/63). That proves the driver setting, not the pooler itself.
2. **Turn off the Data API first.** The app never uses Supabase's REST or GraphQL data endpoints. In the Supabase dashboard, open Integrations › Data API and turn **Enable Data API** off, before running migrations. Migration 0006 also revokes every privilege the API roles (`anon`, `authenticated`, `service_role`) hold on Code Dungeon objects, and their defaults for future objects. That way the publishable key can never reach our tables or `SECURITY DEFINER` functions even if the Data API is turned back on. Source: https://supabase.com/docs/guides/api/hardening-data-api
3. **Migrations (0001–0008):**
   - Run them from the laptop over the **shared pooler in session mode (port 5432)**, as the project's `postgres` user: the commands are in §11, step 2. The URL must end in `?sslmode=verify-full`.
   - Migrations run once each, in their own transaction, behind an advisory lock. Re-running is a no-op.
4. **R-44 check: must pass before the app is pointed at the project.** Supabase's `postgres` role is not a superuser. Run these as that role and record the results:

   ```sql
   SELECT rolname, rolsuper, rolbypassrls FROM pg_roles WHERE rolname IN ('postgres', 'code_dungeon_app');
   BEGIN; SET LOCAL ROLE code_dungeon_app; SELECT current_user; ROLLBACK;  -- must print code_dungeon_app
   SELECT has_function_privilege('code_dungeon_app', 'leaderboard_page(text, integer, integer)', 'EXECUTE');
   ```

   - If `SET LOCAL ROLE` is refused, the connecting role is missing membership of `code_dungeon_app`. PostgreSQL 16+ doesn't give a role's creator the right to `SET` to it unless that is granted explicitly. **This was the case on the staging project (PostgreSQL 17.12, checked 25 December 2026).** Migration 0008 grants the connecting role membership with `SET`. The same grant, tried there on a throwaway role in a rolled-back transaction, allowed the switch and row-level security applied.
   - CI runs `tests/db` on PostgreSQL 17, the staging project's major version.
5. **Backups:** Free has none, and Pro keeps daily backups for 7 days. Before moving staging data anywhere important, take a `pg_dump` over the session pooler.

## 5. Sign-in configuration

| Where | Setting |
|---|---|
| GitHub › Settings › Developer settings › OAuth apps | Name "Code Dungeon (staging)". Homepage URL = `APP_URL`. **Authorization callback URL:** `https://<ref>.supabase.co/auth/v1/callback`. Device Flow off |
| Supabase › Auth › Providers › GitHub | The client ID and client secret from GitHub. The owner pastes the secret here only |
| Google Cloud › OAuth consent screen (**not used on staging**, DEC-025) | External. App name "Code Dungeon (staging)". Scopes `openid`, `email` and `profile` only. Support email: the owner's |
| Google Cloud › Credentials › OAuth client (Web) | **Authorised redirect URI:** `https://<ref>.supabase.co/auth/v1/callback`. Google returns to Supabase, not to the app |
| Supabase › Auth › Providers › Google | The client ID and client secret from Google. The client secret is a secret; the owner pastes it here only |
| Supabase › Auth › URL configuration | Site URL = `APP_URL`. Redirect allow-list = `APP_URL/auth/callback**` (the app adds `?next=…`, so the exact address alone doesn't match) |
| Supabase › Auth › Email | Custom SMTP. Staging: Gmail, host `smtp.gmail.com`, port `587`, username and sender = the full Gmail address, password = a Google app password (needs 2-Step Verification). Later: Resend. The built-in sender allows **2 emails/hour, only to project team members**, and is not for production. Custom SMTP starts at 30/hour in Supabase; raise it on the Rate Limits page if needed |
| Supabase › Auth › Email templates (magic link) | Keep the default `{{ .ConfirmationURL }}` (PKCE flow, lands on `/auth/callback`). Don't link to a `token_hash` route: `/auth/confirm` was removed because opening such a link signed any visitor in to the sender's account |
| Supabase › Auth | Require confirmed email (Code Dungeon already refuses unverified users) |

## 6. Verification after setup (records go in a new report)

1. Run `npm run config:check` with the deployment variables: no errors.
2. Run `npm run smoke -- https://<staging-url>`. It is read-only and needs no credentials, and must pass all 16 checks. Behind Vercel's deployment protection, add `VERCEL_AUTOMATION_BYPASS_SECRET` (Vercel › Deployment Protection › Protection Bypass for Automation) to `.env.staging.local` and run `node --env-file=.env.staging.local --import tsx scripts/smoke.ts https://<staging-url>`. The secret is sent only to that address. The GitHub workflow `staging-smoke.yml` has no secret, so it works only on a site without protection. Against the local production build in Supabase mode it passed 15/15 on 18 October 2026; the 16th, `GET /api/health` (database reachable and migrated), was added later and has not run against a server yet.
3. Do the real-provider journeys by hand: the same ones as `e2e/supabase-auth.spec.ts`.
   - GitHub sign-in and onboarding.
   - An email link sent to a tester's address: check that it arrives, and whether it lands in spam.
   - An unverified email is refused.
   - Magic link with a hostile `next`.
   - Sign-out.
   - Account deletion, which removes both the game rows and the Supabase user.

   Record the results. Until then, R-47 and R-51 stay open.
4. Run the R-44 queries (§4.4).

## 7. Data and privacy

- **Code Dungeon tables store:**
  - handle, leaderboard visibility, auth provider and subject
  - the age-check policy id and time (no birth date)
  - learning progress, XP ledger and totals
  - submissions (answers and feedback)
  - game state
  - rate-limit counters (identity and sign-in-link buckets hold only a hash; a hash of an email address can still be matched by someone who guesses the address)
- **No email address** is stored in Code Dungeon's tables. Supabase Auth keeps the email in its own `auth.users`.
- **Deletion:** players delete their own accounts in Profile. One transaction removes all game rows and the Supabase user (DEC-015). An under-13 answer at onboarding also deletes the Supabase user just created; if that fails, the page says so and the log records it without identifying the person. Rate-limit rows age out within a day.
- **Open before public use:** launch jurisdictions and the age and consent rules (DEC-010, R-49); a privacy notice and terms; and whether the answer-key checklist moves to a private repository (R-53).

## 8. Rollback and cleanup

| Resource | How to remove | What is lost or costs |
|---|---|---|
| Vercel project | Project › Settings › Delete | The deployments; no data. $0 on Hobby; a Pro seat is billed until removed |
| Supabase project | Project settings › Delete project (irreversible) | **All staging data and auth users.** Pause instead to keep the data (Free only) |
| Google OAuth client | Google Cloud › Credentials › delete client (or delete the project) | Google sign-in stops |
| Resend | Revoke the API key; remove the domain | Emails stop |
| App rollback | Vercel › Deployments › promote the previous deployment | Migrations are additive, so an older build runs on a newer schema |

Deleting anything that holds data needs the owner's explicit approval (`CLAUDE.md`).

## 9. Sources (read 18 October 2026; Supabase, Vercel, Resend and Google pages re-read 25 December 2026)

- Supabase pricing: https://supabase.com/pricing
- Supabase connecting to Postgres (poolers, IPv4, prepared statements, serverless): https://supabase.com/docs/guides/database/connecting-to-postgres
- Supabase custom SMTP and built-in sender limits: https://supabase.com/docs/guides/auth/auth-smtp
- Vercel pricing (Hobby terms, Pro, spend management): https://vercel.com/pricing
- Vercel deployment protection, shareable links and function regions (25 December 2026): https://vercel.com/docs/deployment-protection, https://vercel.com/docs/deployment-protection/methods-to-bypass-deployment-protection/sharable-links, https://vercel.com/docs/functions/configuring-functions/region
- Resend's own-domain requirement (25 December 2026): https://resend.com/docs/knowledge-base/403-error-resend-dev-domain
- Resend pricing: https://resend.com/pricing
- Google OAuth testing status, user cap and basic-scope exception: https://support.google.com/cloud/answer/15549945

## 10. Owner checklist

1. Choose **Option A** (free, private staging) or **B** (paid), and confirm the Vercel Hobby non-commercial point.
2. Confirm the **region**, or name the launch jurisdictions first (DEC-010).
3. **Create the accounts yourself:** Supabase organisation, Vercel account, Google Cloud project, Resend account and a sending domain you control. Claude must not create accounts or handle passwords.
4. Paste the secrets (`SUPABASE_SECRET_KEY`, `DATABASE_URL`, Google client secret, SMTP key) **only into the provider dashboards**, never into chat or the repository.
5. On paid plans, set spending limits: Supabase spend cap on; Vercel budget $10 with pause.
6. Approve the staging verification run (§6), and say who the testers are (at most a few people while content is unreviewed).
7. Still pending, separately: human content review (DEC-011) and DEC-014 (leaderboard opt-in).

## 11. Staging setup, step by step

Done so far: step 0, and the Supabase project in step 1 (created by Claude on 25 December 2026 through the owner's Supabase connection, Free plan, $0). Step 2 was done on 27 December 2026 (results below). Steps 3 to 6 were set up on 27 December 2026: GitHub and email are on in Supabase, and the Vercel project exists. Its protection covers All Deployments, and its variables apply to Production only. Next: the first deploy, then step 7. The Data API is still on. Each step says who does it.

**Approved by the owner on 27 December 2026 (DEC-025): GitHub sign-in plus email links sent through Gmail.** The owner can't use Google Cloud. Resend only emails other people from a domain you own and have verified, so it waits for a domain. If only one of the two is ready, set `AUTH_METHODS` to that one, so testers aren't shown a method that doesn't work.

| Stage | Adds | Cost |
|---|---|---|
| 1. Private staging | Supabase Free, Vercel Hobby, GitHub OAuth app, a Gmail account for sending | $0 |
| 2. Email from our own domain | A domain, Resend Free, custom SMTP | The domain's yearly price (not quoted here; check the registrar). Resend $0 |
| 3. Before real learners | Supabase Pro ($25/month), Vercel Pro ($20/month) | $45/month before tax, plus the domain |

### Steps for stage 1

| # | Who | Step |
|---|---|---|
| 0 | Claude, in the repository. **Done 25 December 2026; not yet tried on Vercel** | Add `vercel.json` with `"regions": ["bom1"]`: Vercel's default is Washington, D.C., far from a Mumbai database. Let `npm run smoke` send Vercel's `x-vercel-protection-bypass` header from an environment variable, so it can check a protected site |
| 1 | Project: Claude (**done**). Settings: owner | Supabase: create `code-dungeon-staging` in Mumbai (`ap-south-1`). Free allows 2 active projects. Reset the database password and save it. Turn the Data API off and SSL enforcement on. Download the database certificate |
| 2 | Owner made the file, Claude ran the migrations (**done 27 December 2026**) | Put `DATABASE_URL` (session pooler) and `DATABASE_CA_CERT` (the certificate text in double quotes) in a new git-ignored file, `.env.staging.local`; keep them out of `.env.local`, which local play uses. Run `node --env-file=.env.staging.local --import tsx scripts/db/migrate.ts`, again with `--status`, then the R-44 role check (§4). Stop here if the role check fails |
| 3 | Owner | GitHub: create the OAuth app, then paste its ID and secret into Supabase. Gmail: create a separate account, turn on 2-Step Verification, create an app password and enter it in Supabase's SMTP settings (§5) |
| 4 | Owner | Vercel: import the GitHub repository as `code-dungeon-staging`. Set the variables in §3 for **Production only**, Node.js **22.x**, and the production branch to `claude/tender-cerf-ooekni`; `main` doesn't hold the app yet. The first import may try to build `main`: ignore that build |
| 5 | Owner | Vercel › Deployment Protection: choose **All Deployments**: the default, Standard Protection, leaves the production address public. Do this before sharing any address |
| 6 | Owner | Until `APP_URL` is set, every page shows an error on purpose: the server refuses to start with settings missing. Set `APP_URL` to the address Vercel gives, set the Site URL and redirect list in Supabase to match (§5), and redeploy |
| 7 | Both | Run the checks in §6 and record the results |
| 8 | Owner | Create the one shareable link and send it to the testers. Delete it when the run ends |

### Database results (staging, 27 December 2026)

Checked from the laptop through the transaction pooler (port 6543, prepared statements off, one connection), with test data in a transaction that was rolled back:

- Migrations 0001–0008 applied. The first run timed out while connecting and changed nothing; the second applied all eight.
- The role switch works, and ends with the transaction.
- One player can't see, change or add another player's rows. With no player set, no rows are visible.
- The app role can't edit the XP ledger or totals, or read the rate-limit table or Supabase's users.
- `verify-full` works with the downloaded certificate. An unrelated authority is refused, and so is Node's own list, so `DATABASE_CA_CERT` is needed on Vercel. (A machine with `NODE_USE_SYSTEM_CA=1` and the certificate installed connects without it.)
- Unencrypted logins are refused (SSL enforcement is on).
- **The Data API is still on.** With the publishable key it refused `players`, `schema_migrations` and `leaderboard_records`, and the API roles hold no privilege on any table or function. Turn it off anyway.
- Supabase's security advisor: one warning, `app_current_player` has no fixed `search_path`. Low risk: it calls only built-in functions and runs with the caller's rights. One notice, `account_rate_limits` has no policy, is intended (0005).

### Not known until it is tried

- Whether Gmail delivers the sign-in emails, or marks them as spam.
- Whether GitHub's redirect back to `/auth/callback` keeps a tester's shareable-link access. If it doesn't, testers need Vercel accounts or the site needs another gate.
- Whether the Hobby plan's limits, which other projects on the same Vercel account share, are enough. A few testers should stay far below them.

### Owner decisions

1. **Decided (DEC-025):** GitHub and email links through Gmail, stage 1 as above.
2. Confirm that staging is still personal and non-commercial (R-60; the Hobby wording was read in October and not found again on the pages re-read in December, so check it when you sign up). If not, use Vercel Pro from the start, at $20/month.
3. Who the testers are. They should be 13 or older and know that the lessons are not human-reviewed yet and that their progress may be lost.
