/** Share of the budget at which the app starts warning that it is nearly used up. */
export const NEAR_LIMIT = 0.8;

export type BudgetStatus = {
  /** Paise. */
  budget: number;
  spent: number;
  /** budget - spent: negative once the budget is exceeded. */
  remaining: number;
  /** spent / budget, e.g. 1.25 when 25% over. */
  used: number;
  /** ok: under 80% used. near: 80% or more. reached: exactly used up. over: spent more than the budget. */
  level: 'ok' | 'near' | 'reached' | 'over';
};

/**
 * Where a month stands against its budget. Works the same whether the spending grew past the budget or the
 * budget was lowered below what was already spent: remaining goes negative and the level is "over".
 */
export function budgetStatus(budget: number, spent: number): BudgetStatus {
  const remaining = budget - spent;
  const used = budget > 0 ? spent / budget : spent > 0 ? Infinity : 0;
  const level = remaining < 0 ? 'over' : remaining === 0 && spent > 0 ? 'reached' : used >= NEAR_LIMIT ? 'near' : 'ok';
  return { budget, spent, remaining, used, level };
}

/** The budget is what you plan to spend out of your salary, so it can't be more than the salary. Unset values pass. */
export function budgetExceedsSalary(budget: number | null, salary: number | null): boolean {
  return budget !== null && salary !== null && budget > salary;
}
