import { budgetStatus } from '@salary-split/shared/budget';
import { isValidMonth, lastMonths, monthRange } from '@salary-split/shared/dates';
import { summarize } from '@salary-split/shared/expenses';
import { spentByBucket, splitSalary, suggestedBudget } from '@salary-split/shared/split';
import { Router } from 'express';

import { badRequest } from '../errors';
import type { ExpenseRepository } from '../repositories/expenses';
import type { SettingsRepository } from '../repositories/settings';

/** How many months the spending trend covers, ending with the requested month. */
export const TREND_MONTHS = 6;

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
    const monthExpenses = expenses.between(from, to);
    const summary = summarize(monthExpenses);
    const { monthlyBudget, salary, percents } = settings.get();

    // Spending per month for the trend chart; months with nothing spent are filled in as 0.
    const months = lastMonths(month, TREND_MONTHS);
    const totals = new Map(
      expenses.monthlyTotals(monthRange(months[0]).from, to).map((row) => [row.month, row.total]),
    );
    const trend = months.map((m) => ({ month: m, total: totals.get(m) ?? 0 }));

    res.json({
      month,
      summary,
      trend,
      budget: monthlyBudget === null ? null : budgetStatus(monthlyBudget, summary.total),
      split:
        salary === null
          ? null
          : {
              salary,
              percents,
              allocated: splitSalary(salary, percents),
              spent: spentByBucket(monthExpenses),
              suggestedBudget: suggestedBudget(salary, percents),
            },
    });
  });

  return router;
}
