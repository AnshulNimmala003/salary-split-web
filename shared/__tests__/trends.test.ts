import { describe, expect, it } from 'vitest';

import { comparePeriods, monthsEnding, PERIODS } from '../trends';

const e = (date: string, amount: number, category: 'food' | 'bills' = 'food') => ({ date, amount, category });

describe('comparePeriods', () => {
  const expenses = [
    e('2026-12-02', 300_00),
    e('2026-12-10', 200_00, 'bills'),
    e('2026-11-05', 400_00),
    e('2026-10-01', 100_00, 'bills'),
    e('2026-09-30', 50_00),
    e('2025-12-31', 999_00),
  ];

  it('compares this month with last month, charting both', () => {
    const c = comparePeriods(expenses, '2026-12', 1);
    expect(c).toMatchObject({ months: ['2026-12'], total: 500_00, previousTotal: 400_00, change: 100_00, average: 500_00 });
    expect(c.changeRatio).toBeCloseTo(0.25);
    expect(c.monthly).toEqual([
      { month: '2026-11', total: 400_00 },
      { month: '2026-12', total: 500_00 },
    ]);
    expect(c.byCategory).toMatchObject({ food: 300_00, bills: 200_00 });
    expect(c.previousByCategory).toMatchObject({ food: 400_00, bills: 0 });
  });

  it('compares 3 months with the 3 before, crossing a year', () => {
    const c = comparePeriods(expenses, '2026-12', 3);
    expect(c.months).toEqual(['2026-10', '2026-11', '2026-12']);
    expect(c).toMatchObject({ total: 1000_00, previousTotal: 50_00, change: 950_00, average: 333_00 });
    expect(c.monthly.map((m) => m.total)).toEqual([100_00, 400_00, 500_00]);
    const jan = comparePeriods([e('2025-12-01', 10_00)], '2026-01', 1);
    expect(jan).toMatchObject({ total: 0, previousTotal: 10_00, change: -10_00, changeRatio: -1 });
  });

  it('gives no percentage when nothing was spent before', () => {
    const c = comparePeriods(expenses, '2026-12', 12);
    expect(c.monthly).toHaveLength(12);
    expect(c.previousTotal).toBe(999_00);
    expect(comparePeriods([e('2026-12-01', 5_00)], '2026-12', 6).changeRatio).toBeNull();
    expect(comparePeriods([], '2026-12', 1)).toMatchObject({ total: 0, change: 0, changeRatio: null, average: 0 });
  });

  it('lists the periods offered', () => {
    expect(PERIODS.map((p) => [p.id, p.months])).toEqual([
      ['1M', 1],
      ['3M', 3],
      ['6M', 6],
      ['1Y', 12],
    ]);
    expect(monthsEnding('2026-02', 3)).toEqual(['2025-12', '2026-01', '2026-02']);
  });
});
