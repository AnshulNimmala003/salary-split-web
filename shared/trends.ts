import { CATEGORY_IDS, type CategoryId } from './categories';

/** A comparison window: this period and the one just before it, each `months` long. */
export type PeriodId = '1M' | '3M' | '6M' | '1Y';

export const PERIODS: { id: PeriodId; months: number; previousLabel: string }[] = [
  { id: '1M', months: 1, previousLabel: 'last month' },
  { id: '3M', months: 3, previousLabel: 'the 3 months before' },
  { id: '6M', months: 6, previousLabel: 'the 6 months before' },
  { id: '1Y', months: 12, previousLabel: 'the year before' },
];

/** Moves a "YYYY-MM" month by a number of months: shiftMonth("2026-01", -1) is "2025-12". */
export function shiftMonth(month: string, by: number): string {
  const [year, m] = month.split('-').map(Number);
  const d = new Date(year, m - 1 + by, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** The `count` months ending with `month`, oldest first. */
export function monthsEnding(month: string, count: number): string[] {
  return Array.from({ length: count }, (_, i) => shiftMonth(month, i - count + 1));
}

/** "2026-12" -> "Dec"; with the year when asked ("Dec 2026"). */
export function shortMonth(month: string, withYear = false): string {
  const [year, m] = month.split('-').map(Number);
  return new Date(year, m - 1, 1).toLocaleDateString('en-IN', withYear ? { month: 'short', year: 'numeric' } : { month: 'short' });
}

type Spend = { date: string; amount: number; category: CategoryId };

export type MonthTotal = { month: string; total: number };

export type PeriodComparison = {
  /** This period's months, oldest first; the last is `endMonth`. */
  months: string[];
  total: number;
  previousTotal: number;
  /** total - previousTotal: positive means more was spent this period. */
  change: number;
  /** change as a share of previousTotal, or null when nothing was spent before (no fair percentage). */
  changeRatio: number | null;
  byCategory: Record<CategoryId, number>;
  previousByCategory: Record<CategoryId, number>;
  /**
   * One bar per month for the chart: this period's months, plus last month when the period is a
   * single month, so there's always something to compare against.
   */
  monthly: MonthTotal[];
  /** Average per month of this period, rounded to whole rupees (in paise). */
  average: number;
};

const emptyByCategory = () => Object.fromEntries(CATEGORY_IDS.map((c) => [c, 0])) as Record<CategoryId, number>;

/** This period (the `months` months ending with `endMonth`) against the same length of time just before it. */
export function comparePeriods(expenses: Spend[], endMonth: string, months: number): PeriodComparison {
  const current = monthsEnding(endMonth, months);
  const previous = monthsEnding(shiftMonth(endMonth, -months), months);
  const chartMonths = months === 1 ? [previous[0], endMonth] : current;

  const perMonth = new Map<string, number>();
  const byCategory = emptyByCategory();
  const previousByCategory = emptyByCategory();
  const inCurrent = new Set(current);
  const inPrevious = new Set(previous);

  for (const e of expenses) {
    const month = e.date.slice(0, 7);
    perMonth.set(month, (perMonth.get(month) ?? 0) + e.amount);
    if (inCurrent.has(month)) byCategory[e.category] += e.amount;
    else if (inPrevious.has(month)) previousByCategory[e.category] += e.amount;
  }

  const sum = (list: string[]) => list.reduce((s, m) => s + (perMonth.get(m) ?? 0), 0);
  const total = sum(current);
  const previousTotal = sum(previous);
  const change = total - previousTotal;

  return {
    months: current,
    total,
    previousTotal,
    change,
    changeRatio: previousTotal > 0 ? change / previousTotal : null,
    byCategory,
    previousByCategory,
    monthly: chartMonths.map((month) => ({ month, total: perMonth.get(month) ?? 0 })),
    average: Math.round(total / months / 100) * 100,
  };
}
