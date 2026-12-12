import { AMOUNT_MAX, TOO_LARGE } from './expenses';

/**
 * A product bought on EMI, e.g. a phone paid off over 12 months. Its monthly instalment is blocked in the
 * EMI bucket from its first month until it ends. Money in paise.
 */
export type Loan = {
  id: number;
  /** What was bought, e.g. "iPhone 16". */
  name: string;
  /** The product's price: the total of all instalments. */
  price: number;
  /** Tenure: the number of monthly instalments. */
  months: number;
  /** Month of the first instalment, "YYYY-MM". */
  startMonth: string;
};

export type LoanInput = Pick<Loan, 'name' | 'price' | 'months'>;
export type LoanFieldErrors = Partial<Record<keyof LoanInput, string>>;

export const LOAN_NAME_MAX = 100;
export const MAX_TENURE = 120;

/** Checks a loan and returns it cleaned up, or a message per invalid field. Runs in the browser and on the server. */
export function validateLoan(
  input: unknown,
): { ok: true; value: LoanInput } | { ok: false; errors: LoanFieldErrors } {
  const raw = (typeof input === 'object' && input !== null ? input : {}) as Record<string, unknown>;
  const errors: LoanFieldErrors = {};

  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (name === '') errors.name = 'Enter the product name.';
  else if (name.length > LOAN_NAME_MAX) errors.name = `Keep the name to ${LOAN_NAME_MAX} characters or fewer.`;

  const price = raw.price;
  if (typeof price !== 'number' || !Number.isFinite(price)) errors.price = 'Enter the price.';
  else if (!Number.isInteger(price)) errors.price = 'Use at most two decimal places.';
  else if (price <= 0) errors.price = 'The price must be greater than zero.';
  else if (price > AMOUNT_MAX) errors.price = TOO_LARGE;

  const months = raw.months;
  if (typeof months !== 'number' || !Number.isInteger(months) || months < 1) {
    errors.months = 'Enter the number of months, like 12.';
  } else if (months > MAX_TENURE) errors.months = `The tenure can be at most ${MAX_TENURE} months.`;
  else if (!errors.price && (price as number) < months) errors.price = 'The price is too small to split over that many months.';

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, value: { name, price: price as number, months: months as number } };
}

/**
 * The monthly EMI: the price split evenly, rounded down to the paisa. The last instalment takes the
 * leftover paise, so the instalments always add up to exactly the price.
 */
export function monthlyEmi(loan: Pick<Loan, 'price' | 'months'>): number {
  return Math.floor(loan.price / loan.months);
}

export function lastEmi(loan: Pick<Loan, 'price' | 'months'>): number {
  return loan.price - monthlyEmi(loan) * (loan.months - 1);
}

export type LoanStatus = {
  /** Instalments paid so far, counting this month's. */
  paid: number;
  /** Instalments still to come after this month. */
  left: number;
  /** Amount still to repay after this month's instalment. */
  remaining: number;
  /** This month's instalment, or 0 if none falls in this month. */
  dueThisMonth: number;
  done: boolean;
  /** Month of the final instalment, "YYYY-MM". */
  lastMonth: string;
};

/** Months since year 0, so month arithmetic is plain subtraction. */
function monthIndex(month: string): number {
  const [year, m] = month.split('-').map(Number);
  return year * 12 + (m - 1);
}

function monthFromIndex(index: number): string {
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
}

/** Where a loan stands in `month` ("YYYY-MM"). */
export function loanStatus(loan: Pick<Loan, 'price' | 'months' | 'startMonth'>, month: string): LoanStatus {
  const start = monthIndex(loan.startMonth);
  // 1 in the first instalment's month, `months` in the last one's.
  const instalment = monthIndex(month) - start + 1;
  const paid = Math.min(Math.max(instalment, 0), loan.months);
  const paidAmount = paid === loan.months ? loan.price : paid * monthlyEmi(loan);
  const due = instalment >= 1 && instalment <= loan.months;
  return {
    paid,
    left: loan.months - paid,
    remaining: loan.price - paidAmount,
    dueThisMonth: !due ? 0 : instalment === loan.months ? lastEmi(loan) : monthlyEmi(loan),
    done: instalment >= loan.months,
    lastMonth: monthFromIndex(start + loan.months - 1),
  };
}

/** Total of all EMI instalments that fall in `month`. */
export function emiDueForMonth(loans: Pick<Loan, 'price' | 'months' | 'startMonth'>[], month: string): number {
  return loans.reduce((sum, loan) => sum + loanStatus(loan, month).dueThisMonth, 0);
}
