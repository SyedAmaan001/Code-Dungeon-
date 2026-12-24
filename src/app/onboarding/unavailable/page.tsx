import type { Metadata } from "next";
import Link from "next/link";
import { PublicHeader } from "@/ui/public-header";

export const metadata: Metadata = { title: "Account not available" };
export const dynamic = "force-dynamic";

/** Where a visitor lands, signed out, after onboarding refused them (src/app/actions/account.ts). */
export default async function OnboardingUnavailablePage({
  searchParams,
}: {
  searchParams: Promise<{ removed?: string }>;
}) {
  const removed = (await searchParams).removed === "1";
  return (
    <>
      <PublicHeader />
      <main id="main" className="auth">
        <div className="auth__card frame stack">
          <h1 style={{ fontSize: "var(--text-2xl)" }}>We can&apos;t create an account</h1>
          <p className="muted">
            Code Dungeon accounts are not available for you right now.{" "}
            {removed
              ? "No account was created and nothing you entered was saved. You are signed out."
              : "No adventurer was created and you are signed out, but we could not remove your sign-in just now, so our sign-in service may still hold your email address."}
          </p>
          <Link className="btn" href="/">
            Return to the gate
          </Link>
        </div>
      </main>
    </>
  );
}
