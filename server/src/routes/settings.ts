import { isValidPercents } from '@salary-split/shared/split';
import { budgetExceedsSalary } from '@salary-split/shared/budget';
import { AMOUNT_MAX, TOO_LARGE } from '@salary-split/shared/expenses';
import { formatMoney } from '@salary-split/shared/money';
import { isSurplusBucket, validateName } from '@salary-split/shared/settings';
import { Router } from 'express';

import { badRequest } from '../errors';
import type { Settings, SettingsRepository } from '../repositories/settings';

/** A positive whole number of paise up to AMOUNT_MAX, or null to clear the value. Otherwise an error message. */
function optionalMoney(value: unknown): { value: number | null } | { error: string } {
  if (value === null) return { value: null };
  if (!Number.isSafeInteger(value) || (value as number) <= 0) return { error: 'Enter an amount greater than zero.' };
  if ((value as number) > AMOUNT_MAX) return { error: TOO_LARGE };
  return { value: value as number };
}

export function settingsRoutes(settings: SettingsRepository) {
  const router = Router();

  router.get('/', (_req, res) => {
    res.json(settings.get());
  });

  /** Updates only the fields sent: name, monthlyBudget and salary (paise or null), percents and surplusTo. */
  router.put('/', (req, res) => {
    const body = (typeof req.body === 'object' && req.body !== null ? req.body : {}) as Record<string, unknown>;
    const changes: Partial<Settings> = {};
    const fields: Record<string, string> = {};

    for (const key of ['monthlyBudget', 'salary'] as const) {
      if (!(key in body)) continue;
      const result = optionalMoney(body[key]);
      if ('error' in result) fields[key] = result.error;
      else changes[key] = result.value;
    }
    if ('name' in body) {
      const result = validateName(body.name);
      if (result.ok) changes.name = result.value;
      else fields.name = result.error;
    }
    if ('surplusTo' in body) {
      if (isSurplusBucket(body.surplusTo)) changes.surplusTo = body.surplusTo;
      else fields.surplusTo = 'Pick Short-term goals or Long-term investing.';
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
