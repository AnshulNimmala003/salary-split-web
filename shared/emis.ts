import { isCategoryId, type CategoryId } from './categories';
import { AMOUNT_MAX, TOO_LARGE } from './expenses';

/**
 * Something bought on EMI: the total to repay and the monthly instalment. Each month's payment is recorded
 * as an ordinary expense (paid from the EMI bucket) linked to the plan, so it counts everywhere an expense does.
 */
export type EmiPlan = {
  id: number;
  /** What was bought, e.g. "Phone". */
  name: string;
  /** The category its payments are recorded under, e.g. Shopping. */
  category: CategoryId;
  /** Paise: the full amount to repay. */
  totalAmount: number;
  /** Paise: the instalment paid each month. */
  monthlyAmount: number;
  /** EMIs already paid before the plan was added to the app. */
  paidBefore: number;
};

export type EmiPlanInput = Omit<EmiPlan, 'id'>;

/** Where a plan stands, worked out from the plan and the payments recorded in the app. */
export type EmiStatus = {
  /** How many EMIs the plan has in total (the last one can be smaller). */
  installments: number;
  /** EMIs paid so far: those paid before, plus payments recorded in the app. */
  paid: number;
  /** EMIs still to pay. */
  remaining: number;
  /** Paise repaid so far, and still to repay. */
  paidAmount: number;
  remainingAmount: number;
  /** Paise for the next payment: the monthly EMI, or less for the final one. 0 when done. */
  nextAmount: number;
  done: boolean;
};

export const EMI_NAME_MAX = 100;

export type EmiFieldErrors = Partial<Record<keyof EmiPlanInput, string>>;

export function installmentsFor(totalAmount: number, monthlyAmount: number): number {
  return Math.ceil(totalAmount / monthlyAmount);
}

/**
 * Checks a plan and returns it cleaned up, or a message per invalid field. Amounts are paise, like expenses.
 * Runs in the browser and again on the server.
 */
export function validateEmiPlan(
  input: unknown,
): { ok: true; value: EmiPlanInput } | { ok: false; errors: EmiFieldErrors } {
  const raw = (typeof input === 'object' && input !== null ? input : {}) as Record<string, unknown>;
  const errors: EmiFieldErrors = {};

  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (name === '') errors.name = 'Enter what you bought.';
  else if (name.length > EMI_NAME_MAX) errors.name = `Keep the name under ${EMI_NAME_MAX} characters.`;

  if (!isCategoryId(raw.category)) errors.category = 'Pick a category.';

  const money = (value: unknown, label: string): string | undefined => {
    if (typeof value !== 'number' || !Number.isFinite(value)) return `Enter the ${label}.`;
    if (!Number.isInteger(value)) return 'Use at most two decimal places.';
    if (value <= 0) return `The ${label} must be greater than zero.`;
    if (value > AMOUNT_MAX) return TOO_LARGE;
    return undefined;
  };
  const totalError = money(raw.totalAmount, 'total amount');
  if (totalError) errors.totalAmount = totalError;
  const monthlyError = money(raw.monthlyAmount, 'monthly EMI');
  if (monthlyError) errors.monthlyAmount = monthlyError;
  else if (!totalError && (raw.monthlyAmount as number) > (raw.totalAmount as number)) {
    errors.monthlyAmount = "The monthly EMI can't be more than the total amount.";
  }

  const paidBefore = raw.paidBefore ?? 0;
  if (!Number.isInteger(paidBefore) || (paidBefore as number) < 0) {
    errors.paidBefore = 'Enter a whole number of EMIs, like 0 or 3.';
  } else if (!totalError && !monthlyError && !errors.monthlyAmount) {
    const installments = installmentsFor(raw.totalAmount as number, raw.monthlyAmount as number);
    if ((paidBefore as number) > installments) {
      errors.paidBefore = `This plan has only ${installments} EMIs.`;
    }
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    value: {
      name,
      category: raw.category as CategoryId,
      totalAmount: raw.totalAmount as number,
      monthlyAmount: raw.monthlyAmount as number,
      paidBefore: paidBefore as number,
    },
  };
}

/**
 * Works out progress from the plan and its recorded payments (count and total in paise). EMIs paid before
 * the plan was added count at the monthly amount; recorded payments count at what was actually paid.
 */
export function emiStatus(
  plan: Pick<EmiPlan, 'totalAmount' | 'monthlyAmount' | 'paidBefore'>,
  payments: { count: number; total: number } = { count: 0, total: 0 },
): EmiStatus {
  const installments = installmentsFor(plan.totalAmount, plan.monthlyAmount);
  const paidAmount = Math.min(plan.totalAmount, plan.paidBefore * plan.monthlyAmount + payments.total);
  const remainingAmount = plan.totalAmount - paidAmount;
  const remaining = Math.ceil(remainingAmount / plan.monthlyAmount);
  return {
    installments,
    paid: Math.min(installments, plan.paidBefore + payments.count),
    remaining,
    paidAmount,
    remainingAmount,
    nextAmount: Math.min(plan.monthlyAmount, remainingAmount),
    done: remainingAmount === 0,
  };
}
