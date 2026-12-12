import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

import { migrate } from '@salary-split/shared/core/schema';
import type { Sql, SqlValue } from '@salary-split/shared/core/sql';
import Database from 'better-sqlite3';

export type Db = Database.Database;

/** The core's Sql interface on better-sqlite3. Calls are synchronous underneath, so each result is ready at once. */
export function sqlFor(db: Db): Sql {
  return {
    async all<T>(sql: string, params: SqlValue[] = []) {
      return db.prepare(sql).all(...params) as T[];
    },
    async run(sql: string, params: SqlValue[] = []) {
      const { changes, lastInsertRowid } = db.prepare(sql).run(...params);
      return { changes, lastId: Number(lastInsertRowid) };
    },
    async exec(sql: string) {
      db.exec(sql);
    },
    async transaction<T>(fn: () => Promise<T>) {
      // better-sqlite3 runs each statement synchronously, so the server's other requests can't run between
      // BEGIN and COMMIT unless `fn` awaits something outside this database (the service never does).
      db.exec('BEGIN');
      try {
        const result = await fn();
        db.exec('COMMIT');
        return result;
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
    async getVersion() {
      return db.pragma('user_version', { simple: true }) as number;
    },
    async setVersion(version: number) {
      db.pragma(`user_version = ${Math.trunc(version)}`);
    },
  };
}

/** Opens (or creates) the database and brings its schema up to date. Pass ":memory:" for tests. */
export async function openDb(path: string): Promise<Db> {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new Database(path);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON'); // SQLite leaves REFERENCES unenforced unless asked
  await migrate(sqlFor(db));
  return db;
}

/** For tests: an in-memory database stopped at an older schema version, to test upgrading it. */
export async function openDbAt(version: number): Promise<Db> {
  const db = new Database(':memory:');
  await migrate(sqlFor(db), version);
  return db;
}

/** Runs the migrations the database hasn't had yet. */
export function upgrade(db: Db): Promise<void> {
  return migrate(sqlFor(db));
}
