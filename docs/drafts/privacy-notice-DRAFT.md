# Privacy notice (DRAFT)

> **DRAFT. NEEDS LEGAL REVIEW. NOT PUBLISHED.**
> This is a starting point for the owner and a qualified lawyer. It is not legal advice, does not claim compliance with any law, and must not be shown to players as it stands. Text in **[square brackets]** is an open decision. It describes the code as of 25 December 2026; check it again before use.

**Last updated:** [date] · **Version:** [version]

## Who we are

Code Dungeon is run by [legal name of the person or company], [address], [country]. Contact us about privacy at [email address]. [Data protection officer or local representative, if one is needed.]

## Who can use Code Dungeon

You must be at least 13. [Higher age or parental consent in some countries, once launch countries are chosen.]

When you create your adventurer we ask for your birth month and year. The server uses them once, to check your age. We don't store them. We store only that you passed, which version of the check applied, and when.

If you are too young, no game account is created. A cookie stops another try in the same browser for 24 hours. [What happens to the sign-in record already created: see reviewer note 1.]

## What we store

| Information | Why |
|---|---|
| Your handle (the public name you choose) | To name you in the game, and on the leaderboard if you turn that on |
| Whether you appear on the leaderboard | To follow your choice |
| Which sign-in service you used, and the ID it gives us for you | To connect your sign-in to your game account |
| The age-check result, version and time | To record that the check was passed |
| Levels, attempts, hints used, and whether challenges were solved | To save your progress |
| The result and feedback for each answer you send, but not the answer itself | To avoid counting the same answer twice |
| XP, encounters, checkpoints, quests, achievements and rewards, with times | To run the game |
| Short-lived counts of answers, hints and account changes | To limit abuse |
| When your account and progress records were created and changed | To run the service |

Our game database does not store your email address, and we don't use passwords. Please don't use your real name or email address as your handle.

## Signing in

Sign-in is handled by Supabase. You can sign in with GitHub or with a link sent to your email. [Update if Google sign-in is switched on.] Supabase keeps your email address and sign-in record, and may keep the basic profile details that GitHub sends. [Confirm the exact fields, logs and retention in the live Supabase project.]

## The leaderboard

You appear on the leaderboard only if you choose to. The option is off when you join, and you can change it at any time in your profile. If it is on, other signed-in players can see your handle, XP and rank. They can't see your email address or your answers.

## Cookies

| Cookie | What it does | How long it lasts |
|---|---|---|
| Supabase sign-in cookies | Keep you signed in and complete sign-in safely | [Confirm in the live project] |
| `cd_age_gate` | Set only if the age check is not passed | 24 hours |
| `cd_theme` | Remembers the look you picked, if you change it | 1 year |

The app's code contains no advertising or analytics cookies. [Confirm that hosting adds none. Decide whether a cookie notice or consent is needed.]

## Who else handles your information

- **Supabase:** sign-in and database. [Region: Mumbai, India is approved for private staging only. Confirm for launch.]
- **Vercel:** website hosting. It may process technical data such as IP addresses in its logs. [Confirm what is logged and for how long.]
- **GitHub:** only if you sign in with GitHub.
- **[Email provider]:** sends sign-in emails.

[Contracts with these providers, and rules for sending data between countries.]

[Statement on selling or sharing data, for the owner to confirm. The code contains no feature that does either.]

## How long we keep it

We keep your game account and progress until you delete your account. [Retention for inactive accounts.] [Retention for backups and provider logs.]

Counts used to limit account changes can remain for about a day or longer after deletion, until a later account change by any player clears them. They contain a player ID or a scrambled (hashed) form of your sign-in ID.

## Deleting your account

You can delete your account from your profile. This removes your game account, progress, XP, rewards and leaderboard entry from our database, together with your Supabase sign-in. It can't be undone. [How long copies remain in backups and provider logs.]

If you signed in but never created an adventurer, contact [email address] to have your sign-in removed.

## Your choices and rights

You can change your handle and leaderboard choice in your profile. The game has no data download yet. To ask for a copy of your information, or to have something corrected, contact [email address]. [Rights, response times, legal basis and complaint contacts for each launch country.]

## Security

Access rules in our database are designed to limit each player to their own records. No service can promise perfect security. [How we would tell players about a breach.]

## Changes

[How we will tell players about changes to this notice.]

---

## Notes for the owner and reviewer (remove before publishing)

1. **Sign-in comes before the age check.** With Supabase, someone under 13 has already created a sign-in record, including an email address, before the age check. The app then creates no game account but does not delete that record. Decide whether to ask for age first, delete the record automatically, or both. People who never finish onboarding also have no in-app deletion.
2. **Launch countries are undecided** (DEC-010). They determine the minimum age, consent, legal basis, player rights and data transfer wording.
3. **Leaderboard opt-in** is implemented, but the owner has not confirmed it (DEC-014).
4. **Real providers are untested.** Sign-in and deletion have run only against a mock of Supabase. Deletion also needs a server key; without it, the app refuses and deletes nothing.
5. **Free staging tiers are not a launch setup.** Supabase Free has no backups (R-61), and Vercel Hobby is for non-commercial use (R-60).
6. **Sources in the code:** `db/migrations/`, `src/app/actions/`, `src/auth/`, `src/services/postgres-player-store.ts`, `src/services/postgres-rate-limit.ts`.
