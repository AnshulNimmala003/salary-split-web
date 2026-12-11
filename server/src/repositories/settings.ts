import { DEFAULT_PERCENTS, type Percents } from '@salary-split/shared/buckets';

import type { Db } from '../db';

export type Settings = {
  /** Paise; null until the user sets one. */
  monthlyBudget: number | null;
  /** Paise; null until the user enters one. */
  salary: number | null;
  /** How the salary is split across the buckets. */
  percents: Percents;
};

type Row = { monthly_budget: number | null; salary: number | null; percents: string };

export function settingsRepository(db: Db) {
  const select = db.prepare('SELECT monthly_budget, salary, percents FROM settings WHERE id = 1');
  const upsert = db.prepare(
    `INSERT INTO settings (id, monthly_budget, salary, percents) VALUES (1, @monthlyBudget, @salary, @percents)
     ON CONFLICT (id) DO UPDATE
     SET monthly_budget = excluded.monthly_budget, salary = excluded.salary, percents = excluded.percents`,
  );

  return {
    get(): Settings {
      const row = select.get() as Row | undefined;
      if (!row) return { monthlyBudget: null, salary: null, percents: DEFAULT_PERCENTS };
      return { monthlyBudget: row.monthly_budget, salary: row.salary, percents: JSON.parse(row.percents) };
    },

    /** Changes only the fields given. */
    update(changes: Partial<Settings>): Settings {
      const next = { ...this.get(), ...changes };
      upsert.run({ ...next, percents: JSON.stringify(next.percents) });
      return next;
    },
  };
}

export type SettingsRepository = ReturnType<typeof settingsRepository>;
