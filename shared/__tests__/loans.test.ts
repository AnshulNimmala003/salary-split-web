import { emiDueForMonth, lastEmi, loanStatus, monthlyEmi, totalCost, totalPayable, validateLoan, type Loan } from '../loans';

const phone: Loan = { id: 1, name: 'Phone', price: 60_000_00, months: 12, emi: null, downPayment: 0, startMonth: '2026-08' };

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
    const bike: Loan = { id: 2, name: 'Bike', price: 24_000_00, months: 6, emi: null, downPayment: 0, startMonth: '2026-12' };
    expect(emiDueForMonth([phone, bike], '2026-12')).toBe(9_000_00);
    expect(emiDueForMonth([phone, bike], '2027-07')).toBe(5_000_00); // bike ended in May
    expect(emiDueForMonth([], '2026-12')).toBe(0);
  });
});

describe('validateLoan', () => {
  it('accepts a name, price, tenure and EMI, with no down payment when blank', () => {
    expect(validateLoan({ name: ' Laptop ', price: 90_000_00, months: 9, emi: 10_000_00 })).toEqual({
      ok: true,
      value: { name: 'Laptop', price: 90_000_00, downPayment: 0, months: 9, emi: 10_000_00 },
    });
  });

  it('asks for the monthly EMI', () => {
    const result = validateLoan({ name: 'Laptop', price: 90_000_00, months: 9, emi: null });
    expect(result).toMatchObject({ ok: false, errors: { emi: 'Enter the monthly EMI.' } });
  });

  it('rejects a blank name, zero price and a bad tenure', () => {
    const result = validateLoan({ name: '  ', price: 0, months: 0, emi: 100_00 });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(Object.keys(result.errors).sort()).toEqual(['months', 'name', 'price']);
    expect(validateLoan({ name: 'X', price: 100_00, months: 121, emi: 100_00 }).ok).toBe(false);
    expect(validateLoan({ name: 'X', price: 100_00, months: 2.5, emi: 100_00 }).ok).toBe(false);
    expect(validateLoan({ name: 'X', price: 100.5, months: 2, emi: 100_00 }).ok).toBe(false);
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

  it("rejects an EMI that doesn't cover the price, or isn't a positive amount", () => {
    const check = (emi: unknown) => {
      const result = validateLoan({ name: 'Phone', price: 60_000_00, months: 12, emi });
      return result.ok ? undefined : result.errors.emi;
    };
    expect(check(4_000_00)).toBe(
      '12 EMIs of ₹4,000 come to ₹48,000, less than the ₹60,000 left to pay. Check the EMI, tenure or down payment.',
    );
    expect(check(4_999_50)).toBeUndefined(); // banks round: up to ₹1 short per instalment is fine
    expect(check(0)).toBe('The EMI must be greater than zero.');
    expect(check(5_000.5)).toBe('Use at most two decimal places.');
    expect(check(5_000_00)).toBeUndefined(); // exactly the price
  });
});

describe('a down payment', () => {
  // ₹60,000 phone: ₹36,000 down, then 12 EMIs of ₹2,000.
  const phone = { price: 60_000_00, downPayment: 36_000_00, months: 12, emi: 2_000_00, startMonth: '2026-12' };

  it('leaves only the rest of the price for the EMIs', () => {
    expect(validateLoan({ name: 'Phone', ...phone })).toMatchObject({ ok: true, value: { downPayment: 36_000_00 } });
    expect(totalPayable(phone)).toBe(24_000_00);
    expect(totalCost(phone)).toBe(60_000_00);
    expect(loanStatus(phone, '2026-12')).toMatchObject({ dueThisMonth: 2_000_00, remaining: 22_000_00 });
  });

  it('must be less than the price and not negative', () => {
    const check = (downPayment: unknown) => {
      const result = validateLoan({ name: 'Phone', ...phone, downPayment });
      return result.ok ? undefined : result.errors.downPayment;
    };
    expect(check(60_000_00)).toMatch(/less than the price/);
    expect(check(-1)).toBe("The down payment can't be negative.");
    expect(check(null)).toBeUndefined();
  });

  it('is counted when checking the EMIs cover the rest', () => {
    const result = validateLoan({ name: 'Phone', ...phone, downPayment: 20_000_00 });
    expect(result).toMatchObject({ ok: false });
    if (!result.ok) expect(result.errors.emi).toMatch(/₹40,000 left to pay after the down payment/);
  });

  it('splits the rest evenly for EMIs saved before the amount was asked for', () => {
    expect(monthlyEmi({ price: 60_000_00, downPayment: 12_000_00, months: 12 })).toBe(4_000_00);
  });
});
