import { createElement, isValidElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import RootError from "@/app/error";
import Landing from "@/app/page";
import PlayError from "@/app/play/error";
import robots from "@/app/robots";
import * as overview from "@/services/content-overview";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

/** First element of the given type in a rendered (not mounted) tree. */
function findElement(node: ReactNode, type: string): { onClick?: () => void } | undefined {
  if (Array.isArray(node)) {
    for (const n of node) {
      const found = findElement(n as ReactNode, type);
      if (found) return found;
    }
    return undefined;
  }
  if (!isValidElement<{ children?: ReactNode; onClick?: () => void }>(node)) return undefined;
  return node.type === type ? node.props : findElement(node.props.children, type);
}

describe("landing page", () => {
  const python: overview.PathOverview = {
    id: "python-fundamentals",
    title: "Python Fundamentals",
    zones: 5,
    levels: 25,
    published: 25,
    withheld: 0,
    quests: 5,
    achievements: 11,
    challengeFormats: 6,
    awaitingHumanReview: 25,
    valid: true,
  };
  const render = (over: Partial<overview.PathOverview>) => {
    vi.spyOn(overview, "getPathOverviews").mockReturnValue([{ ...python, ...over }]);
    return renderToStaticMarkup(createElement(Landing));
  };

  it("invites players in when levels are released", () => {
    const html = render({});
    expect(html).toContain("Begin your expedition");
    expect(html).toContain("playable levels in 5 zones");
    expect(html).not.toContain("closed until");
  });

  it("advertises nothing playable when no level is released", () => {
    const html = render({
      zones: 0,
      published: 0,
      withheld: 25,
      challengeFormats: 0,
      awaitingHumanReview: 0,
    });
    expect(html).toContain("The dungeon is not open yet");
    expect(html).toContain("25 levels are written but closed until a person has reviewed them");
    expect(html).not.toContain("Begin your expedition");
    expect(html).not.toMatch(/playable|quests|achievements/);
  });

  it("uses the singular for one released and one withheld level", () => {
    const html = render({ zones: 1, published: 1, withheld: 1, awaitingHumanReview: 0 });
    expect(html).toContain("playable level in 1 zone<");
    expect(html).toContain("1 level is written but closed until a person has reviewed it.");
  });
});

describe("error pages", () => {
  it.each([
    ["root", RootError],
    ["play", PlayError],
  ])("%s: says progress is safe and refetches on Try again", (_name, Page) => {
    const retry = vi.fn();
    const props = { error: new Error("database unreachable"), retry };
    const html = renderToStaticMarkup(createElement(Page, props));
    expect(html).toContain("saved progress is safe");
    expect(html).not.toContain("database unreachable");
    findElement(Page(props), "button")!.onClick!();
    expect(retry).toHaveBeenCalledOnce();
  });
});

describe("robots.txt", () => {
  it.each(["", "false", "1", "TRUE"])("keeps crawlers out when SITE_PUBLIC=%j", (value) => {
    vi.stubEnv("SITE_PUBLIC", value);
    expect(robots()).toEqual({ rules: { userAgent: "*", disallow: "/" } });
  });

  it("opens only the public pages when SITE_PUBLIC=true", () => {
    vi.stubEnv("SITE_PUBLIC", "true");
    expect(robots()).toEqual({
      rules: { userAgent: "*", allow: "/", disallow: ["/play", "/auth", "/onboarding"] },
    });
  });
});
