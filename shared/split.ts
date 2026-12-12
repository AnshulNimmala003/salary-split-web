import { BUCKET_IDS, type BucketId, type Percents } from './buckets';
import type { SurplusBucket } from './settings';

export type BucketAmounts = Record<BucketId, number>;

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
export function splitSalary(salary: number, percents: Percents): BucketAmounts {
  const split = { essentials: 0, guiltFree: 0, emi: 0, shortTerm: 0, longTerm: 0 };
  let allocated = 0;
  for (const id of BUCKET_IDS) {
    split[id] = Math.floor((salary * percents[id]) / 100);
    allocated += split[id];
  }
  split.essentials += salary - allocated;
  return split;
}

export type Allocation = {
  /** What each bucket gets this month. Always adds up to the salary. */
  buckets: BucketAmounts;
  /** The EMI bucket's usual share by percentage. */
  emiShare: number;
  /** EMIs due this month, blocked in the EMI bucket. */
  emiDue: number;
  /** Unused EMI share moved to the surplus bucket. */
  surplus: number;
  /** EMIs above the EMI share, taken from the other buckets. */
  shortfall: number;
  /** The EMIs cost more than the whole salary. */
  emiOverSalary: boolean;
};

const NON_EMI: Exclude<BucketId, 'emi'>[] = ['essentials', 'guiltFree', 'shortTerm', 'longTerm'];

/**
 * This month's split. The EMI bucket holds exactly the EMIs due:
 * - EMIs below the EMI share: the unused part goes to `surplusTo` (Short-term goals or Long-term investing).
 * - EMIs above it: the extra comes out of the other buckets in proportion to their percentages.
 */
export function allocate(salary: number, percents: Percents, emiDue: number, surplusTo: SurplusBucket): Allocation {
  const usual = splitSalary(salary, percents);
  const emiShare = usual.emi;

  if (emiDue <= emiShare) {
    const surplus = emiShare - emiDue;
    const buckets = { ...usual, emi: emiDue };
    buckets[surplusTo] += surplus;
    return { buckets, emiShare, emiDue, surplus, shortfall: 0, emiOverSalary: false };
  }

  const emi = Math.min(emiDue, salary);
  const rest = salary - emi;
  const otherPercent = NON_EMI.reduce((sum, id) => sum + percents[id], 0);
  const buckets: BucketAmounts = { essentials: 0, guiltFree: 0, emi, shortTerm: 0, longTerm: 0 };
  let given = 0;
  if (otherPercent > 0) {
    for (const id of NON_EMI) {
      buckets[id] = Math.floor((rest * percents[id]) / otherPercent);
      given += buckets[id];
    }
  }
  buckets.essentials += rest - given;
  return { buckets, emiShare, emiDue, surplus: 0, shortfall: emi - emiShare, emiOverSalary: emiDue > salary };
}

/** The suggested spending budget: what Essentials and Guilt-free spending get, the buckets expenses go into. */
export function suggestedBudget(buckets: BucketAmounts): number {
  return buckets.essentials + buckets.guiltFree;
}

/** Spending per bucket: each expense counts against the bucket it was paid from. */
export function spentByBucket(expenses: { amount: number; bucket: BucketId }[]): Record<BucketId, number> {
  const spent = { essentials: 0, guiltFree: 0, emi: 0, shortTerm: 0, longTerm: 0 };
  for (const e of expenses) spent[e.bucket] += e.amount;
  return spent;
}
