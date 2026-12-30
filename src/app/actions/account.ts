"use server";
/**
 * Onboarding (handle + neutral 13+ age check, DEC-010), profile settings and account
 * deletion. The player id always comes from the verified session, never from the form.
 * Each write is rate-limited per player (or per verified identity before onboarding).
 */
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AGE_POLICY, checkAge } from "@/auth/age";
import { readAdminConfig, type AuthConfig } from "@/auth/config";
import { DEV_PROVIDER, DEV_SESSION_COOKIE } from "@/auth/dev-session";
import { SUPABASE_PROVIDER, type VerifiedIdentity } from "@/auth/identity";
import { getIdentity, playerForAction } from "@/auth/server";
import { endSupabaseSession } from "@/auth/sign-out";
import { deleteSupabaseUser, SupabaseDeleteError } from "@/auth/supabase-admin";
import { identityBucket, playerBucket } from "@/services/postgres-rate-limit";
import { startPath } from "@/ui/world/config";
import { getRuntime } from "@/services/runtime";
import { accountLimit, coded, logFailure, orFallback, SERVER_TROUBLE } from "./support";

/** What the player typed, sent back so the form keeps it after an error. Never stored. */
export interface OnboardingValues {
  handle: string;
  birthMonth: string;
  birthYear: string;
  visible: boolean;
}

export type OnboardingState =
  | { status: "idle" }
  | { status: "error"; message: string; values: OnboardingValues }
  | { status: "too_young" };

/** Discourages immediately re-entering a different birth year (stores no age data). */
const AGE_GATE_COOKIE = "cd_age_gate";

export async function completeOnboarding(
  _prev: OnboardingState,
  formData: FormData,
): Promise<OnboardingState> {
  const text = (name: string) => String(formData.get(name) ?? "");
  const values: OnboardingValues = {
    handle: text("handle"),
    birthMonth: text("birthMonth"),
    birthYear: text("birthYear"),
    visible: formData.get("visible") === "on",
  };
  const failed = (message: string): OnboardingState => ({ status: "error", message, values });
  return orFallback("onboarding", failed(SERVER_TROUBLE), async () => {
    const id = await getIdentity();
    if (id.status !== "signed_in") redirect("/sign-in");
    const { accounts } = getRuntime();
    if (await accounts.playerIdForIdentity(id.identity.provider, id.identity.subject))
      redirect(startPath(process.env));

    const limited = await accountLimit(
      identityBucket(id.identity.provider, id.identity.subject, "onboarding"),
      "onboarding",
    );
    if (limited) return failed(limited);

    const jar = await cookies();
    if (jar.get(AGE_GATE_COOKIE)?.value === "blocked")
      return refuseTooYoung(id.config, id.identity);

    const age = checkAge(values, new Date());
    if (!age.ok) return failed(age.reason);
    if (!age.eligible) {
      jar.set(AGE_GATE_COOKIE, "blocked", {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 24 * 60 * 60,
      });
      return refuseTooYoung(id.config, id.identity);
    }

    const created = await accounts.create({
      handle: values.handle,
      visible: values.visible,
      identity: id.identity,
      ageCheck: { policy: AGE_POLICY.id, at: new Date() },
    });
    if (!created.ok) return failed(`Choose another name: ${created.reason}.`);
    redirect(startPath(process.env));
  });
}

/**
 * Turn away a visitor who is too young. Signing in already created a Supabase user holding
 * their email address, so it is deleted and the session ended. The page they land on says the
 * sign-in was removed only when Supabase confirmed it. A development identity has no such record.
 */
async function refuseTooYoung(
  config: AuthConfig,
  identity: VerifiedIdentity,
): Promise<OnboardingState> {
  if (config.mode !== "supabase" || identity.provider !== SUPABASE_PROVIDER)
    return { status: "too_young" };
  let removed = false;
  try {
    const admin = readAdminConfig(process.env);
    if (!admin) throw coded("no_deletion_key");
    // Checked again right before deleting: never remove the sign-in of an existing player.
    if (await getRuntime().accounts.playerIdForIdentity(identity.provider, identity.subject))
      throw coded("player_exists");
    await deleteSupabaseUser(admin, identity.subject);
    removed = true;
  } catch (err) {
    logFailure("removing the sign-in after an age refusal", err);
  }
  await endSupabaseSession(config);
  redirect(removed ? "/onboarding/unavailable?removed=1" : "/onboarding/unavailable");
}

export type ProfileState =
  { status: "idle" } | { status: "saved" } | { status: "error"; message: string };

export async function updateProfile(
  _prev: ProfileState,
  formData: FormData,
): Promise<ProfileState> {
  return orFallback<ProfileState>(
    "profile update",
    { status: "error", message: SERVER_TROUBLE },
    async () => {
      const player = await playerForAction();
      if (!player) redirect("/sign-in");
      const limited = await accountLimit(playerBucket(player.playerId, "profile"), "profile");
      if (limited) return { status: "error", message: limited };
      const result = await getRuntime().accounts.update(player.playerId, {
        handle: String(formData.get("handle") ?? ""),
        visible: formData.get("visible") === "on",
      });
      if (!result.ok) return { status: "error", message: `Not saved: ${result.reason}.` };
      // The handle and visibility appear across /play, and the form resets to its defaults.
      revalidatePath("/play", "layout");
      return { status: "saved" };
    },
  );
}

export type DeleteAccountState = { status: "idle" } | { status: "error"; message: string };

/**
 * Delete the signed-in player's account (R-46). Requires typing the exact handle and
 * ticking the acknowledgement. The game data and the sign-in identity are deleted in one
 * database transaction: if the identity provider refuses, nothing is deleted. If its answer is
 * lost, the game data stays and the player id is logged so the owner can finish the deletion.
 */
export async function deleteAccount(
  _prev: DeleteAccountState,
  formData: FormData,
): Promise<DeleteAccountState> {
  return orFallback("account deletion", { status: "error", message: SERVER_TROUBLE }, () =>
    deleteSignedInAccount(formData),
  );
}

async function deleteSignedInAccount(formData: FormData): Promise<DeleteAccountState> {
  const player = await playerForAction();
  if (!player) redirect("/sign-in");
  // Generous enough to retry typos; stops a script hammering the identity provider.
  const limited = await accountLimit(playerBucket(player.playerId, "delete"), "delete");
  if (limited) return { status: "error", message: limited };
  if (String(formData.get("confirmHandle") ?? "") !== player.handle)
    return { status: "error", message: `Type your handle, ${player.handle}, exactly to confirm.` };
  if (formData.get("acknowledge") !== "on")
    return {
      status: "error",
      message: "Tick the box to confirm you understand this is permanent.",
    };

  const id = await getIdentity();
  if (id.status !== "signed_in") redirect("/sign-in");
  const admin = readAdminConfig(process.env);
  if (id.identity.provider === SUPABASE_PROVIDER && !admin)
    return {
      status: "error",
      message:
        "Account deletion is not available on this server yet: the server-side deletion key is not configured. Nothing was deleted.",
    };

  let deleted: boolean;
  /** Supabase was asked, and did not clearly refuse: the sign-in may be gone. */
  let signInMayBeGone = false;
  try {
    deleted = await getRuntime().accounts.deleteAccount(player.playerId, async (linked) => {
      // The identity removed must be the one this session signed in with.
      if (
        !linked ||
        linked.provider !== id.identity.provider ||
        linked.subject !== id.identity.subject
      )
        throw coded("identity_mismatch");
      if (linked.provider === SUPABASE_PROVIDER) {
        signInMayBeGone = true;
        await deleteSupabaseUser(admin!, linked.subject);
      } else if (linked.provider !== DEV_PROVIDER) throw coded("unknown_identity_provider");
    });
  } catch (err) {
    if (err instanceof SupabaseDeleteError && err.refused) signInMayBeGone = false;
    if (signInMayBeGone) {
      logFailure("account deletion (outcome unknown)", err, player.playerId);
      return {
        status: "error",
        message:
          "We couldn't confirm that your account was deleted, and part of it may be. Wait a few minutes, then try again.",
      };
    }
    logFailure("account deletion", err);
    return {
      status: "error",
      message: "Your account could not be deleted just now. Nothing was deleted; try again later.",
    };
  }

  if (!deleted) redirect("/onboarding");

  // Signed-in state no longer refers to anything; end the session on this device.
  if (id.config.mode === "supabase") await endSupabaseSession(id.config);
  (await cookies()).delete(DEV_SESSION_COOKIE);
  redirect("/account-deleted");
}
