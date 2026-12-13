import { describeRange, endMonth, presetRange, singleMonth } from '../ranges';

const TODAY = '2026-12-13';

describe('presetRange', () => {
  it('covers this month up to today, and the whole of last month', () => {
    expect(presetRange('thisMonth', TODAY)).toEqual({ preset: 'thisMonth', from: '2026-12-01', to: TODAY });
    expect(presetRange('lastMonth', TODAY)).toEqual({ preset: 'lastMonth', from: '2026-11-01', to: '2026-11-30' });
  });

  it('counts this month in "last 3/6 months" and crosses the year', () => {
    expect(presetRange('last3', TODAY)).toMatchObject({ from: '2026-10-01', to: TODAY });
    expect(presetRange('last6', '2027-02-10')).toMatchObject({ from: '2026-09-01', to: '2027-02-10' });
    expect(presetRange('lastMonth', '2027-01-05')).toMatchObject({ from: '2026-12-01', to: '2026-12-31' });
  });

  it('this year from 1 January; all time has no limits', () => {
    expect(presetRange('thisYear', TODAY)).toMatchObject({ from: '2026-01-01', to: TODAY });
    expect(presetRange('all', TODAY)).toMatchObject({ from: '', to: '' });
  });
});

describe('singleMonth and endMonth', () => {
  it('finds the month a range lies in, if just one', () => {
    expect(singleMonth({ from: '2026-11-01', to: '2026-11-30' })).toBe('2026-11');
    expect(singleMonth({ from: '2026-11-05', to: '2026-11-10' })).toBe('2026-11');
    expect(singleMonth({ from: '2026-10-01', to: '2026-11-30' })).toBeNull();
    expect(singleMonth({ from: '', to: '' })).toBeNull();
  });

  it('counts back from the range end, never past today', () => {
    expect(endMonth({ to: '2026-11-30' }, TODAY)).toBe('2026-11');
    expect(endMonth({ to: '' }, TODAY)).toBe('2026-12');
    expect(endMonth({ to: '2027-03-01' }, TODAY)).toBe('2026-12');
  });
});

describe('describeRange', () => {
  it('names presets and custom dates', () => {
    expect(describeRange(presetRange('last3', TODAY))).toBe('Last 3 months');
    expect(describeRange({ preset: 'custom', from: '2026-11-01', to: '2026-11-30' })).toBe('November 2026');
    expect(describeRange({ preset: 'custom', from: '2026-09-01', to: '2026-12-13' })).toBe('1 Sept 2026 – 13 Dec 2026');
    expect(describeRange({ preset: 'custom', from: '2026-09-01', to: '' })).toBe('From 1 Sept 2026');
  });
});
