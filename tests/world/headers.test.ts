/** Unity's compressed files need exact headers, on top of the usual security headers. */
import {
  unstable_doesMiddlewareMatch as proxyRuns,
  unstable_getResponseFromNextConfig as respond,
} from "next/experimental/testing/server";
import { describe, expect, it } from "vitest";
import nextConfig from "../../next.config";
import { config } from "@/proxy";

const BUILD = "/unity/world/Build/world";

describe("Unity build files", () => {
  it.each([
    [`${BUILD}.loader.js`, "text/javascript; charset=utf-8", null],
    [`${BUILD}.framework.js.br`, "text/javascript; charset=utf-8", "br"],
    [`${BUILD}.wasm.br`, "application/wasm", "br"],
    [`${BUILD}.data.br`, "application/octet-stream", "br"],
  ])("%s", async (url, type, encoding) => {
    const { headers } = await respond({ url, nextConfig });
    expect(headers.get("content-type")).toBe(type);
    expect(headers.get("content-encoding")).toBe(encoding);
    expect(headers.get("x-content-type-options")).toBe("nosniff");
    expect(proxyRuns({ config, url })).toBe(false);
  });

  it("leaves every other response and the proxy's reach alone", async () => {
    for (const url of ["/play/world", "/play/x.br", "/unity/world", "/unity/world/Build/x.html"]) {
      const { headers } = await respond({ url, nextConfig });
      expect(headers.get("content-encoding")).toBeNull();
      expect(headers.get("content-type")).not.toMatch(/javascript|wasm|octet-stream/);
      expect(proxyRuns({ config, url }), url).toBe(true);
    }
  });
});
