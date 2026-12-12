import { isBucketId, type BucketId } from './buckets';
import { CATEGORIES, CATEGORY_IDS, isCategoryId, type CategoryId } from './categories';
import { isValidDateString, MIN_DATE } from './dates';

/** Money is always a whole number of paise (₹1 = 100 paise), so sums never pick up floating-point errors. */
export type Expense = {
  id: number;
  title: string;
  /** Paise. */
  amount: number;
  category: CategoryId;
  /** The salary bucket it counts in: its category's (Food -> Essentials, Shopping -> Guilt-free...) unless the user picked another. */
  bucket: BucketId;
  /** "YYYY-MM-DD" */
  date: string;
  description: string | null;
};

/** What a user submits to create or edit an expense. Leave the bucket out (or null) to use the category's. */
export type ExpenseInput = Omit<Expense, 'id' | 'bucket'> & { bucket?: BucketId | null };

/** The bucket a category's expenses count in. */
export function defaultBucket(category: CategoryId): BucketId {
  return CATEGORIES[category].bucket;
}

export const TITLE_MAX = 100;
export const DESCRIPTION_MAX = 500;
/** ₹1 crore: far above any real expense, low enough to catch a slip of the keyboard. */
export const AMOUNT_MAX = 1_00_00_000 * 100;
/** Message for any amount above AMOUNT_MAX (expenses, budget, salary). */
export const TOO_LARGE = "The amount can't be more than ₹1,00,00,000.";

export type FieldErrors = Partial<Record<keyof ExpenseInput, string>>;

export type ValidationResult = { ok: true; value: Omit<Expense, 'id'> } | { ok: false; errors: FieldErrors };

/**
 * Checks an expense against the business rules and returns it cleaned up (trimmed title, empty description
 * as null), or a message per invalid field. Runs in the browser for instant feedback and on the server,
 * which never trusts the browser.
 *
 * @param latestDate the latest date allowed ("YYYY-MM-DD"); expenses can't be in the future.
 */
export function validateExpense(input: unknown, latestDate: string): ValidationResult {
  const raw = (typeof input === 'object' && input !== null ? input : {}) as Record<string, unknown>;
  const errors: FieldErrors = {};

  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  if (title === '') errors.title = 'Enter a title.';
  else if (title.length > TITLE_MAX) errors.title = `Keep the title to ${TITLE_MAX} characters or fewer.`;

  const amount = raw.amount;
  if (typeof amount !== 'number' || !Number.isFinite(amount)) errors.amount = 'Enter an amount.';
  else if (!Number.isInteger(amount)) errors.amount = 'Use at most two decimal places.';
  else if (amount <= 0) errors.amount = 'The amount must be greater than zero.';
  else if (amount > AMOUNT_MAX) errors.amount = TOO_LARGE;

  if (!isCategoryId(raw.category)) errors.category = 'Pick a category.';

  // Optional: when missing, the category decides (see defaultBucket).
  let bucket: BucketId | undefined;
  if (raw.bucket === undefined || raw.bucket === null || raw.bucket === '') {
    if (isCategoryId(raw.category)) bucket = defaultBucket(raw.category);
  } else if (isBucketId(raw.bucket)) bucket = raw.bucket;
  else errors.bucket = 'Pick one of the five buckets.';

  const date = raw.date;
  if (!isValidDateString(date)) errors.date = 'Enter a valid date.';
  else if (date < MIN_DATE) errors.date = 'The date is too far in the past.';
  else if (date > latestDate) errors.date = "The date can't be in the future.";

  let description: string | null = null;
  if (raw.description !== undefined && raw.description !== null) {
    if (typeof raw.description !== 'string') errors.description = 'The description must be text.';
    else if (raw.description.trim().length > DESCRIPTION_MAX) {
      errors.description = `Keep the description to ${DESCRIPTION_MAX} characters or fewer.`;
    } else description = raw.description.trim() || null;
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    value: {
      title,
      amount: amount as number,
      category: raw.category as CategoryId,
      bucket: bucket!,
      date: date as string,
      description,
    },
  };
}

/** Most recent first; for the same day, the one added last comes first. */
export function compareByDateDesc(a: Expense, b: Expense): number {
  return a.date === b.date ? b.id - a.id : a.date < b.date ? 1 : -1;
}

export type Summary = {
  /** Paise. */
  total: number;
  count: number;
  /** Paise per category; every category is present, 0 if unused. */
  byCategory: Record<CategoryId, number>;
  /** The category (or categories, on a tie) with the most spending; empty when nothing is spent. */
  topCategories: CategoryId[];
};

export function summarize(expenses: Expense[]): Summary {
  const byCategory = Object.fromEntries(CATEGORY_IDS.map((id) => [id, 0])) as Record<CategoryId, number>;
  let total = 0;
  for (const e of expenses) {
    byCategory[e.category] += e.amount;
    total += e.amount;
  }
  const highest = Math.max(...CATEGORY_IDS.map((id) => byCategory[id]));
  const topCategories = highest > 0 ? CATEGORY_IDS.filter((id) => byCategory[id] === highest) : [];
  return { total, count: expenses.length, byCategory, topCategories };
}

/**
 * An existing expense that looks like the same purchase entered again: same title (ignoring case and spaces),
 * amount, category and date. The app asks before saving such an expense rather than refusing it,
 * because buying the same thing twice in a day is real (two bus tickets).
 */
export function findDuplicate(expenses: Expense[], input: ExpenseInput, ignoreId?: number): Expense | undefined {
  const title = input.title.trim().toLowerCase();
  return expenses.find(
    (e) =>
      e.id !== ignoreId &&
      e.title.trim().toLowerCase() === title &&
      e.amount === input.amount &&
      e.category === input.category &&
      e.date === input.date,
  );
}
