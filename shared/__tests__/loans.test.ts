import { emiDueForMonth, lastEmi, loanStatus, monthlyEmi, totalPayable, validateLoan, type Loan } from '../loans';

const phone: Loan = { id: 1, name: 'Phone', price: 60_000_00, months: 12, emi: null, startMonth: '2026-08' };

describe('EMI amounts', () => {
  it('splits the price evenly', () => {
    expect(monthlyEmi(phone)).toBe(5_000_00);
    expect(lastEmi(phone)).toBe(5_000_00);
  });

  it('puts leftover paise in the last instalment so the total is exact', () => {
    const odd = { price: 10_000_00, months: 3 };
    expect(monthlyEmi(odd)).toBe(3_333_33);
    expect(lastEmi(odd)).toBe(3_333_34);
    expect(monthlyEmi(odd) * 2 + lastEmi(odd)).toBe(10_000_00);
  });
});

describe('loanStatus', () => {
  it('counts the current month as paid', () => {
    expect(loanStatus(phone, '2026-10')).toEqual({
      paid: 3,
      left: 9,
      remaining: 45_000_00,
      dueThisMonth: 5_000_00,
      done: false,
      lastMonth: '2027-07',
    });
  });

  it('is done in and after the last month', () => {
    expect(loanStatus(phone, '2027-07')).toMatchObject({ paid: 12, remaining: 0, done: true, dueThisMonth: 5_000_00 });
    expect(loanStatus(phone, '2027-08')).toMatchObject({ dueThisMonth: 0, remaining: 0 });
  });

  it('owes nothing yet before it starts', () => {
    expect(loanStatus(phone, '2026-07')).toMatchObject({ paid: 0, dueThisMonth: 0, done: false });
  });

  it('charges the larger last instalment in the final month', () => {
    expect(loanStatus({ price: 10_000_00, months: 3, startMonth: '2026-12' }, '2027-02').dueThisMonth).toBe(3_333_34);
  });
});

describe('emiDueForMonth', () => {
  it('adds the instalments due that month only', () => {
    const bike: Loan = { id: 2, name: 'Bike', price: 24_000_00, months: 6, emi: null, startMonth: '2026-12' };
    expect(emiDueForMonth([phone, bike], '2026-12')).toBe(9_000_00);
    expect(emiDueForMonth([phone, bike], '2027-07')).toBe(5_000_00); // bike ended in May
    expect(emiDueForMonth([], '2026-12')).toBe(0);
  });
});

describe('validateLoan', () => {
  it('accepts a name, price and tenure', () => {
    expect(validateLoan({ name: ' Laptop ', price: 90_000_00, months: 9 })).toEqual({
      ok: true,
      value: { name: 'Laptop', price: 90_000_00, months: 9, emi: null },
    });
  });

  it('rejects a blank name, zero price and a bad tenure', () => {
    const result = validateLoan({ name: '  ', price: 0, months: 0 });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(Object.keys(result.errors).sort()).toEqual(['months', 'name', 'price']);
    expect(validateLoan({ name: 'X', price: 100_00, months: 121 }).ok).toBe(false);
    expect(validateLoan({ name: 'X', price: 100_00, months: 2.5 }).ok).toBe(false);
    expect(validateLoan({ name: 'X', price: 100.5, months: 2 }).ok).toBe(false);
  });
});

describe('an EMI the user entered', () => {
  // ₹60,000 phone on a bank EMI of ₹5,300 a month for 12 months: ₹63,600 in all, interest included.
  const bank = { price: 60_000_00, months: 12, emi: 5_300_00, startMonth: '2026-12' };

  it('blocks that amount every month, the last one too', () => {
    expect(monthlyEmi(bank)).toBe(5_300_00);
    expect(lastEmi(bank)).toBe(5_300_00);
    expect(totalPayable(bank)).toBe(63_600_00);
    expect(loanStatus(bank, '2026-12')).toMatchObject({ dueThisMonth: 5_300_00, remaining: 58_300_00 });
    expect(loanStatus(bank, '2027-11')).toMatchObject({ dueThisMonth: 5_300_00, remaining: 0, done: true });
    expect(emiDueForMonth([bank], '2027-12')).toBe(0);
  });

  it('is optional: blank means the even split', () => {
    expect(validateLoan({ name: 'Phone', price: 60_000_00, months: 12, emi: null })).toMatchObject({ ok: true, value: { emi: null } });
    expect(validateLoan({ name: 'Phone', price: 60_000_00, months: 12, emi: 5_300_00 })).toMatchObject({ ok: true, value: { emi: 5_300_00 } });
  });

  it("rejects an EMI that doesn't cover the price, or isn't a positive amount", () => {
    const check = (emi: unknown) => {
      const result = validateLoan({ name: 'Phone', price: 60_000_00, months: 12, emi });
      return result.ok ? undefined : result.errors.emi;
    };
    expect(check(4_000_00)).toMatch(/don't cover the price/);
    expect(check(0)).toBe('The EMI must be greater than zero.');
    expect(check(5_000.5)).toBe('Use at most two decimal places.');
    expect(check(5_000_00)).toBeUndefined(); // exactly the price
  });
});
