/**
 * The only thing the core needs from a database. The server implements it with better-sqlite3 and the
 * phone app with the Capacitor SQLite plugin, so both run exactly the same SQL and business logic.
 */
export type SqlValue = string | number | null;

export interface Sql {
  /** Rows of a SELECT, with `?` placeholders filled from `params`. */
  all<T>(sql: string, params?: SqlValue[]): Promise<T[]>;
  /** An INSERT, UPDATE or DELETE: how many rows changed, and the new row's id after an INSERT. */
  run(sql: string, params?: SqlValue[]): Promise<{ changes: number; lastId: number }>;
  /** One or more statements without parameters (schema changes). */
  exec(sql: string): Promise<void>;
  /** Runs `fn` in a transaction: everything it writes is kept, or nothing is if it throws. */
  transaction<T>(fn: () => Promise<T>): Promise<T>;
  /** How many migrations the database has had. */
  getVersion(): Promise<number>;
  setVersion(version: number): Promise<void>;
}
