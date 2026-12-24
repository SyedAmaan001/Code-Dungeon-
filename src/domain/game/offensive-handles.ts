/**
 * Offensive-word filter for public handles (risk R-08). Pure.
 *
 * Provenance: this short list was written for Code Dungeon; nothing was copied or downloaded,
 * so no third-party licence applies. It is deliberately conservative: it stops obvious cases
 * and is not moderation. Words that are also common names or everyday words are left out.
 *
 * To maintain it: a term goes in WHOLE_WORDS unless no ordinary word or name contains it.
 * Terms are lowercase letters only. Add a test for any name a new term could catch by mistake.
 */

/** Refused only as a complete word ("the_rapist"), never inside one ("therapist"). */
const WHOLE_WORDS: ReadonlySet<string> = new Set(
  [
    "bitch",
    "bullshit",
    "cunt",
    "fag",
    "kkk",
    "nazi",
    "nigga",
    "paedo",
    "paki",
    "pedo",
    "penis",
    "porn",
    "rape",
    "rapist",
    "shit",
    "shithead",
    "shitty",
    "slut",
    "spic",
    "tranny",
    "twat",
    "wanker",
    "whore",
  ].flatMap((term) => [term, `${term}s`, `${term}es`]),
);

/** Refused anywhere in a handle. "snigger" is an ordinary word. */
const ANYWHERE = /fuck|(?<!s)nigger|faggot|asshole|cocksuck|hitler/;

const DIGIT_LETTERS: Record<string, string> = {
  "0": "o",
  "3": "e",
  "4": "a",
  "5": "s",
  "7": "t",
  "8": "b",
  "9": "g",
};

/** Readings of one piece of a handle: digits as letters, numeric suffix dropped, "fuuuck". */
function readings(piece: string): string[] {
  const lower = piece.toLowerCase();
  return [lower, lower.replace(/^\d+|\d+$/g, "")]
    .map((s) => s.replace(/[0345789]/g, (d) => DIGIT_LETTERS[d]!))
    .flatMap((s) => [s.replaceAll("1", "i"), s.replaceAll("1", "l")])
    .flatMap((s) => [s, s.replace(/(.)\1{2,}/g, "$1"), s.replace(/(.)\1{2,}/g, "$1$1")]);
}

/** Whether a handle (letters, digits, `_`, `-`) contains a listed term. */
export function isOffensiveHandle(handle: string): boolean {
  const words = handle.split(/[_-]+/);
  const camelWords = words.flatMap((w) => w.split(/(?<=[a-z0-9])(?=[A-Z])/));
  // "x_a_b_c" spells a word with separators: join runs of single characters.
  const spelled = (
    handle.match(/(?<![A-Za-z0-9])[A-Za-z0-9](?:[_-]+[A-Za-z0-9](?![A-Za-z0-9]))+/g) ?? []
  ).map((run) => run.replace(/[_-]/g, ""));
  const joined = words.join("");
  return (
    [...words, ...camelWords, ...spelled, joined].some((piece) =>
      readings(piece).some((r) => WHOLE_WORDS.has(r)),
    ) || [...words, joined].some((piece) => readings(piece).some((r) => ANYWHERE.test(r)))
  );
}
