import type { BucketId } from './buckets';

/** The predefined expense categories from the brief. */
export type CategoryId = 'food' | 'travel' | 'shopping' | 'bills' | 'entertainment' | 'others';

export const CATEGORY_IDS: CategoryId[] = ['food', 'travel', 'shopping', 'bills', 'entertainment', 'others'];

/**
 * Display details per category, and the salary-split bucket each one draws from: needs come out of
 * Essentials, wants out of Guilt-free spending.
 */
export const CATEGORIES: Record<CategoryId, { label: string; color: string; bucket: BucketId }> = {
  food: { label: 'Food', color: '#FF9500', bucket: 'essentials' },
  travel: { label: 'Travel', color: '#007AFF', bucket: 'essentials' },
  shopping: { label: 'Shopping', color: '#FF2D55', bucket: 'guiltFree' },
  bills: { label: 'Bills', color: '#5856D6', bucket: 'essentials' },
  entertainment: { label: 'Entertainment', color: '#00C7BE', bucket: 'guiltFree' },
  others: { label: 'Others', color: '#8E8E93', bucket: 'guiltFree' },
};

export function isCategoryId(value: unknown): value is CategoryId {
  return CATEGORY_IDS.includes(value as CategoryId);
}
