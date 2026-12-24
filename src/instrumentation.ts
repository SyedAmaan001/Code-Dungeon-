/** Next.js calls register() once when a server starts, before it accepts requests. */
export async function register() {
  // The preflight uses Node-only modules, so it is imported only in the Node.js runtime.
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { assertDeployable } = await import("@/deploy/startup");
    assertDeployable(process.env);
  }
}
