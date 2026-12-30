"use client";
/**
 * The level room's work area: one challenge at a time, answer submission, feedback and
 * progressive hints. The server decides everything (use-challenges.ts).
 */
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { PublicChallenge } from "@/learning/projection";
import { Icon } from "../art/icons";
import { CHALLENGE_TYPE_LABEL } from "../labels";
import { InlineText } from "../rich-text";
import { AnswerInput } from "./answer-inputs";
import { Feedback, Notices } from "./feedback";
import { useChallenges, type ChallengeProgress } from "./use-challenges";

interface Props {
  levelId: string;
  challenges: PublicChallenge[];
  progress: Record<string, ChallengeProgress>;
  /** Challenges solved in the active encounter run (null when the level is not an encounter). */
  solvedThisRun: string[] | null;
  encounterOpen: boolean;
}

export function ChallengePanel({
  levelId,
  challenges,
  progress,
  solvedThisRun,
  encounterOpen,
}: Props) {
  const firstOpen = Math.max(
    0,
    challenges.findIndex((c) => !progress[c.id]?.correct),
  );
  const [selected, setSelected] = useState(firstOpen);
  const work = useChallenges(levelId, challenges, progress);
  const { drafts, results, missing, hintNotices, hintError, pending, busy, solved } = work;
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const panelRef = useRef<HTMLDivElement>(null);
  const submitRef = useRef<HTMLButtonElement>(null);
  const focusPanel = useRef(false);

  // "Next challenge" replaces the panel, including the button that had focus.
  useEffect(() => {
    if (!focusPanel.current) return;
    focusPanel.current = false;
    panelRef.current?.focus();
  }, [selected]);

  const challenge = challenges[selected]!;
  const result = results[challenge.id];
  // Run state comes from the server (refreshed after every answer), never guessed locally.
  const solvedRun = (id: string) => !!solvedThisRun?.includes(id);

  const submit = () => work.submit(challenge.id);

  /** Retry disappears once clicked, so focus moves to the submit button first. */
  function retry() {
    submitRef.current?.focus();
    submit();
  }

  function onTabKey(e: KeyboardEvent<HTMLButtonElement>, index: number) {
    const last = challenges.length - 1;
    const next =
      e.key === "ArrowRight"
        ? index === last
          ? 0
          : index + 1
        : e.key === "ArrowLeft"
          ? index === 0
            ? last
            : index - 1
          : e.key === "Home"
            ? 0
            : e.key === "End"
              ? last
              : null;
    if (next === null) return;
    e.preventDefault();
    setSelected(next);
    tabRefs.current[next]?.focus();
  }

  const revealed = work.revealed(challenge.id);
  const hintsLeft = work.hintsLeft(challenge.id);
  const panelId = `challenge-panel-${selected}`;
  const isSolved = solved(challenge.id);

  return (
    <section className="frame frame--ornate stack" aria-labelledby="challenges-title">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h2 id="challenges-title">Challenges</h2>
        <span className="dim">
          {challenges.filter((c) => solved(c.id)).length} of {challenges.length} solved
        </span>
      </div>

      <div className="tabs" role="tablist" aria-label="Challenges in this level">
        {challenges.map((c, i) => {
          const done = solved(c.id);
          const runDone = solvedThisRun ? solvedRun(c.id) : done;
          return (
            <button
              key={c.id}
              ref={(el) => {
                tabRefs.current[i] = el;
              }}
              type="button"
              role="tab"
              id={`challenge-tab-${i}`}
              aria-selected={i === selected}
              aria-controls={`challenge-panel-${i}`}
              tabIndex={i === selected ? 0 : -1}
              className={runDone ? "tab tab--solved" : "tab"}
              onClick={() => setSelected(i)}
              onKeyDown={(e) => onTabKey(e, i)}
            >
              <span className="tab__mark" aria-hidden="true">
                {runDone ? <Icon name="check" size={16} /> : i + 1}
              </span>
              <span>
                {c.role === "check" ? "Check" : "Exercise"} {i + 1}
                <span className="sr-only">
                  {runDone ? ", solved" : done ? ", solved before this run" : ""}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      <div
        className="challenge"
        role="tabpanel"
        id={panelId}
        ref={panelRef}
        tabIndex={-1}
        aria-labelledby={`challenge-tab-${selected}`}
        key={challenge.id}
      >
        <div className="challenge__meta">
          <span className="badge">{CHALLENGE_TYPE_LABEL[challenge.type] ?? challenge.type}</span>
          {challenge.role === "check" && <span className="badge badge--teal">Knowledge check</span>}
          {!challenge.required && <span className="badge">Optional</span>}
          <span className="badge" title="Difficulty">
            Difficulty {challenge.difficulty} of 3
          </span>
          {isSolved && (
            <span className="badge badge--success">
              <Icon name="check" size={14} /> Solved
            </span>
          )}
        </div>

        <p className="challenge__prompt">
          <InlineText text={challenge.prompt.trimEnd()} />
        </p>

        {isSolved && solvedThisRun && encounterOpen && !solvedRun(challenge.id) && (
          <p className="notice-box">
            <Icon name="swords" size={18} />
            Solved before, but an encounter run needs every required challenge solved within the
            same run. Answer it again for this run.
          </p>
        )}

        <AnswerInput
          challenge={challenge}
          draft={drafts[challenge.id]!}
          onChange={(d) => work.setDraft(challenge.id, d)}
          disabled={pending}
        />

        {missing[challenge.id] && (
          <p className="form-error" role="alert">
            <Icon name="info" size={18} /> {missing[challenge.id]}
          </p>
        )}

        <div className="challenge__actions">
          <button
            type="button"
            ref={submitRef}
            className="btn btn--primary"
            onClick={submit}
            disabled={challenge.type === "code_write"}
            aria-disabled={pending}
            aria-busy={pending}
          >
            {pending && busy === "submit"
              ? "Checking…"
              : isSolved && !(solvedThisRun && encounterOpen && !solvedRun(challenge.id))
                ? "Submit again (practice)"
                : "Submit answer"}
          </button>
          {challenge.hintCount > 0 && (
            <button
              type="button"
              className="btn"
              onClick={() => work.hint(challenge.id)}
              aria-disabled={pending || hintsLeft <= 0}
            >
              <Icon name="lantern" size={18} />
              {pending && busy === "hint"
                ? "Lighting the lantern…"
                : hintsLeft > 0
                  ? `Reveal hint ${revealed.length + 1} of ${challenge.hintCount}`
                  : "No hints left"}
            </button>
          )}
          {selected < challenges.length - 1 && (
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => {
                focusPanel.current = true;
                setSelected(selected + 1);
              }}
            >
              Next challenge <Icon name="arrow-right" size={18} />
            </button>
          )}
        </div>
        {challenge.hintCount > 0 && hintsLeft > 0 && encounterOpen && (
          <p className="dim" style={{ fontSize: "var(--text-s)" }}>
            Hints never cost XP or lives, but a run with hints is not flawless, and a hint stops
            this challenge counting for mastery.
          </p>
        )}

        <div role="status" aria-live="polite">
          {result ? (
            <Feedback result={result} onRetry={pending ? undefined : retry} />
          ) : (
            progress[challenge.id]?.explanation && (
              <div className="feedback feedback--correct">
                <p className="feedback__head">
                  <Icon name="check" size={20} /> You solved this before
                </p>
                <p className="feedback__explanation">
                  <InlineText text={progress[challenge.id]!.explanation!} />
                </p>
              </div>
            )
          )}
        </div>

        {challenge.hintCount > 0 && (
          // Always present, so screen readers announce the first hint too.
          <div className={revealed.length > 0 ? "stack-s" : "sr-only"} aria-live="polite">
            {revealed.length > 0 && (
              <>
                <h3 className="sr-only">Hints</h3>
                <ol className="hints">
                  {revealed.map((h, i) => (
                    <li className="hint" key={i}>
                      <span className="hint__tier">Hint {i + 1}</span>
                      <span>
                        <InlineText text={h} />
                      </span>
                    </li>
                  ))}
                </ol>
                <Notices notices={hintNotices[challenge.id] ?? []} />
              </>
            )}
          </div>
        )}
        {hintError[challenge.id] && (
          <p className="form-error" role="alert">
            {hintError[challenge.id]}
          </p>
        )}
      </div>
    </section>
  );
}
