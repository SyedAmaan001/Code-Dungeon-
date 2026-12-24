/**
 * Idempotency keys for answers. The server counts each submission id once and replays its
 * stored result, so a retry of the same answer must reuse its id (the first try may have been
 * saved even though the reply was lost), and a different answer must get a new one.
 */
import type { SubmitView } from "@/services/presenter";

/** A sent answer whose outcome the browser does not know yet. */
export interface PendingSubmission {
  key: string;
  answer: string;
}

/** Same choices in a different order are the same answer. Line order (`order`) does matter. */
function fingerprint(answer: unknown): string {
  return JSON.stringify(answer, (name, value: unknown) =>
    name === "selected" && Array.isArray(value) ? [...value].sort() : value,
  );
}

/** The submission to send: the unresolved one if the answer is unchanged, otherwise a new one. */
export function submissionFor(
  unresolved: PendingSubmission | undefined,
  answer: unknown,
  newKey: () => string,
): PendingSubmission {
  const print = fingerprint(answer);
  return unresolved?.answer === print ? unresolved : { key: newKey(), answer: print };
}

/**
 * Whether the server has decided about this submission id. Errors, rate limits, an expired
 * session and write conflicts say nothing about an earlier try with the same id, so keep it.
 */
export function isSettled(view: SubmitView): boolean {
  switch (view.status) {
    case "evaluated":
    case "not_counted":
      return true;
    case "rejected":
      return view.code !== "conflict";
    case "signed_out":
    case "rate_limited":
    case "error":
      return false;
  }
}
