import { isValidMonth, monthOf, today } from '@salary-split/shared/dates';
import { loanStatus, monthlyEmi, validateLoan, type Loan } from '@salary-split/shared/loans';
import { Router, type Request } from 'express';

import { badRequest, notFound } from '../errors';
import type { LoanRepository } from '../repositories/loans';

/** A loan with its monthly EMI and where it stands in the requested month. */
export function loanView(loan: Loan, month: string) {
  return { ...loan, monthly: monthlyEmi(loan), status: loanStatus(loan, month) };
}

function parseId(req: Request): number {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) throw notFound('EMI not found.');
  return id;
}

/** The month asked for (?month=YYYY-MM, from the user's calendar), or the server's current month. */
function monthFrom(req: Request): string {
  const month = req.query.month ?? req.body?.month;
  if (month === undefined) return monthOf(today());
  if (!isValidMonth(month)) throw badRequest('month must look like YYYY-MM.');
  return month;
}

/**
 * /api/loans: products bought on EMI. Each has a name, price and tenure; a new one starts in the month given
 * (the user's current month), and its instalments are blocked in the EMI bucket until it ends.
 */
export function loanRoutes(loans: LoanRepository) {
  const router = Router();

  router.get('/', (req, res) => {
    const month = monthFrom(req);
    res.json({ loans: loans.list().map((l) => loanView(l, month)) });
  });

  router.get('/:id', (req, res) => {
    const loan = loans.get(parseId(req));
    if (!loan) throw notFound('EMI not found.');
    res.json(loanView(loan, monthFrom(req)));
  });

  router.post('/', (req, res) => {
    const month = monthFrom(req);
    const result = validateLoan(req.body);
    if (!result.ok) throw badRequest('Please fix the highlighted fields.', result.errors);
    res.status(201).json(loanView(loans.create(result.value, month), month));
  });

  router.put('/:id', (req, res) => {
    const id = parseId(req);
    const result = validateLoan(req.body);
    if (!result.ok) throw badRequest('Please fix the highlighted fields.', result.errors);
    const updated = loans.update(id, result.value);
    if (!updated) throw notFound('EMI not found. It may have been deleted.');
    res.json(loanView(updated, monthFrom(req)));
  });

  router.delete('/:id', (req, res) => {
    if (!loans.delete(parseId(req))) throw notFound('EMI not found. It may have been deleted already.');
    res.status(204).end();
  });

  return router;
}
