import { Capacitor } from '@capacitor/core';
import type { BucketId, Percents } from '@salary-split/shared/buckets';
import type { BudgetStatus, Savings } from '@salary-split/shared/budget';
import { ServiceError, type Service } from '@salary-split/shared/core/service';
import type { CategoryId } from '@salary-split/shared/categories';
import type { Expense, ExpenseInput, Summary } from '@salary-split/shared/expenses';
import type { Loan, LoanInput, LoanStatus } from '@salary-split/shared/loans';
import type { SurplusBucket } from '@salary-split/shared/settings';
import type { Allocation } from '@salary-split/shared/split';

/** Talks to the Express API. Components call these functions and never build URLs or parse responses themselves. */

export type ExpenseFilters = {
  category?: CategoryId;
  search?: string;
  from?: string;
  to?: string;
};

export type Settings = {
  name: string;
  monthlyBudget: number | null;
  salary: number | null;
  percents: Percents;
  surplusTo: SurplusBucket;
};

export type Overview = {
  month: string;
  /** Total of the month's expenses. */
  spent: number;
  /** Against the user's own budget, or the suggested one when they haven't set it. */
  budget: BudgetStatus;
  budgetIsSuggested: boolean;
  suggestedBudget: number;
  /** This month's salary split, with the EMIs blocked in the EMI bucket. */
  allocation: Allocation;
  /** Spent per bucket this month; the EMI bucket counts the EMIs due. */
  spentByBucket: Record<BucketId, number>;
  /** Salary − spending − EMIs this month; null until a salary is set. */
  savings: Savings | null;
};

/** An EMI with its monthly amount and where it stands this month. */
export type LoanView = Loan & { monthly: number; status: LoanStatus };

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

/** In the browser: the Express API over HTTP. */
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

const httpApi = {
  listExpenses: (filters: ExpenseFilters = {}) =>
    request<{ expenses: Expense[]; summary: Summary }>('GET', `/expenses${query(filters)}`),
  getExpense: (id: number) => request<Expense>('GET', `/expenses/${id}`),
  createExpense: (input: ExpenseInput) => request<Expense>('POST', '/expenses', input),
  updateExpense: (id: number, input: ExpenseInput) => request<Expense>('PUT', `/expenses/${id}`, input),
  deleteExpense: (id: number) => request<void>('DELETE', `/expenses/${id}`),
  getOverview: (month: string) => request<Overview>('GET', `/overview${query({ month })}`),
  getSettings: () => request<Settings>('GET', '/settings'),
  updateSettings: (changes: Partial<Settings>) => request<Settings>('PUT', '/settings', changes),
  listLoans: (month: string) => request<{ loans: LoanView[] }>('GET', `/loans${query({ month })}`),
  getLoan: (id: number, month: string) => request<LoanView>('GET', `/loans/${id}${query({ month })}`),
  /** A new EMI starts in `month`, the user's current month. */
  createLoan: (input: LoanInput, month: string) => request<LoanView>('POST', '/loans', { ...input, month }),
  updateLoan: (id: number, input: LoanInput, month: string) =>
    request<LoanView>('PUT', `/loans/${id}${query({ month })}`, input),
  deleteLoan: (id: number) => request<void>('DELETE', `/loans/${id}`),
  /** Deletes every expense, EMI and setting. */
  clearAll: () => request<void>('DELETE', '/data'),
};

/**
 * In the Android/iOS app: the same service the server runs, called directly on the phone's own SQLite
 * database. Its errors become the same ApiError the browser gets, so forms show messages the same way.
 */
let phoneQueue: Promise<unknown> = Promise.resolve();

/**
 * Runs phone calls one at a time. Each plugin call crosses to native code and back, so without a queue a
 * page loading data could slip its queries into the middle of another call's transaction.
 */
function onPhone<T>(call: (service: Service) => Promise<T>): Promise<T> {
  const result = phoneQueue.then(() => callPhone(call));
  phoneQueue = result.catch(() => undefined);
  return result;
}

async function callPhone<T>(call: (service: Service) => Promise<T>): Promise<T> {
  const { phoneService } = await import('./native/phone-database');
  let service: Service;
  try {
    service = await phoneService();
  } catch (error) {
    console.error(error);
    throw new ApiError("Couldn't open the app's data. Please close the app and open it again.", 0);
  }
  try {
    return await call(service);
  } catch (error) {
    if (error instanceof ServiceError) throw new ApiError(error.message, error.status, error.fields);
    console.error(error);
    throw new ApiError('Something went wrong saving your data. Please try again.', 500);
  }
}

const phoneApi: typeof httpApi = {
  listExpenses: (filters = {}) => onPhone((s) => s.listExpenses(filters)),
  getExpense: (id) => onPhone((s) => s.getExpense(id)),
  createExpense: (input) => onPhone((s) => s.createExpense(input)),
  updateExpense: (id, input) => onPhone((s) => s.updateExpense(id, input)),
  deleteExpense: (id) => onPhone((s) => s.deleteExpense(id)),
  getOverview: (month) => onPhone((s) => s.getOverview(month)),
  getSettings: () => onPhone((s) => s.getSettings()),
  updateSettings: (changes) => onPhone((s) => s.updateSettings(changes)),
  listLoans: (month) => onPhone((s) => s.listLoans(month)),
  getLoan: (id, month) => onPhone((s) => s.getLoan(id, month)),
  createLoan: (input, month) => onPhone((s) => s.createLoan(input, month)),
  updateLoan: (id, input, month) => onPhone((s) => s.updateLoan(id, input, month)),
  deleteLoan: (id) => onPhone((s) => s.deleteLoan(id)),
  clearAll: () => onPhone((s) => s.clearAll()),
};

/** The one place the app talks to its data: over HTTP in a browser, on the device inside the phone app. */
export const api = Capacitor.isNativePlatform() ? phoneApi : httpApi;
