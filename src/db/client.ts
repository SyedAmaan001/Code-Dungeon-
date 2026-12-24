/**
 * PostgreSQL connection factory. Server-side only: the connection string is a secret
 * and must never reach a browser bundle (it is read from the environment, never logged).
 */
import postgres from "postgres";

export type Sql = postgres.Sql;

export interface DatabaseOptions {
  /** Defaults to the DATABASE_URL environment variable. */
  url?: string;
  /** Maximum pool size (default 10). */
  max?: number;
  /** Named prepared statements (default: from DATABASE_PREPARE, else on). */
  prepare?: boolean;
  /** Longest a statement inside `sql.begin()` may run (default 10 s; 0 = no limit). */
  statementTimeoutMs?: number;
}

const CONNECT_TIMEOUT_SECONDS = 5;
const IDLE_TIMEOUT_SECONDS = 20;
const STATEMENT_TIMEOUT_MS = 10_000;

/**
 * DATABASE_PREPARE=false turns off named prepared statements, which transaction-mode
 * connection poolers (e.g. Supabase's pooler on port 6543) do not support. Anything else
 * keeps the driver default. Every query the app runs is inside a transaction (`scoped()`),
 * so per-transaction settings such as `SET LOCAL ROLE` work through such a pooler.
 */
export function preparedStatementsEnabled(env: Record<string, string | undefined>): boolean {
  return (env.DATABASE_PREPARE ?? "").trim().toLowerCase() !== "false";
}

/**
 * TLS settings when the server's certificate is signed by a private authority. Supabase signs
 * with its own, so `sslmode=verify-full` needs that certificate (PEM text) in DATABASE_CA_CERT.
 * Verification stays on: the driver only disables it for sslmode=require, allow and prefer.
 */
export function privateCa(
  url: string,
  env: Record<string, string | undefined>,
): { ssl: { ca: string } } | undefined {
  const ca = (env.DATABASE_CA_CERT ?? "").trim().replace(/\\n/g, "\n");
  if (!ca || !/[?&]sslmode=verify-full(&|$)/.test(url)) return undefined;
  return { ssl: { ca } };
}

/**
 * Give every transaction a statement timeout with `SET LOCAL`. A connection-level setting would
 * not do: a transaction-mode pooler shares server connections between clients and may refuse
 * unknown startup parameters. Migrations lift the limit for themselves (src/db/migrate.ts).
 */
export function withStatementTimeout(sql: Sql, ms: number): Sql {
  if (!Number.isInteger(ms) || ms < 0) throw new Error("statementTimeoutMs must be 0 or more");
  const begin = sql.begin.bind(sql) as (
    options: string,
    fn: (tx: postgres.TransactionSql) => unknown,
  ) => Promise<unknown>;
  type Callback = (tx: postgres.TransactionSql) => unknown;
  const limited = (first: string | Callback, second?: Callback) => {
    const fn = typeof first === "string" ? second! : first;
    return begin(typeof first === "string" ? first : "", async (tx) => {
      await tx.unsafe(`SET LOCAL statement_timeout = ${ms}`);
      const result = fn(tx);
      return Array.isArray(result) ? Promise.all(result) : result;
    });
  };
  sql.begin = limited as Sql["begin"];
  return sql;
}

export function createSql(options: DatabaseOptions = {}): Sql {
  const url = options.url ?? process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set (see .env.example and README › Database)");
  const sql = postgres(url, {
    max: options.max ?? 10,
    prepare: options.prepare ?? preparedStatementsEnabled(process.env),
    connect_timeout: CONNECT_TIMEOUT_SECONDS,
    idle_timeout: IDLE_TIMEOUT_SECONDS,
    onnotice: () => {},
    ...privateCa(url, process.env),
  });
  return withStatementTimeout(sql, options.statementTimeoutMs ?? STATEMENT_TIMEOUT_MS);
}

/** Redact credentials from a connection string for safe display. */
export function describeUrl(url: string): string {
  try {
    const u = new URL(url);
    if (u.password) u.password = "***";
    return u.toString();
  } catch {
    return "(unparseable connection string)";
  }
}
