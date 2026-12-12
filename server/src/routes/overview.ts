import { budgetStatus } from '@salary-split/shared/budget';
import { isValidMonth, monthRange } from '@salary-split/shared/dates';
import { emiDueForMonth } from '@salary-split/shared/loans';
import { allocate, spentByBucket, suggestedBudget } from '@salary-split/shared/split';
import { Router } from 'express';

import { badRequest } from '../errors';
import type { ExpenseRepository } from '../repositories/expenses';
import type { LoanRepository } from '../repositories/loans';
import type { SettingsRepository } from '../repositories/settings';

/**
 * GET /api/overview?month=YYYY-MM: the month's budget and salary split.
 * The month comes from the browser, so "this month" follows the user's calendar, not the server's.
 */
export function overviewRoutes(expenses: ExpenseRepository, settings: SettingsRepository, loans: LoanRepository) {
  const router = Router();

  router.get('/', (req, res) => {
    const month = req.query.month;
    if (!isValidMonth(month)) throw badRequest('month must look like YYYY-MM.');

    const { from, to } = monthRange(month);
    const monthExpenses = expenses.between(from, to);
    const { monthlyBudget, salary, percents, surplusTo } = settings.get();
    const emiDue = emiDueForMonth(loans.list(), month);
    const allocation = allocate(salary ?? 0, percents, emiDue, surplusTo);
    const suggested = suggestedBudget(allocation.buckets);
    const spent = spentByBucket(monthExpenses);
    // EMIs are blocked, so the EMI bucket counts as used by them.
    spent.emi += emiDue;

    res.json({
      month,
      spent: monthExpenses.reduce((sum, e) => sum + e.amount, 0),
      /** The user's own budget, or the suggested one when they haven't set it. */
      budget: budgetStatus(monthlyBudget ?? suggested, monthExpenses.reduce((sum, e) => sum + e.amount, 0)),
      budgetIsSuggested: monthlyBudget === null,
      suggestedBudget: suggested,
      allocation,
      spentByBucket: spent,
    });
  });

  return router;
}
