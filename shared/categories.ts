import type { BucketId } from './buckets';

/** The predefined expense categories from the brief. */
export type CategoryId = 'food' | 'travel' | 'shopping' | 'bills' | 'entertainment' | 'others';

export const CATEGORY_IDS: CategoryId[] = ['food', 'travel', 'shopping', 'bills', 'entertainment', 'others'];

/**
 * Display details per category, and the salary-split bucket each one draws from: needs come out of
 * Essentials, wants out of Guilt-free spending.
 */
export const CATEGORIES: Record<CategoryId, { label: string; color: string; bucket: BucketId }> = {
  food: { label: 'Food', color: '#D59A4A', bucket: 'essentials' },
  travel: { label: 'Travel', color: '#5B7FD6', bucket: 'essentials' },
  shopping: { label: 'Shopping', color: '#D2607A', bucket: 'guiltFree' },
  bills: { label: 'Bills', color: '#7C6BD6', bucket: 'essentials' },
  entertainment: { label: 'Entertainment', color: '#4FB3A9', bucket: 'guiltFree' },
  others: { label: 'Others', color: '#8A8A85', bucket: 'guiltFree' },
};

export function isCategoryId(value: unknown): value is CategoryId {
  return CATEGORY_IDS.includes(value as CategoryId);
}
