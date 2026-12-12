/** Material Design Icons names (https://pictogrammers.com/library/mdi/); the client maps them to SVG paths. */
export type IconName = 'home-outline' | 'party-popper' | 'credit-card-outline' | 'target' | 'chart-line';

export type BucketId = 'essentials' | 'guiltFree' | 'emi' | 'shortTerm' | 'longTerm';

export type Percents = Record<BucketId, number>;

export const BUCKET_IDS: BucketId[] = ['essentials', 'guiltFree', 'emi', 'shortTerm', 'longTerm'];

export const BUCKETS: Record<
  BucketId,
  { label: string; description: string; color: string; icon: IconName }
> = {
  essentials: {
    label: 'Essentials',
    description: 'Rent, groceries, bills, transport',
    color: '#007AFF',
    icon: 'home-outline',
  },
  guiltFree: {
    label: 'Guilt-free spending',
    description: 'Eating out, shopping, fun',
    color: '#FF2D55',
    icon: 'party-popper',
  },
  emi: {
    label: 'EMI',
    description: 'Loan and credit card repayments',
    color: '#FF9500',
    icon: 'credit-card-outline',
  },
  shortTerm: {
    label: 'Short-term goals',
    description: 'Trips, gadgets, emergency fund',
    color: '#34C759',
    icon: 'target',
  },
  longTerm: {
    label: 'Long-term investing',
    description: 'SIPs, stocks, retirement',
    color: '#AF52DE',
    icon: 'chart-line',
  },
};

/** Buckets that hold money set aside rather than spent; going over is a good thing. */
export const SAVINGS_BUCKETS: BucketId[] = ['shortTerm', 'longTerm'];

export const DEFAULT_PERCENTS: Percents = {
  essentials: 55,
  guiltFree: 5,
  emi: 10,
  shortTerm: 15,
  longTerm: 15,
};

export function isBucketId(value: unknown): value is BucketId {
  return typeof value === 'string' && (BUCKET_IDS as string[]).includes(value);
}
