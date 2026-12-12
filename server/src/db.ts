import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

import Database from 'better-sqlite3';

export type Db = Database.Database;

/**
 * Schema changes, applied in order. SQLite's `user_version` records how many have run, so changing the
 * schema later means adding an entry to the end of this list, never editing an old one.
 */
const MIGRATIONS = [
  `
  CREATE TABLE expenses (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    title       TEXT    NOT NULL CHECK (length(trim(title)) > 0),
    amount      INTEGER NOT NULL CHECK (amount > 0),          -- paise, so decimals stay exact
    category    TEXT    NOT NULL
                CHECK (category IN ('food', 'travel', 'shopping', 'bills', 'entertainment', 'others')),
    date        TEXT    NOT NULL,                              -- "YYYY-MM-DD"
    description TEXT,
    created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
    updated_at  TEXT    NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX expenses_by_date ON expenses (date DESC, id DESC);

  -- A single row of user settings.
  CREATE TABLE settings (
    id             INTEGER PRIMARY KEY CHECK (id = 1),
    monthly_budget INTEGER CHECK (monthly_budget > 0),         -- paise; NULL = no budget set
    salary         INTEGER CHECK (salary > 0),                 -- paise; NULL = no salary entered
    percents       TEXT    NOT NULL                            -- JSON: salary split per bucket
  );
  `,
  // 2: which salary bucket paid for each expense. Existing rows get their category's bucket.
  `
  ALTER TABLE expenses ADD COLUMN bucket TEXT
    CHECK (bucket IN ('essentials', 'guiltFree', 'emi', 'shortTerm', 'longTerm'));
  UPDATE expenses
    SET bucket = CASE WHEN category IN ('food', 'travel', 'bills') THEN 'essentials' ELSE 'guiltFree' END;
  `,
  // 3: things bought on EMI. Each monthly payment is an expense linked to its plan through emi_id.
  `
  CREATE TABLE emi_plans (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    name           TEXT    NOT NULL CHECK (length(trim(name)) > 0),
    category       TEXT    NOT NULL
                   CHECK (category IN ('food', 'travel', 'shopping', 'bills', 'entertainment', 'others')),
    total_amount   INTEGER NOT NULL CHECK (total_amount > 0),           -- paise
    monthly_amount INTEGER NOT NULL CHECK (monthly_amount > 0 AND monthly_amount <= total_amount),
    paid_before    INTEGER NOT NULL DEFAULT 0 CHECK (paid_before >= 0), -- EMIs paid before using the app
    created_at     TEXT    NOT NULL DEFAULT (datetime('now'))
  );
  -- Deleting a plan keeps its payments as ordinary expenses: the money was really spent.
  ALTER TABLE expenses ADD COLUMN emi_id INTEGER REFERENCES emi_plans (id) ON DELETE SET NULL;
  CREATE INDEX expenses_by_emi ON expenses (emi_id);
  `,
];

/** Opens (or creates) the database and brings its schema up to date. Pass ":memory:" for tests. */
export function openDb(path: string): Db {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new Database(path);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON'); // SQLite leaves REFERENCES unenforced unless asked

  const version = db.pragma('user_version', { simple: true }) as number;
  for (let i = version; i < MIGRATIONS.length; i++) {
    db.transaction(() => {
      db.exec(MIGRATIONS[i]);
      db.pragma(`user_version = ${i + 1}`);
    })();
  }
  return db;
}
