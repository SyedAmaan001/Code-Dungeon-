"use client";
/** What the server answered: right or wrong, what changed, or why nothing was counted. */
import type { Notice, SubmitView } from "@/services/presenter";
import { Icon, type IconName } from "../art/icons";
import { InlineText } from "../rich-text";

const NOTICE_ICON: Partial<Record<Notice["kind"], IconName>> = {
  xp: "gem",
  level_completed: "check",
  level_mastered: "star",
  level_unlocked: "arrow-right",
  life_lost: "heart-empty",
  encounter_defeated: "alert",
  encounter_won: "crown",
  checkpoint: "flag",
  quest_activated: "scroll",
  objective_met: "check",
  quest_completed: "scroll",
  achievement: "star",
  item: "collection",
  encounter_started: "swords",
  sync: "info",
};

/** `links={false}` in the 3D world, where following one would leave the game mid-fight. */
export function Notices({ notices, links = true }: { notices: Notice[]; links?: boolean }) {
  if (!notices.length) return null;
  return (
    <ul className="notices">
      {notices.map((n, i) => (
        <li key={i} className={`notice notice--${n.kind}`}>
          <Icon name={NOTICE_ICON[n.kind] ?? "info"} size={16} />
          <span>{links && n.href ? <a href={n.href}>{n.text}</a> : n.text}</span>
        </li>
      ))}
    </ul>
  );
}

export function Feedback({
  result,
  onRetry,
  links,
}: {
  result: SubmitView;
  onRetry?: () => void;
  links?: boolean;
}) {
  switch (result.status) {
    case "evaluated": {
      const fb = result.feedback;
      return (
        <div className={`feedback feedback--${result.correct ? "correct" : "incorrect"}`}>
          <p className="feedback__head">
            <Icon name={result.correct ? "check" : "x"} size={22} />
            {result.correct ? "Correct" : "Not quite"}
            {result.duplicate && <span className="badge">already counted</span>}
          </p>
          <p>
            <InlineText text={fb.message} />
          </p>
          {fb.detail && (
            <p className="muted">
              <InlineText text={fb.detail} />
            </p>
          )}
          {fb.explanation && (
            <p className="feedback__explanation">
              <InlineText text={fb.explanation} />
            </p>
          )}
          <Notices notices={result.notices} links={links} />
        </div>
      );
    }
    case "not_counted":
      return (
        <div
          className={`feedback feedback--${result.feedback.tone === "error" ? "error" : "invalid"}`}
        >
          <p className="feedback__head">
            <Icon name="info" size={20} /> Not counted
          </p>
          <p>{result.feedback.message}</p>
        </div>
      );
    case "rejected":
      return (
        <div className="feedback feedback--invalid">
          <p className="feedback__head">
            <Icon name="alert" size={20} /> Not sent
          </p>
          <p>{result.message}</p>
        </div>
      );
    case "signed_out":
      return (
        <div className="feedback feedback--error">
          <p className="feedback__head">
            <Icon name="lock" size={20} /> Signed out
          </p>
          <p>
            Your session ended. <a href="/sign-in">Sign in again</a> to keep playing; nothing was
            counted.
          </p>
        </div>
      );
    case "rate_limited":
      return (
        <div className="feedback feedback--invalid">
          <p className="feedback__head">
            <Icon name="alert" size={20} /> Slow down
          </p>
          <p>Too many answers in a short time. Wait a moment and try again.</p>
        </div>
      );
    case "error":
      return (
        <div className="feedback feedback--error">
          <p className="feedback__head">
            <Icon name="alert" size={20} /> Something went wrong
          </p>
          <p>
            Your answer could not be checked (the connection may have dropped). Sending the same
            answer again is safe: it will not be counted twice. A changed answer counts as a new
            one.
          </p>
          {onRetry && (
            <div>
              <button type="button" className="btn" onClick={onRetry}>
                Retry
              </button>
            </div>
          )}
        </div>
      );
  }
}
