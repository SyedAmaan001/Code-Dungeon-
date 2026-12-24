import { describe, expect, it } from "vitest";
import type { SubmitView } from "@/services/presenter";
import { isSettled, submissionFor } from "@/ui/level-room/submission-key";

function keys() {
  let n = 0;
  return () => `ui-key-${++n}`;
}

describe("submissionFor", () => {
  it("reuses the key while the same answer is unresolved", () => {
    const newKey = keys();
    const first = submissionFor(undefined, { output: "42" }, newKey);
    expect(submissionFor(first, { output: "42" }, newKey)).toEqual(first);
  });

  it("uses a new key when the answer changed", () => {
    const newKey = keys();
    const first = submissionFor(undefined, { output: "42" }, newKey);
    expect(submissionFor(first, { output: "43" }, newKey).key).not.toBe(first.key);
  });

  it("uses a new key once the previous submission is resolved", () => {
    const newKey = keys();
    const first = submissionFor(undefined, { output: "42" }, newKey);
    expect(submissionFor(undefined, { output: "42" }, newKey).key).not.toBe(first.key);
  });

  it("ignores the order choices were ticked in, but not the order of program lines", () => {
    const newKey = keys();
    const choice = submissionFor(undefined, { selected: ["b", "a"] }, newKey);
    expect(submissionFor(choice, { selected: ["a", "b"] }, newKey).key).toBe(choice.key);
    const lines = submissionFor(undefined, { order: ["b", "a"] }, newKey);
    expect(submissionFor(lines, { order: ["a", "b"] }, newKey).key).not.toBe(lines.key);
  });
});

describe("isSettled", () => {
  const feedback = { tone: "error", message: "m" } as never;
  const cases: [SubmitView, boolean][] = [
    [{ status: "evaluated" } as SubmitView, true],
    [{ status: "not_counted", feedback }, true],
    [{ status: "rejected", code: "level_locked", message: "m" }, true],
    [{ status: "rejected", code: "submission_id_reused", message: "m" }, true],
    [{ status: "rejected", code: "conflict", message: "m" }, false],
    [{ status: "error" }, false],
    [{ status: "rate_limited" }, false],
    [{ status: "signed_out" }, false],
  ];
  it.each(cases)("%j -> %s", (view, settled) => expect(isSettled(view)).toBe(settled));
});
