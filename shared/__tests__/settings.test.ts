import { isSurplusBucket, validateName } from '../settings';

describe('settings rules', () => {
  it('trims the name and allows it to be empty', () => {
    expect(validateName('  Anshul ')).toEqual({ ok: true, value: 'Anshul' });
    expect(validateName('   ')).toEqual({ ok: true, value: '' });
  });

  it('rejects a name that is too long or not text', () => {
    expect(validateName('x'.repeat(41)).ok).toBe(false);
    expect(validateName(42).ok).toBe(false);
  });

  it('only sends unused EMI money to a savings bucket', () => {
    expect(isSurplusBucket('shortTerm')).toBe(true);
    expect(isSurplusBucket('longTerm')).toBe(true);
    expect(isSurplusBucket('essentials')).toBe(false);
  });
});
