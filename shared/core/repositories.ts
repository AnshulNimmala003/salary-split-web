import { DEFAULT_PERCENTS, type Percents } from '../buckets';
import type { CategoryId } from '../categories';
import type { Expense } from '../expenses';
import type { Loan, LoanInput } from '../loans';
import type { SurplusBucket } from '../settings';
import type { Sql, SqlValue } from './sql';

/**
 * All SQL lives in this file; the service never writes SQL and the screens never see it.
 *
 * The database stores money in rupees (500.75) so it reads naturally; everything outside this file works in
 * whole paise (50075) so sums stay exact. These two helpers are the only conversion.
 */
const toRupees = (paise: number | null) => (paise === null ? null : paise / 100);
/** SQL that reads a rupee column back as whole paise. */
const paise = (column: string, as = column) => `CAST(round(${column} * 100) AS INTEGER) AS ${as}`;

export type ExpenseFilters = {
  category?: CategoryId;
  /** Part of the title, any case. */
  search?: string;
  /** Inclusive "YYYY-MM-DD" range. */
  from?: string;
  to?: string;
  sort?: 'date' | 'amount';
};

/** A checked expense, ready to store: everything but the id. */
type NewExpense = Omit<Expense, 'id'>;

const EXPENSE_COLUMNS = `id, title, ${paise('amount')}, category, bucket, date, description`;

/** Makes a search term literal inside LIKE, where % and _ are wildcards. */
function escapeLike(text: string) {
  return text.replace(/[\\%_]/g, (c) => `\\${c}`);
}

export function expenseRepository(sql: Sql) {
  const get = async (id: number) =>
    (await sql.all<Expense>(`SELECT ${EXPENSE_COLUMNS} FROM expenses WHERE id = ?`, [id]))[0];

  return {
    /** Expenses matching every filter given; most recent first unless sorted by amount. */
    list(filters: ExpenseFilters = {}): Promise<Expense[]> {
      const where: string[] = [];
      const params: SqlValue[] = [];
      if (filters.category) {
        where.push('category = ?');
        params.push(filters.category);
      }
      if (filters.search) {
        where.push(`title LIKE ? ESCAPE '\\'`);
        params.push(`%${escapeLike(filters.search)}%`);
      }
      if (filters.from) {
        where.push('date >= ?');
        params.push(filters.from);
      }
      if (filters.to) {
        where.push('date <= ?');
        params.push(filters.to);
      }
      const order = filters.sort === 'amount' ? 'amount DESC, date DESC, id DESC' : 'date DESC, id DESC';
      return sql.all<Expense>(
        `SELECT ${EXPENSE_COLUMNS} FROM expenses ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY ${order}`,
        params,
      );
    },

    /** Expenses dated within an inclusive "YYYY-MM-DD" range. */
    between(from: string, to: string): Promise<Expense[]> {
      return sql.all<Expense>(`SELECT ${EXPENSE_COLUMNS} FROM expenses WHERE date BETWEEN ? AND ?`, [from, to]);
    },

    get,

    async create(e: NewExpense): Promise<Expense> {
      const { lastId } = await sql.run(
        'INSERT INTO expenses (title, amount, category, bucket, date, description) VALUES (?, ?, ?, ?, ?, ?)',
        [e.title, toRupees(e.amount), e.category, e.bucket, e.date, e.description],
      );
      return (await get(lastId))!;
    },

    /** Changes the expense in place (never adds a row). Returns undefined if there is no such expense. */
    async update(id: number, e: NewExpense): Promise<Expense | undefined> {
      const { changes } = await sql.run(
        `UPDATE expenses
         SET title = ?, amount = ?, category = ?, bucket = ?, date = ?, description = ?, updated_at = datetime('now')
         WHERE id = ?`,
        [e.title, toRupees(e.amount), e.category, e.bucket, e.date, e.description, id],
      );
      return changes > 0 ? get(id) : undefined;
    },

    /** Returns false if there was no such expense. */
    async delete(id: number): Promise<boolean> {
      return (await sql.run('DELETE FROM expenses WHERE id = ?', [id])).changes > 0;
    },

    async clear(): Promise<void> {
      await sql.run('DELETE FROM expenses');
    },
  };
}

const LOAN_COLUMNS = `id, name, ${paise('price')}, ${paise('down_payment', 'downPayment')}, months, ${paise('emi')}, start_month AS startMonth`;

/** EMIs: products bought on instalments (the `emis` table). */
export function loanRepository(sql: Sql) {
  const get = async (id: number) => (await sql.all<Loan>(`SELECT ${LOAN_COLUMNS} FROM emis WHERE id = ?`, [id]))[0];

  return {
    list(): Promise<Loan[]> {
      return sql.all<Loan>(`SELECT ${LOAN_COLUMNS} FROM emis ORDER BY start_month, id`);
    },
    get,
    async create(input: LoanInput, startMonth: string): Promise<Loan> {
      const { lastId } = await sql.run(
        'INSERT INTO emis (name, price, down_payment, months, emi, start_month) VALUES (?, ?, ?, ?, ?, ?)',
        [input.name, toRupees(input.price), toRupees(input.downPayment), input.months, toRupees(input.emi), startMonth],
      );
      return (await get(lastId))!;
    },
    /** Changes the name, price, down payment, tenure and EMI in place; the start month stays. Undefined if there's no such loan. */
    async update(id: number, input: LoanInput): Promise<Loan | undefined> {
      const { changes } = await sql.run('UPDATE emis SET name = ?, price = ?, down_payment = ?, months = ?, emi = ? WHERE id = ?', [
        input.name,
        toRupees(input.price),
        toRupees(input.downPayment),
        input.months,
        toRupees(input.emi),
        id,
      ]);
      return changes > 0 ? get(id) : undefined;
    },
    async delete(id: number): Promise<boolean> {
      return (await sql.run('DELETE FROM emis WHERE id = ?', [id])).changes > 0;
    },
    async clear(): Promise<void> {
      await sql.run('DELETE FROM emis');
    },
  };
}

export type Settings = {
  /** Shown in the greeting on Home; '' until the user enters it. */
  name: string;
  /** Paise; null means "use the suggested budget" (Essentials + Guilt-free). */
  monthlyBudget: number | null;
  /** Paise; null until the user enters one. */
  salary: number | null;
  /** How the salary is split across the buckets. */
  percents: Percents;
  /** Where unused EMI money goes. */
  surplusTo: SurplusBucket;
};

export const DEFAULT_SETTINGS: Settings = {
  name: '',
  monthlyBudget: null,
  salary: null,
  percents: DEFAULT_PERCENTS,
  surplusTo: 'shortTerm',
};

type SettingsRow = {
  name: string;
  monthly_budget: number | null;
  salary: number | null;
  percents: string;
  surplus_to: SurplusBucket;
};

export function settingsRepository(sql: Sql) {
  const get = async (): Promise<Settings> => {
    const [row] = await sql.all<SettingsRow>(
      `SELECT name, ${paise('monthly_budget')}, ${paise('salary')}, percents, surplus_to FROM settings WHERE id = 1`,
    );
    if (!row) return DEFAULT_SETTINGS;
    return {
      name: row.name,
      monthlyBudget: row.monthly_budget,
      salary: row.salary,
      percents: JSON.parse(row.percents),
      surplusTo: row.surplus_to,
    };
  };

  return {
    get,
    /** Changes only the fields given. */
    async update(changes: Partial<Settings>): Promise<Settings> {
      const next = { ...(await get()), ...changes };
      await sql.run(
        `INSERT INTO settings (id, name, monthly_budget, salary, percents, surplus_to)
         VALUES (1, ?, ?, ?, ?, ?)
         ON CONFLICT (id) DO UPDATE
         SET name = excluded.name, monthly_budget = excluded.monthly_budget, salary = excluded.salary,
             percents = excluded.percents, surplus_to = excluded.surplus_to`,
        [next.name, toRupees(next.monthlyBudget), toRupees(next.salary), JSON.stringify(next.percents), next.surplusTo],
      );
      return next;
    },
    async clear(): Promise<void> {
      await sql.run('DELETE FROM settings');
    },
  };
}
