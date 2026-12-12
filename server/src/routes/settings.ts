import { isValidPercents } from '@salary-split/shared/split';
import { budgetExceedsSalary } from '@salary-split/shared/budget';
import { AMOUNT_MAX } from '@salary-split/shared/expenses';
import { formatMoney } from '@salary-split/shared/money';
import { Router } from 'express';

import { badRequest } from '../errors';
import type { Settings, SettingsRepository } from '../repositories/settings';

/** A positive whole number of paise, or null to clear the value. */
function optionalMoney(value: unknown): number | null | 'invalid' {
  if (value === null) return null;
  return Number.isSafeInteger(value) && (value as number) > 0 && (value as number) <= AMOUNT_MAX ? (value as number) : 'invalid';
}

export function settingsRoutes(settings: SettingsRepository) {
  const router = Router();

  router.get('/', (_req, res) => {
    res.json(settings.get());
  });

  /** Updates only the fields sent: monthlyBudget, salary (paise or null) and percents. */
  router.put('/', (req, res) => {
    const body = (typeof req.body === 'object' && req.body !== null ? req.body : {}) as Record<string, unknown>;
    const changes: Partial<Settings> = {};
    const fields: Record<string, string> = {};

    for (const key of ['monthlyBudget', 'salary'] as const) {
      if (!(key in body)) continue;
      const value = optionalMoney(body[key]);
      if (value === 'invalid') fields[key] = 'Enter an amount greater than zero.';
      else changes[key] = value;
    }
    if ('percents' in body) {
      if (isValidPercents(body.percents)) changes.percents = body.percents;
      else fields.percents = 'Use whole percentages that add up to 100.';
    }

    if (Object.keys(fields).length > 0) throw badRequest('Please fix the highlighted fields.', fields);
    if (Object.keys(changes).length === 0) throw badRequest('Nothing to update.');

    // Check the values as they will be after this update, so a change to either one is caught.
    const next = { ...settings.get(), ...changes };
    if (budgetExceedsSalary(next.monthlyBudget, next.salary)) {
      throw 'monthlyBudget' in changes
        ? badRequest('Please fix the highlighted fields.', {
            monthlyBudget: `The budget can't be more than your monthly salary (${formatMoney(next.salary!)}).`,
          })
        : badRequest('Please fix the highlighted fields.', {
            salary: `The salary can't be less than your monthly budget (${formatMoney(next.monthlyBudget!)}). Lower the budget first.`,
          });
    }
    res.json(settings.update(changes));
  });

  return router;
}
