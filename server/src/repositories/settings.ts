import { DEFAULT_PERCENTS, type Percents } from '@salary-split/shared/buckets';
import type { SurplusBucket } from '@salary-split/shared/settings';

import type { Db } from '../db';

export type Settings = {
  /** Shown in the greeting on Home; '' until the user enters it. */
  name: string;
  /** Paise; null means "use the suggested budget" (Essentials + Guilt-free). */
  monthlyBudget: number | null;
  /** Paise; null until the user enters one. */
  salary: number | null;
  /** How the salary is split across the buckets. */
  percents: Percents;
  /** Where unused EMI money goes. */
  surplusTo: SurplusBucket;
};

export const DEFAULT_SETTINGS: Settings = {
  name: '',
  monthlyBudget: null,
  salary: null,
  percents: DEFAULT_PERCENTS,
  surplusTo: 'shortTerm',
};

type Row = { name: string; monthly_budget: number | null; salary: number | null; percents: string; surplus_to: SurplusBucket };

export function settingsRepository(db: Db) {
  const select = db.prepare('SELECT name, monthly_budget, salary, percents, surplus_to FROM settings WHERE id = 1');
  const upsert = db.prepare(
    `INSERT INTO settings (id, name, monthly_budget, salary, percents, surplus_to)
     VALUES (1, @name, @monthlyBudget, @salary, @percents, @surplusTo)
     ON CONFLICT (id) DO UPDATE
     SET name = excluded.name, monthly_budget = excluded.monthly_budget, salary = excluded.salary,
         percents = excluded.percents, surplus_to = excluded.surplus_to`,
  );
  const clear = db.prepare('DELETE FROM settings');

  return {
    get(): Settings {
      const row = select.get() as Row | undefined;
      if (!row) return DEFAULT_SETTINGS;
      return {
        name: row.name,
        monthlyBudget: row.monthly_budget,
        salary: row.salary,
        percents: JSON.parse(row.percents),
        surplusTo: row.surplus_to,
      };
    },

    /** Changes only the fields given. */
    update(changes: Partial<Settings>): Settings {
      const next = { ...this.get(), ...changes };
      upsert.run({ ...next, percents: JSON.stringify(next.percents) });
      return next;
    },

    clear(): void {
      clear.run();
    },
  };
}

export type SettingsRepository = ReturnType<typeof settingsRepository>;
