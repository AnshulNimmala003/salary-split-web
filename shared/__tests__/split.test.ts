import { DEFAULT_PERCENTS } from '../buckets';
import { budgetExceedsSalary, budgetStatus, monthSavings } from '../budget';
import { allocate, isValidPercents, spentByBucket, splitSalary, suggestedBudget, totalPercent } from '../split';

describe('splitSalary', () => {
  it('splits ₹50,000 using the default 55/5/10/15/15 rule', () => {
    expect(splitSalary(5_000_000, DEFAULT_PERCENTS)).toEqual({
      essentials: 2_750_000,
      guiltFree: 250_000,
      emi: 500_000,
      shortTerm: 750_000,
      longTerm: 750_000,
    });
  });

  it('always adds up exactly to the salary, giving rounding leftovers to essentials', () => {
    for (const salary of [1, 7, 99, 12_345, 3_333_333, 9_999_999]) {
      const split = splitSalary(salary, DEFAULT_PERCENTS);
      expect(Object.values(split).reduce((a, b) => a + b, 0)).toBe(salary);
      expect(Object.values(split).every((v) => Number.isInteger(v) && v >= 0)).toBe(true);
    }
  });

  it('respects custom percentages', () => {
    const split = splitSalary(10_000, { essentials: 50, guiltFree: 10, emi: 0, shortTerm: 20, longTerm: 20 });
    expect(split).toEqual({ essentials: 5_000, guiltFree: 1_000, emi: 0, shortTerm: 2_000, longTerm: 2_000 });
  });

  it('suggests Essentials + Guilt-free as the spending budget', () => {
    expect(suggestedBudget(splitSalary(5_000_000, DEFAULT_PERCENTS))).toBe(3_000_000);
  });
});

describe('allocate', () => {
  const SALARY = 50_000_00;
  const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);

  it('with no EMIs, moves the whole EMI share to the chosen savings bucket', () => {
    const toShort = allocate(SALARY, DEFAULT_PERCENTS, 0, 'shortTerm');
    expect(toShort.buckets).toMatchObject({ emi: 0, shortTerm: 12_500_00, longTerm: 7_500_00 });
    expect(toShort.surplus).toBe(5_000_00);
    const toLong = allocate(SALARY, DEFAULT_PERCENTS, 0, 'longTerm');
    expect(toLong.buckets).toMatchObject({ emi: 0, shortTerm: 7_500_00, longTerm: 12_500_00 });
  });

  it('blocks EMIs in the EMI bucket and moves only the unused part', () => {
    const a = allocate(SALARY, DEFAULT_PERCENTS, 3_000_00, 'longTerm');
    expect(a.buckets).toMatchObject({ emi: 3_000_00, longTerm: 9_500_00, essentials: 27_500_00 });
    expect(a.surplus).toBe(2_000_00);
    expect(sum(a.buckets)).toBe(SALARY);
  });

  it('takes EMIs above the EMI share from the other buckets in proportion', () => {
    const a = allocate(SALARY, DEFAULT_PERCENTS, 14_000_00, 'shortTerm');
    expect(a.shortfall).toBe(9_000_00);
    // 36,000 left, split 55 : 5 : 15 : 15 of 90.
    expect(a.buckets).toEqual({ essentials: 22_000_00, guiltFree: 2_000_00, emi: 14_000_00, shortTerm: 6_000_00, longTerm: 6_000_00 });
    expect(sum(a.buckets)).toBe(SALARY);
  });

  it('flags EMIs larger than the salary and never goes negative', () => {
    const a = allocate(SALARY, DEFAULT_PERCENTS, 60_000_00, 'shortTerm');
    expect(a.emiOverSalary).toBe(true);
    expect(a.buckets).toEqual({ essentials: 0, guiltFree: 0, emi: SALARY, shortTerm: 0, longTerm: 0 });
  });
});

describe('percent validation', () => {
  it('accepts the defaults', () => {
    expect(totalPercent(DEFAULT_PERCENTS)).toBe(100);
    expect(isValidPercents(DEFAULT_PERCENTS)).toBe(true);
  });

  it('rejects totals other than 100, negatives, fractions and missing buckets', () => {
    expect(isValidPercents({ ...DEFAULT_PERCENTS, guiltFree: 10 })).toBe(false);
    expect(isValidPercents({ ...DEFAULT_PERCENTS, essentials: 60, guiltFree: 0, emi: -5 })).toBe(false);
    expect(isValidPercents({ ...DEFAULT_PERCENTS, essentials: 54.5, guiltFree: 5.5 })).toBe(false);
    expect(isValidPercents({ essentials: 100 })).toBe(false);
    expect(isValidPercents(null)).toBe(false);
  });
});

describe('spentByBucket', () => {
  it('counts each expense against the bucket it was paid from', () => {
    expect(
      spentByBucket([
        { amount: 100, bucket: 'essentials' },
        { amount: 200, bucket: 'essentials' },
        { amount: 40, bucket: 'guiltFree' },
        { amount: 1500, bucket: 'emi' },
      ]),
    ).toEqual({ essentials: 300, guiltFree: 40, emi: 1500, shortTerm: 0, longTerm: 0 });
  });
});

describe('budgetStatus', () => {
  it('is fine under 80% and warns from 80%', () => {
    expect(budgetStatus(1000, 799).level).toBe('ok');
    expect(budgetStatus(1000, 800).level).toBe('near');
  });

  it('marks a budget used up exactly as reached, not over', () => {
    expect(budgetStatus(1000, 1000)).toMatchObject({ remaining: 0, level: 'reached' });
  });

  it('shows a negative remaining amount once over budget', () => {
    expect(budgetStatus(1000, 1250)).toMatchObject({ remaining: -250, used: 1.25, level: 'over' });
  });

  it('handles a budget lowered below what is already spent', () => {
    expect(budgetStatus(500, 800)).toMatchObject({ remaining: -300, level: 'over' });
  });
});

describe('budgetExceedsSalary', () => {
  test('only when both are set and the budget is higher', () => {
    expect(budgetExceedsSalary(30_000_00, 20_000_00)).toBe(true);
    expect(budgetExceedsSalary(20_000_00, 20_000_00)).toBe(false);
    expect(budgetExceedsSalary(30_000_00, null)).toBe(false);
    expect(budgetExceedsSalary(null, 20_000_00)).toBe(false);
  });
});

describe('monthSavings', () => {
  it('is the salary less spending and EMIs, unspent budget included', () => {
    expect(monthSavings(2_000_000, 993_323, 150_000)).toEqual({
      salary: 2_000_000,
      spent: 993_323,
      emis: 150_000,
      saved: 856_677,
    });
  });

  it('goes negative when spending and EMIs pass the salary', () => {
    expect(monthSavings(2_000_000, 1_900_000, 300_000)?.saved).toBe(-200_000);
  });

  it('is null without a salary', () => {
    expect(monthSavings(null, 500, 0)).toBeNull();
  });
});
