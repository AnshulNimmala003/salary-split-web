import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

import { monthOf, today } from '@salary-split/shared/dates';
import Database from 'better-sqlite3';

export type Db = Database.Database;

/**
 * Schema changes, applied in order. SQLite's `user_version` records how many have run, so changing the
 * schema later means adding an entry to the end of this list, never editing an old one.
 */
const MIGRATIONS: (string | ((db: Db) => void))[] = [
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
  // 4: the 3-page layout. The user's name and where unused EMI money goes; EMIs become products with a price
  // and tenure whose instalments are blocked in the EMI bucket. EMI payments recorded as expenses go back to
  // their category's bucket, so they aren't counted twice in the EMI bucket; buckets users picked are kept.
  (db) => {
    db.exec(`
      ALTER TABLE settings ADD COLUMN name TEXT NOT NULL DEFAULT '';
      ALTER TABLE settings ADD COLUMN surplus_to TEXT NOT NULL DEFAULT 'shortTerm'
        CHECK (surplus_to IN ('shortTerm', 'longTerm'));
      CREATE TABLE loans (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        name        TEXT    NOT NULL CHECK (length(trim(name)) > 0),
        price       INTEGER NOT NULL CHECK (price > 0),                  -- paise
        months      INTEGER NOT NULL CHECK (months BETWEEN 1 AND 120),
        start_month TEXT    NOT NULL CHECK (start_month GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]'),
        created_at  TEXT    NOT NULL DEFAULT (datetime('now'))
      );
      UPDATE expenses
        SET bucket = CASE WHEN category IN ('food', 'travel', 'bills') THEN 'essentials' ELSE 'guiltFree' END
        WHERE emi_id IS NOT NULL;
    `);
    // Old EMI plans become loans: the price is the plan's total, and the start month is set so the EMIs
    // already paid (before the app, plus those recorded in it) fall in the months before this one.
    const plans = db
      .prepare(
        `SELECT name, total_amount AS total, monthly_amount AS monthly,
                paid_before + (SELECT COUNT(*) FROM expenses e WHERE e.emi_id = p.id) AS paid
         FROM emi_plans p`,
      )
      .all() as { name: string; total: number; monthly: number; paid: number }[];
    const [year, month] = monthOf(today()).split('-').map(Number);
    const insert = db.prepare('INSERT INTO loans (name, price, months, start_month) VALUES (?, ?, ?, ?)');
    for (const plan of plans) {
      const months = Math.min(Math.ceil(plan.total / plan.monthly), 120);
      const index = year * 12 + (month - 1) - Math.min(plan.paid, months);
      const start = `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
      insert.run(plan.name, plan.total, months, start);
    }
  },
];

/** Opens (or creates) the database and brings its schema up to date. Pass ":memory:" for tests. */
export function openDb(path: string): Db {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new Database(path);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON'); // SQLite leaves REFERENCES unenforced unless asked
  upgrade(db);
  return db;
}

/** For tests: an in-memory database stopped at an older schema version, to test upgrading it. */
export function openDbAt(version: number): Db {
  const db = new Database(':memory:');
  upgrade(db, version);
  return db;
}

/** Runs the migrations the database hasn't had yet, up to `target` (default: all). */
export function upgrade(db: Db, target = MIGRATIONS.length): void {
  const version = db.pragma('user_version', { simple: true }) as number;
  for (let i = version; i < target; i++) {
    db.transaction(() => {
      const migration = MIGRATIONS[i];
      if (typeof migration === 'string') db.exec(migration);
      else migration(db);
      db.pragma(`user_version = ${i + 1}`);
    })();
  }
}
