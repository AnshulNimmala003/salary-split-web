import type { BucketId, Percents } from '@salary-split/shared/buckets';
import type { BudgetStatus } from '@salary-split/shared/budget';
import type { CategoryId } from '@salary-split/shared/categories';
import type { EmiPlan, EmiPlanInput, EmiStatus } from '@salary-split/shared/emis';
import type { Expense, ExpenseInput, Summary } from '@salary-split/shared/expenses';

/** Talks to the Express API. Components call these functions and never build URLs or parse responses themselves. */

export type ExpenseFilters = {
  category?: CategoryId;
  search?: string;
  from?: string;
  to?: string;
  sort?: 'date' | 'amount';
};

export type Settings = { monthlyBudget: number | null; salary: number | null; percents: Percents };

export type Overview = {
  month: string;
  summary: Summary;
  /** Total spent per month, oldest first, ending with `month` (6 months unless asked for 3 or 12). */
  trend: { month: string; total: number }[];
  budget: BudgetStatus | null;
  split: {
    salary: number;
    percents: Percents;
    allocated: Record<BucketId, number>;
    spent: Record<BucketId, number>;
    suggestedBudget: number;
    /** Monthly EMI still due across unfinished EMI plans. */
    emiCommitted: number;
  } | null;
};

/** An EMI plan with its progress, and whether the requested month's EMI has been recorded. */
export type EmiPlanView = EmiPlan & {
  /** Payments recorded in the app: how many, and their total in paise. */
  payments: { count: number; total: number };
  status: EmiStatus;
  lastPaymentDate: string | null;
  paidThisMonth: boolean;
};

/** A failed request, with a message to show and, for forms, a message per field. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly fields: Record<string, string> = {},
  ) {
    super(message);
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError("Can't reach the server. Check that it's running and try again.", 0);
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(data?.error ?? `Request failed (${res.status}).`, res.status, data?.fields);
  return data as T;
}

function query(params: Record<string, string | undefined>) {
  const entries = Object.entries(params).filter((e): e is [string, string] => !!e[1]);
  return entries.length ? `?${new URLSearchParams(entries)}` : '';
}

export const api = {
  listExpenses: (filters: ExpenseFilters = {}) =>
    request<{ expenses: Expense[]; summary: Summary }>('GET', `/expenses${query(filters)}`),
  getExpense: (id: number) => request<Expense>('GET', `/expenses/${id}`),
  createExpense: (input: ExpenseInput) => request<Expense>('POST', '/expenses', input),
  updateExpense: (id: number, input: ExpenseInput) => request<Expense>('PUT', `/expenses/${id}`, input),
  deleteExpense: (id: number) => request<void>('DELETE', `/expenses/${id}`),
  getOverview: (month: string, months?: number) =>
    request<Overview>('GET', `/overview${query({ month, months: months === undefined ? undefined : String(months) })}`),
  getSettings: () => request<Settings>('GET', '/settings'),
  updateSettings: (changes: Partial<Settings>) => request<Settings>('PUT', '/settings', changes),
  listEmis: (month: string) => request<{ plans: EmiPlanView[]; committed: number }>('GET', `/emis${query({ month })}`),
  getEmi: (id: number) => request<EmiPlanView>('GET', `/emis/${id}`),
  createEmi: (input: EmiPlanInput) => request<EmiPlanView>('POST', '/emis', input),
  updateEmi: (id: number, input: EmiPlanInput) => request<EmiPlanView>('PUT', `/emis/${id}`, input),
  deleteEmi: (id: number) => request<void>('DELETE', `/emis/${id}`),
  /** Records one month's EMI as an expense; date defaults to today on the server, so the client sends its own. */
  payEmi: (id: number, date: string) =>
    request<{ expense: Expense; plan: EmiPlanView }>('POST', `/emis/${id}/payments`, { date }),
};
