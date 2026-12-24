/** The proxy: the world page's policy, expired sessions in server actions, refreshed cookies. */
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEV_SESSION_COOKIE, signDevSession } from "@/auth/dev-session";

type SetAll = (
  cookies: { name: string; value: string; options: object }[],
  headers: Record<string, string>,
) => void;

const supabase = vi.hoisted(() => ({
  user: null as { id: string } | null,
  refresh: undefined as Record<string, string> | undefined,
}));
vi.mock("@supabase/ssr", () => ({
  createServerClient: (_url: string, _key: string, o: { cookies: { setAll: SetAll } }) => ({
    auth: {
      getUser: async () => {
        if (supabase.refresh)
          o.cookies.setAll([{ name: "sb-token", value: "new", options: {} }], supabase.refresh);
        return { data: { user: supabase.user } };
      },
    },
  }),
}));

const { proxy } = await import("@/proxy");

const SECRET = "test-secret-".repeat(4);
const session = () => signDevSession("ari", SECRET);

function request(path: string, init: { method?: string; action?: boolean; cookie?: string } = {}) {
  const headers = new Headers();
  if (init.action) headers.set("next-action", "abc123");
  if (init.cookie) headers.set("cookie", `${DEV_SESSION_COOKIE}=${init.cookie}`);
  return new NextRequest(`http://localhost:3000${path}`, { method: init.method ?? "GET", headers });
}
const policy = (r: Response) => r.headers.get("content-security-policy") ?? "";

function useSupabase() {
  vi.stubEnv("AUTH_MODE", "supabase");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
  vi.stubEnv("APP_URL", "http://localhost:3000");
}

beforeEach(() => {
  vi.unstubAllEnvs();
  vi.stubEnv("AUTH_MODE", "dev");
  vi.stubEnv("DEV_AUTH_SECRET", SECRET);
  supabase.user = null;
  supabase.refresh = undefined;
  return () => vi.unstubAllEnvs();
});

describe("WebAssembly in the page policy (R-63)", () => {
  it("is allowed on /play/world only", async () => {
    vi.stubEnv("WORLD_CLIENT", "on");
    const world = policy(await proxy(request("/play/world", { cookie: session() })));
    expect(world).toMatch(/script-src 'self' 'nonce-[^']+' 'strict-dynamic' 'wasm-unsafe-eval'/);
    for (const path of ["/", "/play", "/play/map", "/play/worlds", "/play/level/py.L001"])
      expect(policy(await proxy(request(path, { cookie: session() }))), path).not.toContain("wasm");
  });

  it("is refused everywhere while the world is off", async () => {
    vi.stubEnv("WORLD_CLIENT", "");
    expect(policy(await proxy(request("/play/world", { cookie: session() })))).not.toContain(
      "wasm",
    );
  });

  it("forwards the same policy to the page, so its scripts get the nonce", async () => {
    vi.stubEnv("WORLD_CLIENT", "on");
    const response = await proxy(request("/play/world", { cookie: session() }));
    expect(response.headers.get("x-middleware-request-content-security-policy")).toBe(
      policy(response),
    );
  });
});

describe.each(["dev", "supabase"])("an expired session (%s)", (mode) => {
  beforeEach(() => {
    if (mode === "supabase") useSupabase();
  });

  it("sends page visits to sign-in", async () => {
    for (const init of [{}, { method: "POST" }, { action: true }]) {
      const response = await proxy(request("/play/world", init));
      expect(response.headers.get("location")).toMatch(/\/sign-in\?next=%2Fplay%2Fworld$/);
    }
  });

  it("lets a server action answer signed_out itself", async () => {
    const response = await proxy(request("/play/level/py.L001", { method: "POST", action: true }));
    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });
});

describe("a refreshed Supabase session", () => {
  it("sets the cookies and Supabase's no-cache headers", async () => {
    useSupabase();
    supabase.user = { id: "u1" };
    supabase.refresh = { "Cache-Control": "private, no-store", Expires: "0", Pragma: "no-cache" };
    const response = await proxy(request("/play"));
    expect(response.cookies.get("sb-token")?.value).toBe("new");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("expires")).toBe("0");
    expect(response.headers.get("pragma")).toBe("no-cache");
  });

  it("adds no cache headers when nothing was refreshed", async () => {
    useSupabase();
    supabase.user = { id: "u1" };
    expect((await proxy(request("/play"))).headers.get("cache-control")).toBeNull();
  });
});
