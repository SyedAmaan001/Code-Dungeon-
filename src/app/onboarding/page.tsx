import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { signOut } from "@/app/actions/auth";
import { getSession } from "@/auth/server";
import { OnboardingForm } from "@/ui/forms/onboarding-form";
import { PublicHeader } from "@/ui/public-header";
import { startPath } from "@/ui/world/config";

export const metadata: Metadata = { title: "Create your adventurer" };
export const dynamic = "force-dynamic";

export default async function OnboardingPage() {
  const session = await getSession();
  if (session.state === "player") redirect(startPath(process.env));
  if (session.state !== "needs_onboarding") redirect("/sign-in");

  return (
    <>
      <PublicHeader />
      <main id="main" className="auth">
        <div className="auth__card frame frame--ornate stack">
          <div className="stack-s">
            <p className="eyebrow">Before you begin</p>
            <h1 style={{ fontSize: "var(--text-2xl)" }}>Create your adventurer</h1>
            <p className="muted">Two quick questions, then the gate opens.</p>
          </div>
          <OnboardingForm />
          <form action={signOut}>
            <button type="submit" className="btn btn--ghost btn--block">
              Sign out
            </button>
          </form>
        </div>
      </main>
    </>
  );
}
