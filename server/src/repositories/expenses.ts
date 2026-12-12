import type { CategoryId } from '@salary-split/shared/categories';
import type { Expense, ExpenseInput } from '@salary-split/shared/expenses';

import type { Db } from '../db';

export type ExpenseFilters = {
  category?: CategoryId;
  /** Part of the title, any case. */
  search?: string;
  /** Inclusive "YYYY-MM-DD" range. */
  from?: string;
  to?: string;
  sort?: 'date' | 'amount';
};

const COLUMNS = 'id, title, amount, category, bucket, date, description';

/** Makes a search term literal inside LIKE, where % and _ are wildcards. */
function escapeLike(text: string) {
  return text.replace(/[\\%_]/g, (c) => `\\${c}`);
}

/** All SQL for expenses lives here; the routes never touch the database directly. */
export function expenseRepository(db: Db) {
  const byId = db.prepare(`SELECT ${COLUMNS} FROM expenses WHERE id = ?`);
  const insert = db.prepare(
    `INSERT INTO expenses (title, amount, category, bucket, date, description, emi_id)
     VALUES (@title, @amount, @category, @bucket, @date, @description, @emiId)`,
  );
  const update = db.prepare(
    `UPDATE expenses
     SET title = @title, amount = @amount, category = @category, bucket = @bucket, date = @date,
         description = @description,
         updated_at = datetime('now')
     WHERE id = @id`,
  );
  const remove = db.prepare('DELETE FROM expenses WHERE id = ?');
  const inRange = db.prepare(`SELECT ${COLUMNS} FROM expenses WHERE date BETWEEN ? AND ?`);
  const totalsByMonth = db.prepare(
    `SELECT substr(date, 1, 7) AS month, SUM(amount) AS total FROM expenses WHERE date BETWEEN ? AND ? GROUP BY month`,
  );

  return {
    /** Expenses matching every filter given; most recent first unless sorted by amount. */
    list(filters: ExpenseFilters = {}): Expense[] {
      const where: string[] = [];
      const params: Record<string, string> = {};
      if (filters.category) {
        where.push('category = @category');
        params.category = filters.category;
      }
      if (filters.search) {
        where.push(`title LIKE @search ESCAPE '\\'`);
        params.search = `%${escapeLike(filters.search)}%`;
      }
      if (filters.from) {
        where.push('date >= @from');
        params.from = filters.from;
      }
      if (filters.to) {
        where.push('date <= @to');
        params.to = filters.to;
      }
      const order = filters.sort === 'amount' ? 'amount DESC, date DESC, id DESC' : 'date DESC, id DESC';
      const sql = `SELECT ${COLUMNS} FROM expenses ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY ${order}`;
      return db.prepare(sql).all(params) as Expense[];
    },

    /** Expenses dated within an inclusive "YYYY-MM-DD" range. */
    between(from: string, to: string): Expense[] {
      return inRange.all(from, to) as Expense[];
    },

    /** Total spent per "YYYY-MM" month within an inclusive date range. Months with no expenses are left out. */
    monthlyTotals(from: string, to: string): { month: string; total: number }[] {
      return totalsByMonth.all(from, to) as { month: string; total: number }[];
    },

    get(id: number): Expense | undefined {
      return byId.get(id) as Expense | undefined;
    },

    /** Adds an expense; emiId links it to an EMI plan when it is that plan's monthly payment. */
    create(input: ExpenseInput, emiId: number | null = null): Expense {
      const { lastInsertRowid } = insert.run({ ...input, emiId });
      return this.get(Number(lastInsertRowid))!;
    },

    /** Changes the expense in place (never adds a row). Returns undefined if there is no such expense. */
    update(id: number, input: ExpenseInput): Expense | undefined {
      return update.run({ ...input, id }).changes > 0 ? this.get(id) : undefined;
    },

    /** Returns false if there was no such expense. */
    delete(id: number): boolean {
      return remove.run(id).changes > 0;
    },
  };
}

export type ExpenseRepository = ReturnType<typeof expenseRepository>;
