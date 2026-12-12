import { budgetStatus } from '@salary-split/shared/budget';
import { isValidMonth, lastMonths, monthRange } from '@salary-split/shared/dates';
import { summarize } from '@salary-split/shared/expenses';
import { spentByBucket, splitSalary, suggestedBudget } from '@salary-split/shared/split';
import { Router } from 'express';

import { badRequest } from '../errors';
import type { ExpenseRepository } from '../repositories/expenses';
import type { EmiRepository } from '../repositories/emis';
import type { SettingsRepository } from '../repositories/settings';
import { emiCommitted } from './emis';

/** How many months the spending trend can cover, ending with the requested month. 6 when not given. */
export const TREND_LENGTHS = [3, 6, 12];

/**
 * GET /api/overview?month=YYYY-MM&months=3|6|12: one month's spending against the monthly budget and the salary split.
 * The month comes from the browser, so "this month" follows the user's calendar, not the server's.
 */
export function overviewRoutes(expenses: ExpenseRepository, settings: SettingsRepository, emis: EmiRepository) {
  const router = Router();

  router.get('/', (req, res) => {
    const month = req.query.month;
    if (!isValidMonth(month)) throw badRequest('month must look like YYYY-MM.');
    const trendLength = req.query.months === undefined ? 6 : Number(req.query.months);
    if (!TREND_LENGTHS.includes(trendLength)) throw badRequest('months must be 3, 6 or 12.');

    const { from, to } = monthRange(month);
    const monthExpenses = expenses.between(from, to);
    const summary = summarize(monthExpenses);
    const { monthlyBudget, salary, percents } = settings.get();

    // Spending per month for the trend chart; months with nothing spent are filled in as 0.
    const months = lastMonths(month, trendLength);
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
              /** Monthly EMI still due across unfinished EMI plans, to compare with the EMI bucket. */
              emiCommitted: emiCommitted(emis),
            },
    });
  });

  return router;
}
