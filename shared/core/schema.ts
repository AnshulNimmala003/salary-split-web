import { monthOf, today } from '../dates';
import type { Sql } from './sql';

/**
 * Schema changes, applied in order. The database records how many have run (see Sql.getVersion), so
 * changing the schema later means adding an entry to the end of this list, never editing an old one.
 * A new database (such as a fresh install of the phone app) runs them all and ends up in the same state.
 */
const MIGRATIONS: (string | ((sql: Sql) => Promise<void>))[] = [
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
  // 3: things bought on EMI (the earlier design). Each monthly payment was an expense linked through emi_id.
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
  async (sql) => {
    await sql.exec(`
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
    const plans = await sql.all<{ name: string; total: number; monthly: number; paid: number }>(
      `SELECT name, total_amount AS total, monthly_amount AS monthly,
              paid_before + (SELECT COUNT(*) FROM expenses e WHERE e.emi_id = p.id) AS paid
       FROM emi_plans p`,
    );
    const [year, month] = monthOf(today()).split('-').map(Number);
    for (const plan of plans) {
      const months = Math.min(Math.ceil(plan.total / plan.monthly), 120);
      const index = year * 12 + (month - 1) - Math.min(plan.paid, months);
      const start = `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
      await sql.run('INSERT INTO loans (name, price, months, start_month) VALUES (?, ?, ?, ?)', [
        plan.name,
        plan.total,
        months,
        start,
      ]);
    }
  },
  // 5: the monthly EMI as the user enters it (it can include interest). NULL keeps the even split of the price.
  `
  ALTER TABLE loans ADD COLUMN emi INTEGER CHECK (emi > 0);
  `,
  // 6: a down payment paid up front, outside the EMIs (paise; 0 = none).
  `
  ALTER TABLE loans ADD COLUMN down_payment INTEGER NOT NULL DEFAULT 0 CHECK (down_payment >= 0);
  `,
  // 7: money stored in rupees (e.g. 500.75), so the database reads naturally; the app still calculates in
  // whole paise and converts at the edge (repositories.ts). Also drops what the old EMI design left behind:
  // the emi_plans table and expenses.emi_id. SQLite can't change a column's type, so the tables are rebuilt.
  `
  CREATE TABLE expenses_new (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    title       TEXT    NOT NULL CHECK (length(trim(title)) > 0),
    amount      REAL    NOT NULL CHECK (amount > 0),           -- rupees, at most 2 decimals
    category    TEXT    NOT NULL
                CHECK (category IN ('food', 'travel', 'shopping', 'bills', 'entertainment', 'others')),
    bucket      TEXT    NOT NULL
                CHECK (bucket IN ('essentials', 'guiltFree', 'emi', 'shortTerm', 'longTerm')),
    date        TEXT    NOT NULL,                              -- "YYYY-MM-DD"
    description TEXT,
    created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
    updated_at  TEXT    NOT NULL DEFAULT (datetime('now'))
  );
  INSERT INTO expenses_new (id, title, amount, category, bucket, date, description, created_at, updated_at)
    SELECT id, title, amount / 100.0, category,
           COALESCE(bucket, CASE WHEN category IN ('food', 'travel', 'bills') THEN 'essentials' ELSE 'guiltFree' END),
           date, description, created_at, updated_at
    FROM expenses;
  DROP TABLE expenses;
  ALTER TABLE expenses_new RENAME TO expenses;
  CREATE INDEX expenses_by_date ON expenses (date DESC, id DESC);
  DROP TABLE emi_plans;

  CREATE TABLE loans_new (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    name         TEXT    NOT NULL CHECK (length(trim(name)) > 0),
    price        REAL    NOT NULL CHECK (price > 0),             -- rupees
    down_payment REAL    NOT NULL DEFAULT 0 CHECK (down_payment >= 0 AND down_payment < price),
    months       INTEGER NOT NULL CHECK (months BETWEEN 1 AND 120),
    emi          REAL    CHECK (emi > 0),                       -- rupees a month; NULL = even split (older EMIs)
    start_month  TEXT    NOT NULL CHECK (start_month GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]'),
    created_at   TEXT    NOT NULL DEFAULT (datetime('now'))
  );
  INSERT INTO loans_new (id, name, price, down_payment, months, emi, start_month, created_at)
    SELECT id, name, price / 100.0, down_payment / 100.0, months, emi / 100.0, start_month, created_at FROM loans;
  DROP TABLE loans;
  ALTER TABLE loans_new RENAME TO loans;

  CREATE TABLE settings_new (
    id             INTEGER PRIMARY KEY CHECK (id = 1),
    name           TEXT    NOT NULL DEFAULT '',
    monthly_budget REAL    CHECK (monthly_budget > 0),          -- rupees; NULL = use the suggested budget
    salary         REAL    CHECK (salary > 0),                  -- rupees a month; NULL = not entered yet
    percents       TEXT    NOT NULL,                            -- JSON: salary split per bucket
    surplus_to     TEXT    NOT NULL DEFAULT 'shortTerm' CHECK (surplus_to IN ('shortTerm', 'longTerm'))
  );
  INSERT INTO settings_new (id, name, monthly_budget, salary, percents, surplus_to)
    SELECT id, name, monthly_budget / 100.0, salary / 100.0, percents, surplus_to FROM settings;
  DROP TABLE settings;
  ALTER TABLE settings_new RENAME TO settings;
  `,
  // 8: the EMIs table is named as the app calls them (it held "loans" until now).
  `
  ALTER TABLE loans RENAME TO emis;
  `,
];

export const SCHEMA_VERSION = MIGRATIONS.length;

/** Runs the migrations the database hasn't had yet, each in its own transaction, up to `target` (default: all). */
export async function migrate(sql: Sql, target = MIGRATIONS.length): Promise<void> {
  const version = await sql.getVersion();
  for (let i = version; i < target; i++) {
    await sql.transaction(async () => {
      const migration = MIGRATIONS[i];
      if (typeof migration === 'string') await sql.exec(migration);
      else await migration(sql);
      await sql.setVersion(i + 1);
    });
  }
}
