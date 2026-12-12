/** Money is stored in paise (1 rupee = 100 paise). */
const PAISE_PER_RUPEE = 100;

/** Groups digits the Indian way: 12345678 -> "1,23,45,678". */
function groupIndian(digits: string): string {
  if (digits.length <= 3) return digits;
  const lastThree = digits.slice(-3);
  const rest = digits.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${rest},${lastThree}`;
}

/** Formats paise as rupees, e.g. 10000000 -> "₹1,00,000" and 123450 -> "₹1,234.50". */
export function formatMoney(paise: number): string {
  const sign = paise < 0 ? '-' : '';
  const abs = Math.abs(Math.round(paise));
  const rupees = groupIndian(String(Math.floor(abs / PAISE_PER_RUPEE)));
  const rem = abs % PAISE_PER_RUPEE;
  const decimals = rem === 0 ? '' : `.${String(rem).padStart(2, '0')}`;
  return `${sign}₹${rupees}${decimals}`;
}

/** Short money for chart axes, Indian style: ₹800, ₹25K, ₹1.2L. */
export function formatCompact(paise: number): string {
  const rupees = Math.round(paise / PAISE_PER_RUPEE);
  const trim = (n: number) => String(Math.round(n * 10) / 10);
  if (rupees >= 1_00_000) return `₹${trim(rupees / 1_00_000)}L`;
  if (rupees >= 1_000) return `₹${trim(rupees / 1_000)}K`;
  return `₹${rupees}`;
}

/** Parses user input like "50000", "1,00,000" or "₹1,234.50" into paise. Returns null if invalid. */
export function parseMoney(input: string): number | null {
  const s = input.replace(/[\s,₹]/g, '');
  if (!/^\d*\.?\d{0,2}$/.test(s) || !/\d/.test(s)) return null;
  return Math.round(Number(s) * PAISE_PER_RUPEE);
}

/**
 * Keeps only what a money amount can contain while the user types: digits and one decimal point,
 * at most 8 digits before it and 2 after. "₹1,2a3.456" becomes "123.45"; a minus sign is dropped.
 */
export function cleanMoneyInput(raw: string): string {
  const s = raw.replace(/[^\d.]/g, '');
  const dot = s.indexOf('.');
  if (dot === -1) return s.slice(0, 8);
  return `${s.slice(0, dot).slice(0, 8)}.${s.slice(dot + 1).replace(/\./g, '').slice(0, 2)}`;
}

/** Converts paise back to a plain editable string, e.g. 5000050 -> "50000.5". */
export function toInputString(paise: number): string {
  return String(paise / PAISE_PER_RUPEE);
}
