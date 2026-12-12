import { formatMonth, isValidDateString, isValidMonth, monthOf, monthRange, today } from '@salary-split/shared/dates';
import { emiStatus, validateEmiPlan } from '@salary-split/shared/emis';
import { Router, type Request } from 'express';

import { badRequest, HttpError, notFound } from '../errors';
import type { EmiPlanRow, EmiRepository } from '../repositories/emis';
import type { ExpenseRepository } from '../repositories/expenses';
import { latestAllowedDate } from './expenses';

function parseId(req: Request): number {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) throw notFound('EMI plan not found.');
  return id;
}

/** What the API returns for a plan: its details, progress, and whether `month` has been paid. */
function toView(row: EmiPlanRow, month: string, emis: EmiRepository) {
  const { paymentCount, paymentTotal, lastPaymentDate, ...plan } = row;
  const { from, to } = monthRange(month);
  return {
    ...plan,
    /** Payments recorded in the app (expenses linked to this plan). */
    payments: { count: paymentCount, total: paymentTotal },
    status: emiStatus(plan, { count: paymentCount, total: paymentTotal }),
    lastPaymentDate,
    paidThisMonth: emis.hasPaymentBetween(plan.id, from, to),
  };
}

/** ?month=YYYY-MM from the browser (the user's calendar), or the server's month. */
function monthFrom(req: Request): string {
  const month = req.query.month;
  if (month === undefined) return monthOf(today());
  if (!isValidMonth(month)) throw badRequest('month must look like YYYY-MM.');
  return month;
}

/** Monthly EMI still due across unfinished plans, in paise. */
export function emiCommitted(emis: EmiRepository): number {
  return emis
    .list()
    .map((row) => emiStatus(row, { count: row.paymentCount, total: row.paymentTotal }))
    .reduce((sum, s) => sum + s.nextAmount, 0);
}

/**
 * /api/emis: things bought on EMI. POST /:id/payments records one month's EMI as an expense
 * (the plan's category, paid from the EMI bucket), so it counts in the summary, budget and salary split.
 */
export function emiRoutes(emis: EmiRepository, expenses: ExpenseRepository) {
  const router = Router();

  router.get('/', (req, res) => {
    const month = monthFrom(req);
    const plans = emis.list().map((row) => toView(row, month, emis));
    res.json({ plans, committed: emiCommitted(emis) });
  });

  router.get('/:id', (req, res) => {
    const row = emis.get(parseId(req));
    if (!row) throw notFound('EMI plan not found.');
    res.json(toView(row, monthFrom(req), emis));
  });

  router.post('/', (req, res) => {
    const result = validateEmiPlan(req.body);
    if (!result.ok) throw badRequest('Please fix the highlighted fields.', result.errors);
    res.status(201).json(toView(emis.create(result.value), monthFrom(req), emis));
  });

  router.put('/:id', (req, res) => {
    const result = validateEmiPlan(req.body);
    if (!result.ok) throw badRequest('Please fix the highlighted fields.', result.errors);
    const row = emis.update(parseId(req), result.value);
    if (!row) throw notFound('This EMI plan no longer exists.');
    res.json(toView(row, monthFrom(req), emis));
  });

  router.delete('/:id', (req, res) => {
    if (!emis.delete(parseId(req))) throw notFound('This EMI plan no longer exists.');
    res.status(204).end();
  });

  /** Records this month's EMI. Body: { date?: "YYYY-MM-DD" } (default: today). One payment per month. */
  router.post('/:id/payments', (req, res) => {
    const id = parseId(req);
    const body = (typeof req.body === 'object' && req.body !== null ? req.body : {}) as Record<string, unknown>;
    const date = body.date ?? today();
    if (!isValidDateString(date) || date > latestAllowedDate()) {
      throw badRequest('Please fix the highlighted fields.', { date: 'Enter a valid date that is not in the future.' });
    }

    const expense = emis.transaction(() => {
      const row = emis.get(id);
      if (!row) throw notFound('This EMI plan no longer exists.');
      const status = emiStatus(row, { count: row.paymentCount, total: row.paymentTotal });
      if (status.done) throw new HttpError(409, `${row.name} is already fully paid.`);
      const { from, to } = monthRange(monthOf(date));
      if (emis.hasPaymentBetween(id, from, to)) {
        throw new HttpError(409, `The ${row.name} EMI for ${formatMonth(monthOf(date))} is already recorded.`);
      }
      return expenses.create(
        {
          title: `${row.name} EMI ${status.paid + 1}/${status.installments}`,
          amount: status.nextAmount,
          category: row.category,
          bucket: 'emi',
          date,
          description: null,
        },
        id,
      );
    });

    const row = emis.get(id)!;
    res.status(201).json({ expense, plan: toView(row, monthOf(date), emis) });
  });

  return router;
}
