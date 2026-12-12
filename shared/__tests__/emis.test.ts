import { emiStatus, validateEmiPlan } from '../emis';

const rupees = (n: number) => Math.round(n * 100);
const phone = { name: 'Phone', category: 'shopping', totalAmount: rupees(60_000), monthlyAmount: rupees(5_000), paidBefore: 4 };

describe('validateEmiPlan', () => {
  it('accepts a valid plan and trims the name', () => {
    const result = validateEmiPlan({ ...phone, name: '  Phone ' });
    expect(result).toEqual({ ok: true, value: phone });
  });

  it('treats a missing "paid before" as 0', () => {
    const { paidBefore: _omit, ...noPaid } = phone;
    const result = validateEmiPlan(noPaid);
    expect(result.ok && result.value.paidBefore).toBe(0);
  });

  it('rejects an empty name, zero amounts and an unknown category', () => {
    const result = validateEmiPlan({ name: '   ', category: 'yacht', totalAmount: 0, monthlyAmount: -1 });
    expect(result).toMatchObject({
      ok: false,
      errors: {
        name: 'Enter what you bought.',
        category: 'Pick a category.',
        totalAmount: 'The total amount must be greater than zero.',
        monthlyAmount: 'The monthly EMI must be greater than zero.',
      },
    });
  });

  it('rejects a monthly EMI above the total, and more EMIs paid than the plan has', () => {
    expect(validateEmiPlan({ ...phone, monthlyAmount: rupees(70_000) })).toMatchObject({
      ok: false,
      errors: { monthlyAmount: "The monthly EMI can't be more than the total amount." },
    });
    expect(validateEmiPlan({ ...phone, paidBefore: 13 })).toMatchObject({
      ok: false,
      errors: { paidBefore: 'This plan has only 12 EMIs.' },
    });
    expect(validateEmiPlan({ ...phone, paidBefore: 1.5 }).ok).toBe(false);
  });
});

describe('emiStatus', () => {
  it('counts EMIs paid before and payments recorded in the app', () => {
    expect(emiStatus(phone, { count: 2, total: rupees(10_000) })).toEqual({
      installments: 12,
      paid: 6,
      remaining: 6,
      paidAmount: rupees(30_000),
      remainingAmount: rupees(30_000),
      nextAmount: rupees(5_000),
      done: false,
    });
  });

  it('makes the last EMI smaller when the total is not a multiple of the EMI', () => {
    const fridge = { totalAmount: rupees(25_000), monthlyAmount: rupees(6_000), paidBefore: 4 };
    const status = emiStatus(fridge);
    expect(status).toMatchObject({ installments: 5, paid: 4, remaining: 1, remainingAmount: rupees(1_000) });
    expect(status.nextAmount).toBe(rupees(1_000));
  });

  it('is done once everything is repaid', () => {
    expect(emiStatus({ ...phone, paidBefore: 12 })).toMatchObject({ remaining: 0, nextAmount: 0, done: true });
  });
});
