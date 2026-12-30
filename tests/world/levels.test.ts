/** A 3D room must teach the whole lesson and ask every question, without telling Unity any of it. */
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadPack } from "@/learning/loader";
import { startLevelMessage, worldLevel } from "@/world/levels";

const { pack } = loadPack(join(process.cwd(), "content", "python-fundamentals"));
const inWorld = pack!.levels.filter((l) => worldLevel(l.id));
const count = (n: number) => Array.from({ length: n }, (_, i) => i);

describe("levels with a 3D room", () => {
  it("has a room for level 1 and none for levels that are not built", () => {
    expect(inWorld.map((l) => l.id)).toEqual(["py.L001"]);
    expect(worldLevel("py.L002")).toBeUndefined();
  });

  it.each(inWorld)("$id shows every part of its lesson once and asks every question", (level) => {
    const { runes, monsters } = worldLevel(level.id)!;
    const paragraphs = level.lesson!.explanation.trim().split(/\n\s*\n/);
    expect(level.lesson!.explanation).not.toContain("```"); // panels split on blank lines
    expect(runes.flatMap((r) => r.paragraphs)).toEqual(count(paragraphs.length));
    expect(runes.flatMap((r) => r.examples)).toEqual(count(level.lesson!.examples.length));
    expect(runes.filter((r) => r.misconceptions)).toHaveLength(1);
    expect(monsters.map((m) => m.challengeId)).toEqual(level.challenges.map((c) => c.id));
  });

  it("tells Unity only ids and which monsters are beaten", () => {
    const place = worldLevel("py.L001")!;
    expect(startLevelMessage(place, (id) => id === "py.L001.c1")).toEqual({
      levelId: "py.L001",
      monsters: [
        { challengeId: "py.L001.c1", beaten: true },
        { challengeId: "py.L001.c2", beaten: false },
        { challengeId: "py.L001.c3", beaten: false },
      ],
    });
  });
});
