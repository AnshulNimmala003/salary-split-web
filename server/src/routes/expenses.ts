import { isCategoryId } from '@salary-split/shared/categories';
import { addDays, isValidDateString, today } from '@salary-split/shared/dates';
import { summarize, validateExpense } from '@salary-split/shared/expenses';
import { Router, type Request } from 'express';

import { badRequest, notFound } from '../errors';
import type { ExpenseFilters, ExpenseRepository } from '../repositories/expenses';

/**
 * The latest expense date accepted. One day past the server's today, because the user's "today" can be
 * ahead of the server's in another time zone; the browser applies the exact rule with the user's own date.
 */
export function latestAllowedDate() {
  return addDays(today(), 1);
}

function parseId(req: Request): number {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) throw notFound('Expense not found.');
  return id;
}

/** Reads and checks ?category=&search=&from=&to=&sort= */
function parseFilters(query: Request['query']): ExpenseFilters {
  const text = (key: string) => (typeof query[key] === 'string' && query[key] !== '' ? (query[key] as string) : undefined);
  const filters: ExpenseFilters = {};
  const fields: Record<string, string> = {};

  const category = text('category');
  if (category !== undefined) {
    if (isCategoryId(category)) filters.category = category;
    else fields.category = 'Unknown category.';
  }

  const search = text('search')?.trim();
  if (search) filters.search = search.slice(0, 100);

  for (const key of ['from', 'to'] as const) {
    const value = text(key);
    if (value === undefined) continue;
    if (isValidDateString(value)) filters[key] = value;
    else fields[key] = 'Enter a valid date.';
  }
  if (filters.from && filters.to && filters.from > filters.to) fields.to = 'The end date must be on or after the start date.';

  const sort = text('sort');
  if (sort !== undefined) {
    if (sort === 'date' || sort === 'amount') filters.sort = sort;
    else fields.sort = 'Sort by date or amount.';
  }

  if (Object.keys(fields).length > 0) throw badRequest('Some filters are not valid.', fields);
  return filters;
}

export function expenseRoutes(expenses: ExpenseRepository) {
  const router = Router();

  /** The matching expenses and a summary of exactly those expenses. */
  router.get('/', (req, res) => {
    const list = expenses.list(parseFilters(req.query));
    res.json({ expenses: list, summary: summarize(list) });
  });

  router.get('/:id', (req, res) => {
    const expense = expenses.get(parseId(req));
    if (!expense) throw notFound('Expense not found.');
    res.json(expense);
  });

  router.post('/', (req, res) => {
    const result = validateExpense(req.body, latestAllowedDate());
    if (!result.ok) throw badRequest('Please fix the highlighted fields.', result.errors);
    res.status(201).json(expenses.create(result.value));
  });

  router.put('/:id', (req, res) => {
    const id = parseId(req);
    const result = validateExpense(req.body, latestAllowedDate());
    if (!result.ok) throw badRequest('Please fix the highlighted fields.', result.errors);
    const updated = expenses.update(id, result.value);
    if (!updated) throw notFound('Expense not found. It may have been deleted.');
    res.json(updated);
  });

  router.delete('/:id', (req, res) => {
    if (!expenses.delete(parseId(req))) throw notFound('Expense not found. It may have been deleted already.');
    res.status(204).end();
  });

  return router;
}
