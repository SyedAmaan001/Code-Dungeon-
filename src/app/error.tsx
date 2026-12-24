"use client";
import { Icon } from "@/ui/art/icons";

/**
 * Also shown when the game shell cannot load (e.g. a database outage in play/layout.tsx):
 * play/error.tsx sits inside that layout, so it never sees the layout's own errors.
 */
export default function RootError({
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <main id="main" className="page">
      <div className="frame empty" role="alert" style={{ maxWidth: "36rem", margin: "3rem auto" }}>
        <Icon name="alert" size={36} />
        <h1 style={{ fontSize: "var(--text-2xl)" }}>Something went wrong</h1>
        <p>
          The page could not be loaded. If you have an expedition under way, your saved progress is
          safe. Try again in a moment.
        </p>
        <button type="button" className="btn btn--primary" onClick={() => retry()}>
          Try again
        </button>
      </div>
    </main>
  );
}
