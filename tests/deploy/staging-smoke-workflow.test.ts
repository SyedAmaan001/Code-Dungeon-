import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";

interface Workflow {
  on: Record<string, unknown>;
  permissions: Record<string, string>;
  jobs: { smoke: { env: Record<string, string>; steps: { run?: string }[] } };
}

const text = readFileSync(
  new URL("../../.github/workflows/staging-smoke.yml", import.meta.url),
  "utf8",
);
const workflow = parse(text) as Workflow;
const scripts = workflow.jobs.smoke.steps.flatMap((s) => (s.run ? [s.run] : []));

describe("staging smoke workflow", () => {
  it("is manual, read-only and uses no secrets", () => {
    expect(Object.keys(workflow.on)).toEqual(["workflow_dispatch"]);
    expect(workflow.permissions).toEqual({ contents: "read" });
    expect(text).not.toMatch(/\bsecrets\./);
  });

  it("passes the URL through the environment, never into a script", () => {
    expect(workflow.jobs.smoke.env.SMOKE_URL).toBe("${{ inputs.url }}");
    for (const script of scripts) expect(script).not.toContain("${{");
    expect(scripts.at(-1)).toBe('npm run smoke -- "$SMOKE_URL"');
  });

  it("accepts only an https origin", () => {
    const source = /pattern='([^']+)'/.exec(scripts[0]!)?.[1];
    expect(source).toBeDefined();
    const pattern = new RegExp(source!);
    for (const ok of ["https://staging.example.org", "https://a.example.org:8443/"])
      expect(pattern.test(ok), ok).toBe(true);
    for (const bad of [
      "",
      "http://staging.example.org",
      "https://user:pw@example.org",
      "https://example.org/path",
      "https://example.org?x=1",
      "https://example.org; id",
      "https://$(id).example.org",
      "https://example.org\nid",
      "--version",
    ])
      expect(pattern.test(bad), bad).toBe(false);
  });
});
