import { BUCKETS } from '@salary-split/shared/buckets';
import { CATEGORIES } from '@salary-split/shared/categories';
import type { Expense } from '@salary-split/shared/expenses';

/** Quotes a CSV cell when needed, and defuses values a spreadsheet would run as a formula. */
function cell(value: string): string {
  const safe = /^[=+\-@]/.test(value) ? `'${value}` : value;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function toCsv(expenses: Expense[]): string {
  const header = ['Date', 'Title', 'Category', 'Paid from', 'Amount (INR)', 'Description'];
  const rows = expenses.map((e) => [
    e.date,
    e.title,
    CATEGORIES[e.category].label,
    BUCKETS[e.bucket].label,
    (e.amount / 100).toFixed(2),
    e.description ?? '',
  ]);
  return [header, ...rows].map((row) => row.map(cell).join(',')).join('\r\n');
}

/** Saves the expenses as a .csv file in the browser. */
export function downloadCsv(expenses: Expense[], fileName: string) {
  const url = URL.createObjectURL(new Blob([toCsv(expenses)], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}
