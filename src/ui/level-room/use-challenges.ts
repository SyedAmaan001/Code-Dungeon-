"use client";
/**
 * Drafts, answers and hints for a level's challenges, shared by the level page and the 3D world.
 * Server actions decide everything: this sends an answer with an idempotency key and keeps what
 * the server returned. Retrying the same answer (e.g. after a network error) reuses its key, so it
 * is never counted twice (submission-key.ts).
 */
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { revealHint, submitAnswer } from "@/app/actions/game";
import type { PublicChallenge } from "@/learning/projection";
import type { HintView, Notice, SubmitView } from "@/services/presenter";
import { initialDraft, toAnswer, type Draft } from "./answer-inputs";
import { isSettled, submissionFor, type PendingSubmission } from "./submission-key";

export interface ChallengeProgress {
  attempts: number;
  correct: boolean;
  hints: string[];
  explanation?: string;
}

function newKey() {
  return `ui-${crypto.randomUUID()}`;
}

export function useChallenges(
  levelId: string,
  challenges: PublicChallenge[],
  progress: Record<string, ChallengeProgress>,
) {
  const router = useRouter();
  const [drafts, setDrafts] = useState<Record<string, Draft>>(() =>
    Object.fromEntries(challenges.map((c) => [c.id, initialDraft(c)])),
  );
  const [results, setResults] = useState<Record<string, SubmitView>>({});
  const [hints, setHints] = useState<Record<string, string[]>>(() =>
    Object.fromEntries(challenges.map((c) => [c.id, progress[c.id]?.hints ?? []])),
  );
  const [hintNotices, setHintNotices] = useState<Record<string, Notice[]>>({});
  const [hintError, setHintError] = useState<Record<string, string>>({});
  const [missing, setMissing] = useState<Record<string, string>>({});
  const [pending, startTransition] = useTransition();
  const [busy, setBusy] = useState<"submit" | "hint" | null>(null);
  /** Answers sent without a known outcome, by challenge. */
  const unresolved = useRef<Record<string, PendingSubmission>>({});
  /** Blocks a second click before `pending` has rendered. */
  const inFlight = useRef(false);

  const solved = (id: string) => {
    const result = results[id];
    return !!progress[id]?.correct || (result?.status === "evaluated" && result.correct);
  };

  // The server's list may be longer than ours if the reply to a hint request was lost.
  const revealed = (id: string) => {
    const localHints = hints[id] ?? [];
    const savedHints = progress[id]?.hints ?? [];
    return savedHints.length > localHints.length ? savedHints : localHints;
  };
  const hintsLeft = (id: string) =>
    (challenges.find((c) => c.id === id)?.hintCount ?? 0) - revealed(id).length;

  /** `onResult` hears the server's reply, or `error` when the outcome is unknown. */
  function submit(id: string, onResult?: (view: SubmitView) => void) {
    if (pending || inFlight.current) return;
    const built = toAnswer(drafts[id]!);
    if ("missing" in built) {
      setMissing((m) => ({ ...m, [id]: built.missing }));
      return;
    }
    setMissing((m) => ({ ...m, [id]: "" }));
    const submission = submissionFor(unresolved.current[id], built.answer, newKey);
    unresolved.current[id] = submission;
    inFlight.current = true;
    setBusy("submit");
    startTransition(async () => {
      let view: SubmitView;
      try {
        view = await submitAnswer({
          submissionId: submission.key,
          levelId,
          challengeId: id,
          answer: built.answer,
        });
      } catch {
        // Network failure: the answer may or may not have been saved.
        view = { status: "error" };
      } finally {
        inFlight.current = false;
      }
      if (isSettled(view)) delete unresolved.current[id];
      setResults((r) => ({ ...r, [id]: view }));
      onResult?.(view);
      if (view.status === "evaluated") router.refresh();
    });
  }

  function hint(id: string) {
    if (pending || inFlight.current || hintsLeft(id) <= 0) return;
    inFlight.current = true;
    setBusy("hint");
    startTransition(async () => {
      let view: HintView;
      try {
        // `seen` lets the server replay a hint whose reply was lost instead of revealing another.
        view = await revealHint({ levelId, challengeId: id, seen: revealed(id).length });
      } catch {
        view = { status: "error" };
      } finally {
        inFlight.current = false;
      }
      if (view.status === "ok") {
        setHints((h) => ({ ...h, [id]: view.revealed }));
        setHintNotices((n) => ({ ...n, [id]: view.notices }));
        setHintError((e) => ({ ...e, [id]: "" }));
        router.refresh();
      } else {
        setHintError((e) => ({
          ...e,
          [id]:
            view.status === "rejected"
              ? view.message
              : view.status === "signed_out"
                ? "Your session ended. Sign in again."
                : view.status === "rate_limited"
                  ? "Too many requests. Wait a moment."
                  : "The hint could not be loaded. Try again.",
        }));
      }
    });
  }

  return {
    drafts,
    setDraft: (id: string, draft: Draft) => setDrafts((all) => ({ ...all, [id]: draft })),
    results,
    missing,
    hintNotices,
    hintError,
    pending,
    busy,
    solved,
    revealed,
    hintsLeft,
    submit,
    hint,
  };
}

export type Challenges = ReturnType<typeof useChallenges>;
