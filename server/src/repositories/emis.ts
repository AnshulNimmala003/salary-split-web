import type { EmiPlan, EmiPlanInput } from '@salary-split/shared/emis';

import type { Db } from '../db';

/** A plan plus its recorded payments (the expenses linked to it). */
export type EmiPlanRow = EmiPlan & {
  paymentCount: number;
  /** Paise. */
  paymentTotal: number;
  /** "YYYY-MM-DD" of the latest recorded payment, or null. */
  lastPaymentDate: string | null;
};

const SELECT = `
  SELECT p.id, p.name, p.category,
         p.total_amount AS totalAmount, p.monthly_amount AS monthlyAmount, p.paid_before AS paidBefore,
         COUNT(e.id) AS paymentCount, COALESCE(SUM(e.amount), 0) AS paymentTotal, MAX(e.date) AS lastPaymentDate
  FROM emi_plans p
  LEFT JOIN expenses e ON e.emi_id = p.id`;

/** All SQL for EMI plans lives here. */
export function emiRepository(db: Db) {
  const all = db.prepare(`${SELECT} GROUP BY p.id ORDER BY p.id DESC`);
  const byId = db.prepare(`${SELECT} WHERE p.id = ? GROUP BY p.id`);
  const insert = db.prepare(
    `INSERT INTO emi_plans (name, category, total_amount, monthly_amount, paid_before)
     VALUES (@name, @category, @totalAmount, @monthlyAmount, @paidBefore)`,
  );
  const update = db.prepare(
    `UPDATE emi_plans
     SET name = @name, category = @category, total_amount = @totalAmount, monthly_amount = @monthlyAmount,
         paid_before = @paidBefore
     WHERE id = @id`,
  );
  const remove = db.prepare('DELETE FROM emi_plans WHERE id = ?');
  const paymentBetween = db.prepare('SELECT 1 FROM expenses WHERE emi_id = ? AND date BETWEEN ? AND ? LIMIT 1');

  return {
    list(): EmiPlanRow[] {
      return all.all() as EmiPlanRow[];
    },

    get(id: number): EmiPlanRow | undefined {
      return byId.get(id) as EmiPlanRow | undefined;
    },

    create(input: EmiPlanInput): EmiPlanRow {
      const { lastInsertRowid } = insert.run(input);
      return this.get(Number(lastInsertRowid))!;
    },

    /** Changes the plan in place. Returns undefined if there is no such plan. */
    update(id: number, input: EmiPlanInput): EmiPlanRow | undefined {
      return update.run({ ...input, id }).changes === 0 ? undefined : this.get(id);
    },

    /** Deletes the plan; its recorded payments stay as ordinary expenses. */
    delete(id: number): boolean {
      return remove.run(id).changes > 0;
    },

    /** Whether a payment for this plan is dated within an inclusive "YYYY-MM-DD" range. */
    hasPaymentBetween(id: number, from: string, to: string): boolean {
      return paymentBetween.get(id, from, to) !== undefined;
    },

    /** Runs fn in a transaction, so checking and recording a payment can't interleave with another request. */
    transaction<T>(fn: () => T): T {
      return db.transaction(fn)();
    },
  };
}

export type EmiRepository = ReturnType<typeof emiRepository>;
