import type { Loan, LoanInput } from '@salary-split/shared/loans';

import type { Db } from '../db';

const COLUMNS = 'id, name, price, months, start_month AS startMonth';

/** All SQL for EMIs (loans) lives here. */
export function loanRepository(db: Db) {
  const all = db.prepare(`SELECT ${COLUMNS} FROM loans ORDER BY start_month, id`);
  const byId = db.prepare(`SELECT ${COLUMNS} FROM loans WHERE id = ?`);
  const insert = db.prepare('INSERT INTO loans (name, price, months, start_month) VALUES (@name, @price, @months, @startMonth)');
  const update = db.prepare('UPDATE loans SET name = @name, price = @price, months = @months WHERE id = @id');
  const remove = db.prepare('DELETE FROM loans WHERE id = ?');
  const removeAll = db.prepare('DELETE FROM loans');

  return {
    list(): Loan[] {
      return all.all() as Loan[];
    },
    get(id: number): Loan | undefined {
      return byId.get(id) as Loan | undefined;
    },
    create(input: LoanInput, startMonth: string): Loan {
      const { lastInsertRowid } = insert.run({ ...input, startMonth });
      return this.get(Number(lastInsertRowid))!;
    },
    /** Changes the name, price and tenure in place; the start month stays. Undefined if there's no such loan. */
    update(id: number, input: LoanInput): Loan | undefined {
      return update.run({ ...input, id }).changes > 0 ? this.get(id) : undefined;
    },
    delete(id: number): boolean {
      return remove.run(id).changes > 0;
    },
    clear(): void {
      removeAll.run();
    },
  };
}

export type LoanRepository = ReturnType<typeof loanRepository>;
