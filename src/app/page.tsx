import Link from "next/link";
import { getPathOverviews } from "@/services/content-overview";
import { Icon } from "@/ui/art/icons";
import { ZoneScene } from "@/ui/art/zone-scene";
import { plural } from "@/ui/labels";
import { PublicHeader } from "@/ui/public-header";

/** Public doorway into the game: real counts for the current content release, nothing per player. */
export default function Landing() {
  const paths = getPathOverviews();
  const python = paths.find((p) => p.id === "python-fundamentals");
  const open = !!python && python.published > 0;

  return (
    <>
      <PublicHeader>
        <Link className="btn" href="/sign-in">
          Sign in
        </Link>
      </PublicHeader>
      <main id="main" className="page stack-l">
        <section
          className="hero hero--tall"
          aria-labelledby="landing-title"
          data-zone="overgrown-gate"
        >
          <ZoneScene theme="overgrown-gate" />
          <div className="hero__body">
            <p className="eyebrow">A learning game · Python Fundamentals</p>
            <h1 id="landing-title">Learn to code by exploring the dungeon</h1>
            <p className="muted" style={{ fontSize: "var(--text-l)" }}>
              {open
                ? `Explore ${plural(python.zones, "zone")} of real lessons and challenges checked on the server. Clear checkpoints, survive encounters, complete quests and keep every bit of progress.`
                : "The dungeon is not open yet. No levels can be played today."}
            </p>
            {open && (
              <div className="row">
                <Link className="btn btn--primary btn--lg" href="/sign-in">
                  Begin your expedition <Icon name="arrow-right" size={20} />
                </Link>
              </div>
            )}
          </div>
        </section>

        {open && (
          <section className="ledger" aria-label="What is in the game today">
            <div className="ledger__item">
              <div className="ledger__value">{python.published}</div>
              <div className="ledger__label">
                playable {python.published === 1 ? "level" : "levels"} in{" "}
                {plural(python.zones, "zone")}
              </div>
            </div>
            <div className="ledger__item">
              <div className="ledger__value">{python.challengeFormats}</div>
              <div className="ledger__label">challenge formats, judged on the server</div>
            </div>
            <div className="ledger__item">
              <div className="ledger__value">
                {python.quests} · {python.achievements}
              </div>
              <div className="ledger__label">quests · achievements</div>
            </div>
          </section>
        )}

        {python && python.withheld > 0 && (
          <p className="notice-box">
            <Icon name="info" size={18} />
            <span>
              {plural(python.withheld, "level")} {python.withheld === 1 ? "is" : "are"} written but
              closed until a person has reviewed {python.withheld === 1 ? "it" : "them"}.
            </span>
          </p>
        )}

        {python && python.awaitingHumanReview > 0 && (
          <p className="notice-box">
            <Icon name="info" size={18} />
            <span>
              In development. {python.awaitingHumanReview} of {python.published} levels were checked
              by an AI agent and automated tests (every example was run with real Python); human
              review is still pending.
            </span>
          </p>
        )}
      </main>
    </>
  );
}
