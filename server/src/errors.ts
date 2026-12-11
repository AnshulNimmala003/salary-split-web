import type { FieldErrors } from '@salary-split/shared/expenses';

/** An error with an HTTP status and a message that is safe to show the user. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
    /** Per-field messages for a form, e.g. { amount: 'The amount must be greater than zero.' } */
    readonly fields?: FieldErrors | Record<string, string>,
  ) {
    super(message);
  }
}

export const badRequest = (message: string, fields?: HttpError['fields']) => new HttpError(400, message, fields);
export const notFound = (message: string) => new HttpError(404, message);
