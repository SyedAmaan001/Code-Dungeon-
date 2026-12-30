"use client";
/** The stone panels over the 3D world: a rune's part of the lesson, a fight and the victory. */
import { useEffect, useRef, type ReactNode } from "react";
import type { PublicChallenge, PublicLevel } from "@/learning/projection";
import type { SubmitView } from "@/services/presenter";
import type { RunePart, WorldLevel } from "@/world/levels";
import { Icon } from "../art/icons";
import { CodeBlock } from "../code";
import { formatXp } from "../labels";
import { AnswerInput } from "../level-room/answer-inputs";
import { Feedback, Notices } from "../level-room/feedback";
import type { Challenges } from "../level-room/use-challenges";
import { InlineText, RichText } from "../rich-text";

/** Takes the focus when it opens. Escape does what its close button does. */
export function StonePanel({
  title,
  eyebrow,
  className = "",
  onEscape,
  children,
}: {
  title: string;
  eyebrow: string;
  className?: string;
  onEscape?: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <section
      ref={ref}
      role="dialog"
      aria-labelledby="stone-title"
      tabIndex={-1}
      className={`stone ${className}`}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !onEscape) return;
        event.stopPropagation();
        onEscape();
      }}
    >
      <header className="stone__head">
        <p className="stone__eyebrow">{eyebrow}</p>
        <h2 id="stone-title">{title}</h2>
      </header>
      {children}
    </section>
  );
}

export function RuneText({ level, part }: { level: PublicLevel; part: RunePart }) {
  const { lesson } = level;
  if (!lesson) return null;
  const blocks = lesson.explanation.split(/\n\s*\n/);
  return (
    <>
      {part.paragraphs.map((i) => (
        <RichText key={i} text={blocks[i] ?? ""} />
      ))}
      {part.examples.map((i) => {
        const example = lesson.examples[i];
        return (
          example && (
            <CodeBlock
              key={i}
              code={example.code}
              caption={example.caption}
              stdin={example.stdin}
              output={example.expectedOutput}
              exception={example.expectedException}
            />
          )
        );
      })}
      {part.misconceptions && lesson.misconceptions.length > 0 && (
        <div className="stack-s">
          <h3>Common mix-ups</h3>
          <ul className="misconceptions">
            {lesson.misconceptions.map((m) => (
              <li key={m}>
                <InlineText text={m} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

export function RunePanel({
  level,
  place,
  index,
  onClose,
}: {
  level: PublicLevel;
  place: WorldLevel;
  index: number;
  onClose: () => void;
}) {
  const part = place.runes[index]!;
  return (
    <StonePanel
      title={part.title}
      eyebrow={`Rune stone ${index + 1} of ${place.runes.length}`}
      className="stone--rune"
      onEscape={onClose}
    >
      <div className="stone__body stack">
        <RuneText level={level} part={part} />
      </div>
      <footer className="stone__actions">
        <button type="button" className="btn btn--primary" onClick={onClose}>
          Walk on
        </button>
      </footer>
    </StonePanel>
  );
}

export function SpellPanel({
  challenge,
  name,
  work,
  savedExplanation,
  onResult,
  onRunes,
  onClose,
}: {
  challenge: PublicChallenge;
  name: string;
  work: Challenges;
  savedExplanation?: string;
  onResult: (view: SubmitView) => void;
  onRunes: () => void;
  onClose: () => void;
}) {
  const { id } = challenge;
  const result = work.results[id];
  const won = result?.status === "evaluated" && result.correct;
  const revealed = work.revealed(id);
  const hintsLeft = work.hintsLeft(id);
  const casting = work.pending && work.busy === "submit";
  const castRef = useRef<HTMLButtonElement>(null);
  const onwardRef = useRef<HTMLButtonElement>(null);
  const replyRef = useRef<HTMLDivElement>(null);
  const cast = () => work.submit(id, onResult);

  useEffect(() => {
    if (won) onwardRef.current?.focus({ preventScroll: true });
  }, [won]);
  useEffect(() => {
    if (result) replyRef.current?.scrollIntoView({ block: "nearest" });
  }, [result]);

  return (
    <StonePanel
      title={won ? "The spell strikes true" : `${name} blocks your path`}
      eyebrow={won ? `${name} defeated` : "Answer to cast your spell"}
      className="stone--spell"
      onEscape={work.pending ? undefined : onClose}
    >
      <div className="stone__body stack">
        <p className="challenge__prompt">
          <InlineText text={challenge.prompt.trimEnd()} />
        </p>
        <AnswerInput
          challenge={challenge}
          draft={work.drafts[id]!}
          onChange={(draft) => work.setDraft(id, draft)}
          disabled={work.pending || won}
        />
        {work.missing[id] && (
          <p className="form-error" role="alert">
            <Icon name="info" size={18} /> {work.missing[id]}
          </p>
        )}
        <div role="status" aria-live="polite" ref={replyRef}>
          {result && (
            <Feedback
              result={result}
              links={false}
              onRetry={
                work.pending
                  ? undefined
                  : () => {
                      castRef.current?.focus();
                      cast();
                    }
              }
            />
          )}
          {!result && savedExplanation && (
            <p className="muted">
              You solved this before. <InlineText text={savedExplanation} />
            </p>
          )}
        </div>
        <div aria-live="polite" className={revealed.length > 0 ? "stack-s" : "sr-only"}>
          {!won && revealed.length > 0 && (
            <ol className="hints">
              {revealed.map((hint, i) => (
                <li className="hint" key={i}>
                  <span className="hint__tier">Hint {i + 1}</span>
                  <span>
                    <InlineText text={hint} />
                  </span>
                </li>
              ))}
            </ol>
          )}
          <Notices notices={work.hintNotices[id] ?? []} links={false} />
        </div>
        {work.hintError[id] && (
          <p className="form-error" role="alert">
            {work.hintError[id]}
          </p>
        )}
      </div>
      <footer className="stone__actions">
        {won ? (
          <button
            type="button"
            ref={onwardRef}
            className="btn btn--primary btn--cast"
            onClick={onClose}
          >
            Onward <Icon name="arrow-right" size={18} />
          </button>
        ) : (
          <>
            <button
              type="button"
              ref={castRef}
              className="btn btn--primary btn--cast"
              onClick={cast}
              aria-disabled={work.pending}
              aria-busy={casting}
            >
              <Icon name="spark" size={18} /> {casting ? "Casting…" : "Cast"}
            </button>
            {challenge.hintCount > 0 && (
              <button
                type="button"
                className="btn"
                onClick={() => work.hint(id)}
                aria-disabled={work.pending || hintsLeft <= 0}
              >
                <Icon name="lantern" size={18} />
                {hintsLeft > 0 ? `Hint (${hintsLeft} left)` : "No hints left"}
              </button>
            )}
            <button type="button" className="btn" onClick={onRunes}>
              <Icon name="scroll" size={18} /> Read the runes again
            </button>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={onClose}
              disabled={work.pending}
            >
              Step back
            </button>
          </>
        )}
      </footer>
    </StonePanel>
  );
}

/** The whole lesson again, in the middle of a fight. */
export function RunesAgain({
  level,
  place,
  onBack,
}: {
  level: PublicLevel;
  place: WorldLevel;
  onBack: () => void;
}) {
  return (
    <StonePanel
      title="What the runes say"
      eyebrow={level.title}
      className="stone--spell"
      onEscape={onBack}
    >
      <div className="stone__body stack">
        {place.runes.map((part) => (
          <div className="stack" key={part.title}>
            <h3>{part.title}</h3>
            <RuneText level={level} part={part} />
          </div>
        ))}
      </div>
      <footer className="stone__actions">
        <button type="button" className="btn btn--primary" onClick={onBack}>
          Back to the fight
        </button>
      </footer>
    </StonePanel>
  );
}

export interface NextLevel {
  number: number;
  title: string;
  levelId: string;
}

export function VictoryPanel({
  level,
  xp,
  next,
  onClose,
}: {
  level: PublicLevel;
  xp: { level: number; levelMax: number };
  next?: NextLevel;
  onClose: () => void;
}) {
  const uses = level.lesson?.practicalContext;
  return (
    <StonePanel
      title="The gate is open"
      eyebrow={`Level ${level.number} complete`}
      className="stone--victory"
      onEscape={onClose}
    >
      <div className="stone__body stack">
        <p className="victory__xp">
          <Icon name="gem" size={22} /> {formatXp(xp.level)} of {formatXp(xp.levelMax)} XP earned
          here
        </p>
        {level.lesson && (
          <div className="stack-s">
            <h3>You can now</h3>
            <ul className="objectives">
              {level.lesson.objectives.map((o) => (
                <li key={o}>
                  <Icon name="check" size={16} />
                  <span>
                    <InlineText text={o} />
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {uses && (
          <div className="stack-s">
            <h3>Where you will use this</h3>
            <p className="muted">
              <InlineText text={uses} />
            </p>
          </div>
        )}
      </div>
      {/* Plain links: a new document gets the normal security policy back. */}
      <footer className="stone__actions">
        {next && (
          <a
            className="btn btn--primary btn--cast"
            href={`/play/level/${encodeURIComponent(next.levelId)}`}
          >
            Level {next.number}: {next.title} <Icon name="arrow-right" size={18} />
          </a>
        )}
        <a className="btn" href="/play">
          Back to camp
        </a>
        <button type="button" className="btn btn--ghost" onClick={onClose}>
          Stay here
        </button>
      </footer>
    </StonePanel>
  );
}
