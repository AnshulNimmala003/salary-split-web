import type { SQLiteDBConnection } from '@capacitor-community/sqlite';
import type { Sql, SqlValue } from '@salary-split/shared/core/sql';

/** The parts of the plugin's connection this adapter uses (so tests can stand in for the plugin). */
export type PluginConnection = Pick<
  SQLiteDBConnection,
  'query' | 'run' | 'execute' | 'beginTransaction' | 'commitTransaction' | 'rollbackTransaction'
>;

/** The plugin wraps each call in its own transaction unless told not to; the core manages transactions itself. */
const NO_AUTO_TRANSACTION = false;

/** Drops `-- comments`, which the plugin's statement splitter isn't guaranteed to handle. */
export function withoutComments(sql: string) {
  return sql.replace(/--[^\n]*/g, '');
}

/** The core's Sql interface on a Capacitor SQLite connection. */
export function pluginSql(db: PluginConnection): Sql {
  const sql: Sql = {
    async all<T>(statement: string, params: SqlValue[] = []) {
      return ((await db.query(statement, params)).values ?? []) as T[];
    },
    async run(statement: string, params: SqlValue[] = []) {
      const { changes } = await db.run(statement, params, NO_AUTO_TRANSACTION);
      return { changes: changes?.changes ?? 0, lastId: changes?.lastId ?? 0 };
    },
    async exec(statements: string) {
      await db.execute(withoutComments(statements), NO_AUTO_TRANSACTION);
    },
    async transaction<T>(fn: () => Promise<T>) {
      await db.beginTransaction();
      try {
        const result = await fn();
        await db.commitTransaction();
        return result;
      } catch (error) {
        await db.rollbackTransaction();
        throw error;
      }
    },
    // The plugin keeps its own number in SQLite's user_version, so the core's migration count lives in a table.
    async getVersion() {
      await db.execute('CREATE TABLE IF NOT EXISTS app_schema (id INTEGER PRIMARY KEY CHECK (id = 1), version INTEGER NOT NULL)', NO_AUTO_TRANSACTION);
      const [row] = await sql.all<{ version: number }>('SELECT version FROM app_schema WHERE id = 1');
      return row?.version ?? 0;
    },
    async setVersion(version: number) {
      await sql.run(
        'INSERT INTO app_schema (id, version) VALUES (1, ?) ON CONFLICT (id) DO UPDATE SET version = excluded.version',
        [version],
      );
    },
  };
  return sql;
}
