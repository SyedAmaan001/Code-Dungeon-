/**
 * A description of an error that is safe to log: its type, code and status, never its message.
 * Messages from PostgreSQL and Supabase can contain an email address, a handle or a host name.
 */
export function errorLabel(err: unknown): string {
  const { name, code, status } = (err ?? {}) as {
    name?: unknown;
    code?: unknown;
    status?: unknown;
  };
  const safe = [name, code, status].filter(
    (v) => typeof v === "number" || (typeof v === "string" && /^\w{1,60}$/.test(v)),
  );
  return safe.length ? safe.join(" ") : "unknown error";
}
