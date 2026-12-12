/** Where the unused EMI share goes when the EMIs cost less than it (or there are none). */
export type SurplusBucket = 'shortTerm' | 'longTerm';

export const NAME_MAX = 40;

export function isSurplusBucket(value: unknown): value is SurplusBucket {
  return value === 'shortTerm' || value === 'longTerm';
}

/** The user's name, trimmed, or a message. An empty name is allowed: the greeting then says "Hi there". */
export function validateName(value: unknown): { ok: true; value: string } | { ok: false; error: string } {
  if (typeof value !== 'string') return { ok: false, error: 'The name must be text.' };
  const name = value.trim();
  if (name.length > NAME_MAX) return { ok: false, error: `Keep your name to ${NAME_MAX} characters or fewer.` };
  return { ok: true, value: name };
}
