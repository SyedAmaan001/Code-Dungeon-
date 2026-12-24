import "server-only";
import { join } from "node:path";
import { findPackDirs, loadPack } from "@/learning/loader";
import { applyReleasePolicy, parseContentRelease, type ContentRelease } from "@/learning/release";
import { validatePack } from "@/learning/validate";

export interface PathOverview {
  id: string;
  title: string;
  /** Zones with at least one released level. */
  zones: number;
  levels: number;
  /** Levels playable in this release. */
  published: number;
  /** Written levels held back from this release until a person has reviewed them. */
  withheld: number;
  quests: number;
  achievements: number;
  /** Distinct challenge formats used by released levels. */
  challengeFormats: number;
  /** Released levels whose review metadata says only an AI agent reviewed them. */
  awaitingHumanReview: number;
  valid: boolean;
}

/** Real counts from the content packs on disk, as released (CONTENT_RELEASE), for the landing page. */
export function getPathOverviews(
  root = join(process.cwd(), "content"),
  release: ContentRelease = parseContentRelease(process.env.CONTENT_RELEASE),
): PathOverview[] {
  return findPackDirs(root).flatMap((dir) => {
    const { pack, issues } = loadPack(dir);
    if (!pack) return [];
    const errors = [...issues, ...validatePack(pack)].filter((i) => i.severity === "error");
    const { pack: released, withheld } = applyReleasePolicy(pack, release);
    const playable = released.levels.filter((l) => l.status === "published");
    return [
      {
        id: pack.meta.path.id,
        title: pack.meta.path.title,
        zones: new Set(playable.map((l) => l.zone)).size,
        levels: pack.levels.length,
        published: playable.length,
        withheld: withheld.length,
        quests: pack.meta.quests.filter((q) => q.status === "published").length,
        achievements: pack.meta.achievements.filter((a) => a.status === "published").length,
        challengeFormats: new Set(playable.flatMap((l) => l.challenges.map((c) => c.type))).size,
        awaitingHumanReview: playable.filter((l) => l.review?.kind === "agent").length,
        valid: errors.length === 0,
      },
    ];
  });
}
