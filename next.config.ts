import type { NextConfig } from "next";

/**
 * Baseline security headers for every response: they block framing (clickjacking of
 * actions such as account deletion), MIME sniffing and referrer leakage, and turn off
 * device APIs the game never uses. The Content-Security-Policy needs a fresh script
 * nonce per request, so the proxy sends it (src/csp.ts, src/proxy.ts; R-52).
 */
const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  ...(process.env.NODE_ENV === "production"
    ? [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }]
    : []),
];

/**
 * The Unity build under public/unity is compressed on disk. Browsers only unpack it, and only
 * stream-compile the WebAssembly, when these headers describe each file.
 */
const unityFiles = [
  { suffix: "js", type: "text/javascript; charset=utf-8" },
  { suffix: "wasm", type: "application/wasm" },
  { suffix: "data", type: "application/octet-stream" },
];
const unityHeaders = [
  ...unityFiles.map(({ suffix, type }) => ({
    source: `/unity/:file(.+\\.${suffix}(?:\\.br)?)`,
    headers: [{ key: "Content-Type", value: type }],
  })),
  { source: "/unity/:file(.+\\.br)", headers: [{ key: "Content-Encoding", value: "br" }] },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // CLAUDE.md is this project's agent guide; don't let `next dev` write an AGENTS.md.
  agentRules: false,
  // Lets the end-to-end suite build a production copy beside a running `next dev`.
  ...(process.env.NEXT_DIST_DIR && { distDir: process.env.NEXT_DIST_DIR }),
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }, ...unityHeaders];
  },
};

export default nextConfig;
