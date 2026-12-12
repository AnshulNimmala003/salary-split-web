import { AMOUNT_MAX, TOO_LARGE } from './expenses';
import { formatMoney } from './money';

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
  /** Paid up front, outside the EMIs; 0 if none. The EMIs cover the rest of the price. */
  downPayment: number;
  /** Tenure: the number of monthly instalments. */
  months: number;
  /**
   * The monthly EMI the user entered, e.g. from the bank's schedule, which may include interest. Null only for
   * EMIs saved before it was asked for: those split the amount after the down payment evenly over the tenure.
   */
  emi: number | null;
  /** Month of the first instalment, "YYYY-MM". */
  startMonth: string;
};

export type LoanInput = Pick<Loan, 'name' | 'price' | 'months' | 'downPayment'> & { emi: number };
/** What the EMI maths needs; a missing `emi` means the even split, a missing down payment means none. */
type Terms = Pick<Loan, 'price' | 'months'> & { emi?: number | null; downPayment?: number };

/** The part of the price the EMIs pay for: the price less the down payment. */
export function financedAmount(loan: Terms): number {
  return loan.price - (loan.downPayment ?? 0);
}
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

  // Optional: blank means no down payment.
  const down = raw.downPayment === undefined || raw.downPayment === null || raw.downPayment === '' ? 0 : raw.downPayment;
  if (typeof down !== 'number' || !Number.isFinite(down)) errors.downPayment = 'Enter the down payment, or leave it blank.';
  else if (!Number.isInteger(down)) errors.downPayment = 'Use at most two decimal places.';
  else if (down < 0) errors.downPayment = "The down payment can't be negative.";
  else if (!errors.price && down >= (price as number)) {
    errors.downPayment = 'The down payment must be less than the price, so something is left for the EMIs.';
  }

  const months = raw.months;
  if (typeof months !== 'number' || !Number.isInteger(months) || months < 1) {
    errors.months = 'Enter the number of months, like 12.';
  } else if (months > MAX_TENURE) errors.months = `The tenure can be at most ${MAX_TENURE} months.`;

  const emi = raw.emi;
  if (typeof emi !== 'number' || !Number.isFinite(emi)) errors.emi = 'Enter the monthly EMI.';
  else if (!Number.isInteger(emi)) errors.emi = 'Use at most two decimal places.';
  else if (emi <= 0) errors.emi = 'The EMI must be greater than zero.';
  else if (emi > AMOUNT_MAX) errors.emi = TOO_LARGE;
  else if (!errors.price && !errors.downPayment && !errors.months) {
    const left = (price as number) - (down as number);
    const n = months as number;
    // Allow up to ₹1 short per instalment, since banks round EMIs.
    if (emi * n + 100 * n <= left) {
      errors.emi = `${n} ${n === 1 ? 'EMI' : 'EMIs'} of ${formatMoney(emi)} come to ${formatMoney(emi * n)}, less than the ${formatMoney(left)} left to pay${(down as number) > 0 ? ' after the down payment' : ''}. Check the EMI, tenure or down payment.`;
    }
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    value: { name, price: price as number, downPayment: down as number, months: months as number, emi: emi as number },
  };
}

/**
 * The monthly EMI: the amount the user entered, or else (for older EMIs) the amount after the down payment
 * split evenly, rounded down to the paisa, with the last instalment taking the leftover paise.
 */
export function monthlyEmi(loan: Terms): number {
  return loan.emi ?? Math.floor(financedAmount(loan) / loan.months);
}

export function lastEmi(loan: Terms): number {
  return loan.emi ?? financedAmount(loan) - monthlyEmi(loan) * (loan.months - 1);
}

/** All the instalments together: EMI × tenure, which may include interest. */
export function totalPayable(loan: Terms): number {
  return loan.emi === null || loan.emi === undefined ? financedAmount(loan) : loan.emi * loan.months;
}

/** What the product costs in the end: the down payment plus every instalment. */
export function totalCost(loan: Terms): number {
  return (loan.downPayment ?? 0) + totalPayable(loan);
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
