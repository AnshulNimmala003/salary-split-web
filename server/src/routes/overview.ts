import { budgetStatus } from '@salary-split/shared/budget';
import { isValidMonth, monthRange } from '@salary-split/shared/dates';
import { summarize } from '@salary-split/shared/expenses';
import { spentByBucket, splitSalary, suggestedBudget } from '@salary-split/shared/split';
import { Router } from 'express';

import { badRequest } from '../errors';
import type { ExpenseRepository } from '../repositories/expenses';
import type { SettingsRepository } from '../repositories/settings';

/**
 * GET /api/overview?month=YYYY-MM: one month's spending against the monthly budget and the salary split.
 * The month comes from the browser, so "this month" follows the user's calendar, not the server's.
 */
export function overviewRoutes(expenses: ExpenseRepository, settings: SettingsRepository) {
  const router = Router();

  router.get('/', (req, res) => {
    const month = req.query.month;
    if (!isValidMonth(month)) throw badRequest('month must look like YYYY-MM.');

    const { from, to } = monthRange(month);
    const summary = summarize(expenses.between(from, to));
    const { monthlyBudget, salary, percents } = settings.get();

    res.json({
      month,
      summary,
      budget: monthlyBudget === null ? null : budgetStatus(monthlyBudget, summary.total),
      split:
        salary === null
          ? null
          : {
              salary,
              percents,
              allocated: splitSalary(salary, percents),
              spent: spentByBucket(summary.byCategory),
              suggestedBudget: suggestedBudget(salary, percents),
            },
    });
  });

  return router;
}
