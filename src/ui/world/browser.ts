/** Checks whether this browser, and this document, can run the Unity world. */

/** The smallest valid WebAssembly module: a header and nothing else. */
const EMPTY_WASM = Uint8Array.of(0, 0x61, 0x73, 0x6d, 1, 0, 0, 0);
const RELOAD_KEY = "cd-world-reloaded";

/** Whether this document's Content-Security-Policy lets WebAssembly compile. */
function wasmAllowed(): boolean {
  try {
    return new WebAssembly.Module(EMPTY_WASM) instanceof WebAssembly.Module;
  } catch {
    return false;
  }
}

/**
 * Only a document loaded at /play/world has the policy WebAssembly needs. Links to it load a
 * new document, but a redirect after sign-in or the Back button can arrive inside an old one.
 * Then a single reload fetches the right policy.
 */
export function worldSupport(): "ok" | "reload" | "unsupported" {
  // Touch-only devices are not a target for the 3D world: don't download it there.
  if (window.matchMedia("(hover: none) and (pointer: coarse)").matches) return "unsupported";
  if (typeof WebAssembly === "undefined") return "unsupported";
  const allowed = wasmAllowed();
  try {
    if (allowed) {
      sessionStorage.removeItem(RELOAD_KEY);
      return "ok";
    }
    if (sessionStorage.getItem(RELOAD_KEY)) return "unsupported";
    sessionStorage.setItem(RELOAD_KEY, "1");
  } catch {
    // No session storage, so a reload could repeat for ever.
    return allowed ? "ok" : "unsupported";
  }
  window.location.reload();
  return "reload";
}
