/**
 * Which part of a level each thing in its 3D room stands for: rune stones show parts of the
 * lesson, and each monster is one question. The 3D room for a level is in Unity; levels that are
 * not listed here are played on their page.
 */
export interface RunePart {
  title: string;
  /** Indexes into the lesson's explanation (parts separated by a blank line) and its examples. */
  paragraphs: number[];
  examples: number[];
  misconceptions: boolean;
}

export interface WorldLevel {
  levelId: string;
  place: string;
  runes: RunePart[];
  /** In the order the player meets them. */
  monsters: { challengeId: string; name: string }[];
}

const LEVELS: readonly WorldLevel[] = [
  {
    levelId: "py.L001",
    place: "The Silent Graveyard",
    runes: [
      {
        title: "Waking the interpreter",
        paragraphs: [0, 1],
        examples: [0],
        misconceptions: false,
      },
      { title: "Code and its output", paragraphs: [2], examples: [1], misconceptions: true },
    ],
    monsters: [
      { challengeId: "py.L001.c1", name: "Skeleton Minion" },
      { challengeId: "py.L001.c2", name: "Skeleton Rogue" },
      { challengeId: "py.L001.c3", name: "Skeleton Warrior" },
    ],
  },
];

/** The 3D room of a level, or undefined when it has none yet. */
export const worldLevel = (levelId: string): WorldLevel | undefined =>
  LEVELS.find((l) => l.levelId === levelId);

/** Sent to Unity: ids and which are beaten, never a question, an answer or a score. */
export interface StartLevelMessage {
  levelId: string;
  monsters: { challengeId: string; beaten: boolean }[];
}

export function startLevelMessage(
  level: WorldLevel,
  solved: (challengeId: string) => boolean,
): StartLevelMessage {
  return {
    levelId: level.levelId,
    monsters: level.monsters.map(({ challengeId }) => ({
      challengeId,
      beaten: solved(challengeId),
    })),
  };
}
