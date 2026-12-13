import { budgetExceedsSalary, budgetStatus, monthSavings } from '../budget';
import { isCategoryId } from '../categories';
import { addDays, isValidDateString, isValidMonth, monthOf, monthRange, today } from '../dates';
import { AMOUNT_MAX, summarize, TOO_LARGE, validateExpense } from '../expenses';
import { emiDueForMonth, loanStatus, monthlyEmi, validateLoan, type Loan } from '../loans';
import { formatMoney } from '../money';
import { isSurplusBucket, validateName } from '../settings';
import { allocate, isValidPercents, spentByBucket, suggestedBudget } from '../split';
import { expenseRepository, loanRepository, settingsRepository, type ExpenseFilters, type Settings } from './repositories';
import type { Sql } from './sql';

/**
 * The app's API without HTTP: one function per endpoint. The Express server calls these from its routes,
 * and the phone app calls them directly, so validation and calculations are the same everywhere.
 * Inputs are `unknown` because they come from outside (a request or a form) and are checked here.
 */

/** A failure with an HTTP-style status and a message that is safe to show the user. */
export class ServiceError extends Error {
  constructor(
    readonly status: number,
    message: string,
    /** Per-field messages for a form, e.g. { amount: 'The amount must be greater than zero.' } */
    readonly fields?: Record<string, string>,
  ) {
    super(message);
  }
}

export const badRequest = (message: string, fields?: Record<string, string>) => new ServiceError(400, message, fields);
export const notFound = (message: string) => new ServiceError(404, message);

/**
 * The latest expense date accepted: one day past today, because a user's "today" can be ahead of the
 * server's in another time zone. The form applies the exact rule with the user's own date.
 */
export function latestAllowedDate() {
  return addDays(today(), 1);
}

function parseId(value: unknown, what: string): number {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0) throw notFound(`${what} not found.`);
  return id;
}

/** The month asked for ("YYYY-MM", from the user's calendar), or the current month when none is given. */
function parseMonth(value: unknown): string {
  if (value === undefined || value === null || value === '') return monthOf(today());
  if (!isValidMonth(value)) throw badRequest('month must look like YYYY-MM.');
  return value;
}

/** Reads and checks { category, search, from, to, sort }, as strings like a URL query has them. */
function parseFilters(query: Record<string, unknown>): ExpenseFilters {
  const text = (key: string) =>
    typeof query[key] === 'string' && query[key] !== '' ? (query[key] as string) : undefined;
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

/** A positive whole number of paise up to AMOUNT_MAX, or null to clear the value. Otherwise an error message. */
function optionalMoney(value: unknown): { value: number | null } | { error: string } {
  if (value === null) return { value: null };
  if (!Number.isSafeInteger(value) || (value as number) <= 0) return { error: 'Enter an amount greater than zero.' };
  if ((value as number) > AMOUNT_MAX) return { error: TOO_LARGE };
  return { value: value as number };
}

/** A loan with its monthly EMI and where it stands in the given month. */
export function loanView(loan: Loan, month: string) {
  return { ...loan, monthly: monthlyEmi(loan), status: loanStatus(loan, month) };
}

export function createService(sql: Sql) {
  const expenses = expenseRepository(sql);
  const loans = loanRepository(sql);
  const settings = settingsRepository(sql);

  return {
    /** The matching expenses and a summary of exactly those expenses. */
    async listExpenses(query: Record<string, unknown> = {}) {
      const list = await expenses.list(parseFilters(query));
      return { expenses: list, summary: summarize(list) };
    },

    async getExpense(id: unknown) {
      const expense = await expenses.get(parseId(id, 'Expense'));
      if (!expense) throw notFound('Expense not found.');
      return expense;
    },

    async createExpense(body: unknown) {
      const result = validateExpense(body, latestAllowedDate());
      if (!result.ok) throw badRequest('Please fix the highlighted fields.', result.errors);
      return expenses.create(result.value);
    },

    async updateExpense(id: unknown, body: unknown) {
      const expenseId = parseId(id, 'Expense');
      const result = validateExpense(body, latestAllowedDate());
      if (!result.ok) throw badRequest('Please fix the highlighted fields.', result.errors);
      const updated = await expenses.update(expenseId, result.value);
      if (!updated) throw notFound('Expense not found. It may have been deleted.');
      return updated;
    },

    async deleteExpense(id: unknown) {
      if (!(await expenses.delete(parseId(id, 'Expense')))) {
        throw notFound('Expense not found. It may have been deleted already.');
      }
    },

    /** The month's budget and salary split, with EMIs blocked in the EMI bucket. */
    async getOverview(monthInput: unknown) {
      if (!isValidMonth(monthInput)) throw badRequest('month must look like YYYY-MM.');
      const month = monthInput;
      const { from, to } = monthRange(month);
      const monthExpenses = await expenses.between(from, to);
      const { monthlyBudget, salary, percents, surplusTo } = await settings.get();
      const emiDue = emiDueForMonth(await loans.list(), month);
      const allocation = allocate(salary ?? 0, percents, emiDue, surplusTo);
      const suggested = suggestedBudget(allocation.buckets);
      const spent = spentByBucket(monthExpenses);
      // EMIs are blocked, so the EMI bucket counts as used by them.
      spent.emi += emiDue;
      const total = monthExpenses.reduce((sum, e) => sum + e.amount, 0);

      return {
        month,
        spent: total,
        /** The user's own budget, or the suggested one when they haven't set it. */
        budget: budgetStatus(monthlyBudget ?? suggested, total),
        budgetIsSuggested: monthlyBudget === null,
        suggestedBudget: suggested,
        allocation,
        spentByBucket: spent,
        /** Salary − spending − EMIs this month; null until a salary is set. */
        savings: monthSavings(salary, total, emiDue),
      };
    },

    getSettings(): Promise<Settings> {
      return settings.get();
    },

    /** Updates only the fields sent: name, monthlyBudget and salary (paise or null), percents and surplusTo. */
    async updateSettings(input: unknown): Promise<Settings> {
      const body = (typeof input === 'object' && input !== null ? input : {}) as Record<string, unknown>;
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
      const next = { ...(await settings.get()), ...changes };
      if (budgetExceedsSalary(next.monthlyBudget, next.salary)) {
        throw 'monthlyBudget' in changes
          ? badRequest('Please fix the highlighted fields.', {
              monthlyBudget: `The budget can't be more than your monthly salary (${formatMoney(next.salary!)}).`,
            })
          : badRequest('Please fix the highlighted fields.', {
              salary: `The salary can't be less than your monthly budget (${formatMoney(next.monthlyBudget!)}). Lower the budget first.`,
            });
      }
      return settings.update(changes);
    },

    /** EMIs with their monthly amount and where each stands in `month`. */
    async listLoans(month: unknown) {
      const m = parseMonth(month);
      return { loans: (await loans.list()).map((l) => loanView(l, m)) };
    },

    async getLoan(id: unknown, month: unknown) {
      const loanId = parseId(id, 'EMI');
      const m = parseMonth(month);
      const loan = await loans.get(loanId);
      if (!loan) throw notFound('EMI not found.');
      return loanView(loan, m);
    },

    /** A new EMI starts in `month`, the user's current month. */
    async createLoan(body: unknown, month: unknown) {
      const m = parseMonth(month);
      const result = validateLoan(body);
      if (!result.ok) throw badRequest('Please fix the highlighted fields.', result.errors);
      return loanView(await loans.create(result.value, m), m);
    },

    /** Changes the name, price and tenure; the start month stays. */
    async updateLoan(id: unknown, body: unknown, month: unknown) {
      const loanId = parseId(id, 'EMI');
      const m = parseMonth(month);
      const result = validateLoan(body);
      if (!result.ok) throw badRequest('Please fix the highlighted fields.', result.errors);
      const updated = await loans.update(loanId, result.value);
      if (!updated) throw notFound('EMI not found. It may have been deleted.');
      return loanView(updated, m);
    },

    async deleteLoan(id: unknown) {
      if (!(await loans.delete(parseId(id, 'EMI')))) throw notFound('EMI not found. It may have been deleted already.');
    },

    /** "Clear all data" in Settings: every expense, EMI and setting, in one transaction. */
    async clearAll() {
      await sql.transaction(async () => {
        await expenses.clear();
        await loans.clear();
        await settings.clear();
      });
    },
  };
}

export type Service = ReturnType<typeof createService>;
