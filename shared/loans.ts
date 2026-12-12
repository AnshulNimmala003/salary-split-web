import { AMOUNT_MAX, TOO_LARGE } from './expenses';

/**
 * A product bought on EMI, e.g. a phone paid off over 12 months. Its monthly instalment is blocked in the
 * EMI bucket from its first month until it ends. Money in paise.
 */
export type Loan = {
  id: number;
  /** What was bought, e.g. "iPhone 16". */
  name: string;
  /** The product's price. */
  price: number;
  /** Tenure: the number of monthly instalments. */
  months: number;
  /**
   * The monthly EMI the user entered, e.g. from the bank's schedule, which may include interest. Null means
   * the price split evenly over the tenure.
   */
  emi: number | null;
  /** Month of the first instalment, "YYYY-MM". */
  startMonth: string;
};

export type LoanInput = Pick<Loan, 'name' | 'price' | 'months' | 'emi'>;
/** What the EMI maths needs; `emi` left out means the even split. */
type Terms = Pick<Loan, 'price' | 'months'> & { emi?: number | null };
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

  // Optional: blank means "split the price evenly".
  const emi = raw.emi === undefined || raw.emi === null || raw.emi === '' ? null : raw.emi;
  if (emi !== null) {
    if (typeof emi !== 'number' || !Number.isFinite(emi)) errors.emi = 'Enter the monthly EMI, or leave it blank.';
    else if (!Number.isInteger(emi)) errors.emi = 'Use at most two decimal places.';
    else if (emi <= 0) errors.emi = 'The EMI must be greater than zero.';
    else if (emi > AMOUNT_MAX) errors.emi = TOO_LARGE;
    else if (!errors.price && !errors.months && emi * (months as number) < (price as number)) {
      errors.emi = `${months} EMIs of this amount don't cover the price. Check the amount or the tenure.`;
    }
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, value: { name, price: price as number, months: months as number, emi: emi as number | null } };
}

/**
 * The monthly EMI: the amount the user entered, or else the price split evenly, rounded down to the paisa.
 * With the even split the last instalment takes the leftover paise, so the total is exactly the price.
 */
export function monthlyEmi(loan: Terms): number {
  return loan.emi ?? Math.floor(loan.price / loan.months);
}

export function lastEmi(loan: Terms): number {
  return loan.emi ?? loan.price - monthlyEmi(loan) * (loan.months - 1);
}

/** Everything that will be paid: the price, or with an entered EMI, EMI × tenure (which may include interest). */
export function totalPayable(loan: Terms): number {
  return loan.emi === null || loan.emi === undefined ? loan.price : loan.emi * loan.months;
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
export function loanStatus(loan: Terms & Pick<Loan, 'startMonth'>, month: string): LoanStatus {
  const start = monthIndex(loan.startMonth);
  // 1 in the first instalment's month, `months` in the last one's.
  const instalment = monthIndex(month) - start + 1;
  const paid = Math.min(Math.max(instalment, 0), loan.months);
  const total = totalPayable(loan);
  const paidAmount = paid === loan.months ? total : paid * monthlyEmi(loan);
  const due = instalment >= 1 && instalment <= loan.months;
  return {
    paid,
    left: loan.months - paid,
    remaining: total - paidAmount,
    dueThisMonth: !due ? 0 : instalment === loan.months ? lastEmi(loan) : monthlyEmi(loan),
    done: instalment >= loan.months,
    lastMonth: monthFromIndex(start + loan.months - 1),
  };
}

/** Total of all EMI instalments that fall in `month`. */
export function emiDueForMonth(loans: (Terms & Pick<Loan, 'startMonth'>)[], month: string): number {
  return loans.reduce((sum, loan) => sum + loanStatus(loan, month).dueThisMonth, 0);
}
