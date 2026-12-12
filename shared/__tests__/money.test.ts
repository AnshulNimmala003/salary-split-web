import { cleanMoneyInput, formatMoney, parseMoney } from '../money';

describe('formatMoney', () => {
  it('formats rupees with Indian digit grouping', () => {
    expect(formatMoney(0)).toBe('₹0');
    expect(formatMoney(50_000)).toBe('₹500');
    expect(formatMoney(2_750_000)).toBe('₹27,500');
    expect(formatMoney(10_000_000)).toBe('₹1,00,000');
    expect(formatMoney(1_234_567_800)).toBe('₹1,23,45,678');
  });

  it('shows paise only when present', () => {
    expect(formatMoney(123_450)).toBe('₹1,234.50');
    expect(formatMoney(105)).toBe('₹1.05');
  });

  it('formats negative amounts', () => {
    expect(formatMoney(-250_000)).toBe('-₹2,500');
  });
});

describe('parseMoney', () => {
  it('parses plain and grouped amounts', () => {
    expect(parseMoney('50000')).toBe(5_000_000);
    expect(parseMoney('1,00,000')).toBe(10_000_000);
    expect(parseMoney('₹1,234.50')).toBe(123_450);
    expect(parseMoney('12.5')).toBe(1_250);
  });

  it('rejects invalid input', () => {
    expect(parseMoney('')).toBeNull();
    expect(parseMoney('.')).toBeNull();
    expect(parseMoney('abc')).toBeNull();
    expect(parseMoney('1.2.3')).toBeNull();
    expect(parseMoney('1.234')).toBeNull();
  });
});

describe('cleanMoneyInput', () => {
  test('keeps only digits and one decimal point with up to two decimals', () => {
    expect(cleanMoneyInput('12abc3')).toBe('123');
    expect(cleanMoneyInput('-50')).toBe('50');
    expect(cleanMoneyInput('₹1,234.567')).toBe('1234.56');
    expect(cleanMoneyInput('1.2.3')).toBe('1.23');
    expect(cleanMoneyInput('.5')).toBe('.5');
    expect(cleanMoneyInput('1500000000')).toBe('15000000');
  });
});
