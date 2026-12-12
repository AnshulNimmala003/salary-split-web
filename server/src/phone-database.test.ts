import { SCHEMA_VERSION } from '@salary-split/shared/core/schema';
import { migrate } from '@salary-split/shared/core/schema';
import { createService, ServiceError } from '@salary-split/shared/core/service';
import { monthOf, today } from '@salary-split/shared/dates';
import Database from 'better-sqlite3';
import { describe, expect, test } from 'vitest';

import { pluginSql, withoutComments, type PluginConnection } from '../../client/src/native/plugin-sql';

/**
 * The phone app runs the same service as the server, through an adapter for the Capacitor SQLite plugin.
 * The plugin only runs on a device, so here a stand-in with the plugin's method shapes is backed by real
 * SQLite. It also records any call that asked the plugin to wrap it in its own transaction.
 */
function fakePlugin(db = new Database(':memory:')) {
  const autoTransactions: string[] = [];
  const conn: PluginConnection = {
    async query(statement, values = []) {
      return { values: db.prepare(statement).all(...values) };
    },
    async run(statement, values = [], transaction = true) {
      if (transaction) autoTransactions.push(statement);
      const { changes, lastInsertRowid } = db.prepare(statement).run(...values);
      return { changes: { changes, lastId: Number(lastInsertRowid) } };
    },
    async execute(statements, transaction = true) {
      if (transaction) autoTransactions.push(statements);
      db.exec(statements);
      return { changes: { changes: 0 } };
    },
    async beginTransaction() {
      db.exec('BEGIN');
      return {};
    },
    async commitTransaction() {
      db.exec('COMMIT');
      return {};
    },
    async rollbackTransaction() {
      db.exec('ROLLBACK');
      return {};
    },
  };
  return { db, conn, autoTransactions };
}

const MONTH = monthOf(today());
const rupees = (n: number) => Math.round(n * 100);

async function phone() {
  const fake = fakePlugin();
  const sql = pluginSql(fake.conn);
  await migrate(sql);
  return { ...fake, sql, service: createService(sql) };
}

describe('phone database adapter', () => {
  test('creates the full schema and records the version in its own table, not user_version', async () => {
    const { db, sql, autoTransactions } = await phone();
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all();
    expect(tables.map((t) => (t as { name: string }).name)).toEqual(
      expect.arrayContaining(['app_schema', 'expenses', 'loans', 'settings']),
    );
    expect(await sql.getVersion()).toBe(SCHEMA_VERSION);
    expect(db.pragma('user_version', { simple: true })).toBe(0);
    // Running again changes nothing.
    await migrate(sql);
    expect(await sql.getVersion()).toBe(SCHEMA_VERSION);
    // The core manages transactions; no call may let the plugin open one of its own inside them.
    expect(autoTransactions).toEqual([]);
  });

  test("runs the brief's ₹5,000 scenario exactly like the server", async () => {
    const { service } = await phone();
    await service.updateSettings({ monthlyBudget: rupees(5000) });
    const add = (title: string, category: string, amount: number) =>
      service.createExpense({ title, category, amount: rupees(amount), date: today() });
    const lunch = await add('Lunch', 'food', 250);
    await add('Bus Pass', 'travel', 800);
    const movie = await add('Movie', 'entertainment', 350);
    await add('Groceries', 'food', 1200);
    await add('Internet', 'bills', 700);

    expect((await service.getOverview(MONTH)).budget).toMatchObject({ remaining: rupees(1700), level: 'ok' });
    await service.updateExpense(lunch.id, { title: 'Lunch', category: 'food', amount: rupees(300), date: today() });
    await service.deleteExpense(movie.id);
    await add('Laptop repair', 'others', 3000);

    const { summary } = await service.listExpenses();
    expect(summary).toMatchObject({ total: rupees(6000), count: 5, topCategories: ['others'] });
    expect((await service.getOverview(MONTH)).budget).toMatchObject({ remaining: -rupees(1000), level: 'over' });
  });

  test('blocks EMIs in the EMI bucket and gives form errors like the API', async () => {
    const { service } = await phone();
    await service.updateSettings({ name: 'Anshul', salary: rupees(50_000), surplusTo: 'longTerm' });
    await service.createLoan({ name: 'Phone', price: rupees(36_000), months: 12, emi: rupees(3000) }, MONTH);
    const o = await service.getOverview(MONTH);
    expect(o.allocation).toMatchObject({ emiDue: rupees(3000), surplus: rupees(2000) });

    const error = await service.createExpense({ title: ' ', amount: 0, category: 'food', date: today() }).catch((e) => e);
    expect(error).toBeInstanceOf(ServiceError);
    expect(error).toMatchObject({ status: 400 });
    expect(Object.keys(error.fields).sort()).toEqual(['amount', 'title']);
  });

  test('clearing all data happens in one transaction', async () => {
    const { service, sql } = await phone();
    await service.updateSettings({ salary: rupees(10_000) });
    await service.createExpense({ title: 'Lunch', category: 'food', amount: rupees(100), date: today() });

    // A failure part-way through leaves everything as it was.
    await expect(
      sql.transaction(async () => {
        await sql.run('DELETE FROM expenses');
        throw new Error('power cut');
      }),
    ).rejects.toThrow('power cut');
    expect((await service.listExpenses()).expenses).toHaveLength(1);

    await service.clearAll();
    expect((await service.listExpenses()).expenses).toEqual([]);
    expect((await service.getSettings()).salary).toBeNull();
  });

  test('strips SQL comments before handing statements to the plugin', () => {
    expect(withoutComments("SELECT 1; -- a note; with a semicolon\nSELECT 'x'")).toBe("SELECT 1; \nSELECT 'x'");
  });
});
