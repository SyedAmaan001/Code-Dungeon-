import { afterEach, describe, expect, it, vi } from "vitest";
import { getPathOverviews } from "@/services/content-overview";
import { CONTENT_ROOT, loadOrThrow } from "../support/packs";
import { applyReleasePolicy } from "@/learning/release";
import { join } from "node:path";

const python = (release?: "development" | "public") =>
  getPathOverviews(CONTENT_ROOT, release).find((p) => p.id === "python-fundamentals")!;

afterEach(() => vi.unstubAllEnvs());

describe("path overview follows the content release", () => {
  it("counts every published level in development", () => {
    expect(python("development")).toMatchObject({
      levels: 25,
      published: 25,
      withheld: 0,
      zones: 5,
      valid: true,
    });
  });

  it("counts only released levels in public, and accounts for the rest", () => {
    const pack = loadOrThrow(join(CONTENT_ROOT, "python-fundamentals"));
    const { pack: released, withheld } = applyReleasePolicy(pack, "public");
    const playable = released.levels.filter((l) => l.status === "published");
    expect(python("public")).toMatchObject({
      published: playable.length,
      withheld: withheld.length,
      zones: new Set(playable.map((l) => l.zone)).size,
      awaitingHumanReview: 0,
      valid: true,
    });
  });

  it("reads CONTENT_RELEASE by default and refuses unknown values", () => {
    vi.stubEnv("CONTENT_RELEASE", "public");
    expect(python()).toEqual(python("public"));
    vi.stubEnv("CONTENT_RELEASE", "beta");
    expect(() => python()).toThrow(/CONTENT_RELEASE/);
  });
});
