import { CapacitorSQLite, SQLiteConnection } from '@capacitor-community/sqlite';
import { migrate } from '@salary-split/shared/core/schema';
import { createService, type Service } from '@salary-split/shared/core/service';

import { pluginSql } from './plugin-sql';

/**
 * The phone app's "server": the same service the Express API runs, on a SQLite database stored on the
 * device (with the Capacitor SQLite plugin). Only loaded inside the Android/iOS app, never in a browser.
 */

const DB_NAME = 'salary_split';

async function open(): Promise<Service> {
  const sqlite = new SQLiteConnection(CapacitorSQLite);
  // After a reload of the web view the native side may still hold the connection.
  const consistent = (await sqlite.checkConnectionsConsistency()).result;
  const existing = (await sqlite.isConnection(DB_NAME, false)).result;
  const db =
    consistent && existing
      ? await sqlite.retrieveConnection(DB_NAME, false)
      : await sqlite.createConnection(DB_NAME, false, 'no-encryption', 1, false);
  await db.open();
  const sql = pluginSql(db);
  await sql.exec('PRAGMA foreign_keys = ON');
  await migrate(sql);
  return createService(sql);
}

let opening: Promise<Service> | undefined;

/** The service on the device's database, opened (and brought up to date) on first use. */
export function phoneService(): Promise<Service> {
  opening ??= open().catch((error) => {
    opening = undefined; // let the next call try again
    throw error;
  });
  return opening;
}
