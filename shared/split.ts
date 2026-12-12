import { BUCKET_IDS, type BucketId, type Percents } from './buckets';

/**
 * Buckets paid out every month: day-to-day spending plus EMIs. The monthly budget suggested from the split
 * covers these; Short-term goals and Long-term investing are kept, not spent.
 */
export const SPENDING_BUCKETS: BucketId[] = ['essentials', 'guiltFree', 'emi'];

export function totalPercent(percents: Percents): number {
  return BUCKET_IDS.reduce((sum, id) => sum + percents[id], 0);
}

/** Whole percentages from 0 to 100 for every bucket, adding up to exactly 100. */
export function isValidPercents(percents: unknown): percents is Percents {
  if (typeof percents !== 'object' || percents === null) return false;
  const p = percents as Record<string, unknown>;
  return (
    BUCKET_IDS.every((id) => Number.isInteger(p[id]) && (p[id] as number) >= 0 && (p[id] as number) <= 100) &&
    totalPercent(p as Percents) === 100
  );
}

/**
 * Splits the salary into buckets. Each share is rounded down to whole paise and any leftover goes to
 * Essentials, so the buckets always add up to exactly the salary.
 */
export function splitSalary(salary: number, percents: Percents): Record<BucketId, number> {
  const split = { essentials: 0, guiltFree: 0, emi: 0, shortTerm: 0, longTerm: 0 };
  let allocated = 0;
  for (const id of BUCKET_IDS) {
    split[id] = Math.floor((salary * percents[id]) / 100);
    allocated += split[id];
  }
  split.essentials += salary - allocated;
  return split;
}

/** What the spending buckets add up to: a sensible monthly budget for this salary and split. */
export function suggestedBudget(salary: number, percents: Percents): number {
  const split = splitSalary(salary, percents);
  return SPENDING_BUCKETS.reduce((sum, id) => sum + split[id], 0);
}

/** Spending per bucket: each expense counts against the bucket it was paid from. */
export function spentByBucket(expenses: { amount: number; bucket: BucketId }[]): Record<BucketId, number> {
  const spent = { essentials: 0, guiltFree: 0, emi: 0, shortTerm: 0, longTerm: 0 };
  for (const e of expenses) spent[e.bucket] += e.amount;
  return spent;
}
