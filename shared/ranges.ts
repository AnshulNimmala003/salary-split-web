import { addMonths, formatDate, formatMonth, monthOf, monthRange } from './dates';

/**
 * The date range Home shows: a preset relative to today, or custom dates. `from`/`to` are inclusive
 * "YYYY-MM-DD"; empty means no limit on that side (All time).
 */
export const RANGE_PRESETS = [
  { id: 'thisMonth', label: 'This month' },
  { id: 'lastMonth', label: 'Last month' },
  { id: 'last3', label: 'Last 3 months' },
  { id: 'last6', label: 'Last 6 months' },
  { id: 'thisYear', label: 'This year' },
  { id: 'all', label: 'All time' },
  { id: 'custom', label: 'Custom' },
] as const;

export type RangePreset = (typeof RANGE_PRESETS)[number]['id'];
export type DateRange = { preset: RangePreset; from: string; to: string };

/** The dates a preset covers on `today`. "Last 3 months" is this month and the two before it. */
export function presetRange(preset: Exclude<RangePreset, 'custom'>, today: string): DateRange {
  const month = monthOf(today);
  switch (preset) {
    case 'thisMonth':
      return { preset, from: monthRange(month).from, to: today };
    case 'lastMonth':
      return { preset, ...monthRange(addMonths(month, -1)) };
    case 'last3':
      return { preset, from: monthRange(addMonths(month, -2)).from, to: today };
    case 'last6':
      return { preset, from: monthRange(addMonths(month, -5)).from, to: today };
    case 'thisYear':
      return { preset, from: `${today.slice(0, 4)}-01-01`, to: today };
    case 'all':
      return { preset, from: '', to: '' };
  }
}

/**
 * The calendar month a range falls in, if it lies within one (so the budget card can show that month's
 * budget); otherwise null.
 */
export function singleMonth(range: Pick<DateRange, 'from' | 'to'>): string | null {
  if (!range.from || !range.to) return null;
  return monthOf(range.from) === monthOf(range.to) ? monthOf(range.from) : null;
}

/** The month Trend and Compare count back from: the range's last month, or today's for open-ended ranges. */
export function endMonth(range: Pick<DateRange, 'to'>, today: string): string {
  return monthOf(range.to && range.to < today ? range.to : today);
}

/** "This month", or for custom dates "1 Sep 2026 – 13 Dec 2026" (a whole single month reads "November 2026"). */
export function describeRange(range: DateRange): string {
  if (range.preset !== 'custom') return RANGE_PRESETS.find((p) => p.id === range.preset)!.label;
  const month = singleMonth(range);
  if (month && range.from === monthRange(month).from && range.to === monthRange(month).to) return formatMonth(month);
  if (range.from && range.to) return `${formatDate(range.from)} – ${formatDate(range.to)}`;
  if (range.from) return `From ${formatDate(range.from)}`;
  if (range.to) return `Until ${formatDate(range.to)}`;
  return 'All time';
}
