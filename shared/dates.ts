/**
 * Expense dates are calendar dates ("YYYY-MM-DD") with no time or time zone: an expense made on the 5th
 * stays on the 5th wherever the app is opened.
 */

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

/** Earliest date accepted, to catch typos like "0202-05-01". */
export const MIN_DATE = '2000-01-01';

function pad(n: number) {
  return String(n).padStart(2, '0');
}

/** `d` as "YYYY-MM-DD" in local time. */
export function toDateString(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Today's date as "YYYY-MM-DD" in local time. */
export function today(): string {
  return toDateString(new Date());
}

/** True for a real calendar date in "YYYY-MM-DD" form; rejects e.g. "2026-02-30" and "2026-13-01". */
export function isValidDateString(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const match = DATE_PATTERN.exec(value);
  if (!match) return false;
  const [year, month, day] = match.slice(1).map(Number);
  const d = new Date(year, month - 1, day);
  return d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day;
}

/** `date` moved by `days` days, as "YYYY-MM-DD". */
export function addDays(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number);
  return toDateString(new Date(year, month - 1, day + days));
}

/** "YYYY-MM" for a "YYYY-MM-DD" date. */
export function monthOf(date: string): string {
  return date.slice(0, 7);
}

export function isValidMonth(value: unknown): value is string {
  return typeof value === 'string' && MONTH_PATTERN.test(value);
}

/** Moves a "YYYY-MM" month by a number of months: addMonths("2026-01", -1) is "2025-12". */
export function addMonths(month: string, by: number): string {
  const [year, m] = month.split('-').map(Number);
  const d = new Date(year, m - 1 + by, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

/** The `count` months ending with `month`, oldest first. */
export function lastMonths(month: string, count: number): string[] {
  return Array.from({ length: count }, (_, i) => addMonths(month, i - count + 1));
}

/** First and last day of a "YYYY-MM" month. */
export function monthRange(month: string): { from: string; to: string } {
  const [year, m] = month.split('-').map(Number);
  return { from: `${month}-01`, to: `${month}-${pad(new Date(year, m, 0).getDate())}` };
}

/** "2026-12-05" -> "5 Dec 2026". */
export function formatDate(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** "2026-12" -> "December 2026". */
export function formatMonth(month: string): string {
  const [year, m] = month.split('-').map(Number);
  return new Date(year, m - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
}
