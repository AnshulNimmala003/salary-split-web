import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import { DEFAULT_PERCENTS } from '@salary-split/shared/buckets';
import { addDays, monthOf, today } from '@salary-split/shared/dates';
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest';

import { createApp } from './app';
import { openDb, openDbAt, upgrade, type Db } from './db';

let db: Db;
let server: Server;
let base: string;

async function call(method: string, path: string, body?: unknown) {
  const res = await fetch(base + path, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

const TODAY = today();
const MONTH = monthOf(TODAY);
const rupees = (n: number) => Math.round(n * 100);
const expense = (title: string, category: string, amount: number, date = TODAY) => ({
  title,
  category,
  amount: rupees(amount),
  date,
});

beforeAll(async () => {
  db = await openDb(':memory:');
  server = createApp(db).listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});

afterAll(() => {
  server.close();
  db.close();
});

beforeEach(() => {
  db.exec('DELETE FROM expenses; DELETE FROM emis; DELETE FROM settings;');
});

describe('expenses API', () => {
  test('starts empty with a zero summary', async () => {
    const { status, body } = await call('GET', '/expenses');
    expect(status).toBe(200);
    expect(body.expenses).toEqual([]);
    expect(body.summary).toMatchObject({ total: 0, count: 0, topCategories: [] });
  });

  test('creates an expense and returns it with an id', async () => {
    const { status, body } = await call('POST', '/expenses', { ...expense('  Lunch ', 'food', 250.5), description: '' });
    expect(status).toBe(201);
    expect(body).toEqual({
      id: expect.any(Number),
      title: 'Lunch',
      category: 'food',
      bucket: 'essentials',
      amount: 25_050,
      date: TODAY,
      description: null,
    });
  });

  test('rejects invalid input with a message per field and saves nothing', async () => {
    const { status, body } = await call('POST', '/expenses', { title: '   ', amount: 0, category: 'yacht', date: '2026-02-30' });
    expect(status).toBe(400);
    expect(Object.keys(body.fields).sort()).toEqual(['amount', 'category', 'date', 'title']);
    expect((await call('GET', '/expenses')).body.expenses).toEqual([]);
  });

  test('rejects dates in the future', async () => {
    const { status, body } = await call('POST', '/expenses', expense('Concert', 'entertainment', 500, addDays(TODAY, 5)));
    expect(status).toBe(400);
    expect(body.fields.date).toMatch(/future/);
  });

  test('editing changes the record in place without creating a duplicate', async () => {
    const { body: created } = await call('POST', '/expenses', expense('Lunch', 'food', 250));
    const { status, body } = await call('PUT', `/expenses/${created.id}`, expense('Lunch', 'food', 300));
    expect(status).toBe(200);
    expect(body).toMatchObject({ id: created.id, amount: rupees(300) });
    const list = (await call('GET', '/expenses')).body;
    expect(list.expenses).toHaveLength(1);
    expect(list.summary.total).toBe(rupees(300));
  });

  test('deleting removes the expense; deleting again is a 404', async () => {
    const { body: created } = await call('POST', '/expenses', expense('Movie', 'entertainment', 350));
    expect((await call('DELETE', `/expenses/${created.id}`)).status).toBe(204);
    expect((await call('DELETE', `/expenses/${created.id}`)).status).toBe(404);
    expect((await call('PUT', `/expenses/${created.id}`, expense('Movie', 'entertainment', 1))).status).toBe(404);
  });

  test('lists the most recent date first', async () => {
    await call('POST', '/expenses', expense('Old', 'food', 1, addDays(TODAY, -10)));
    await call('POST', '/expenses', expense('New', 'food', 1, TODAY));
    await call('POST', '/expenses', expense('Middle', 'food', 1, addDays(TODAY, -3)));
    const titles = (await call('GET', '/expenses')).body.expenses.map((e: { title: string }) => e.title);
    expect(titles).toEqual(['New', 'Middle', 'Old']);
  });

  test('filters by category, title search and date range, with a matching summary', async () => {
    await call('POST', '/expenses', expense('Lunch', 'food', 250, addDays(TODAY, -20)));
    await call('POST', '/expenses', expense('Team lunch', 'food', 600, addDays(TODAY, -2)));
    await call('POST', '/expenses', expense('Bus pass', 'travel', 800, addDays(TODAY, -2)));

    const food = (await call('GET', '/expenses?category=food')).body;
    expect(food.summary).toMatchObject({ count: 2, total: rupees(850) });

    const search = (await call('GET', '/expenses?search=LUNCH')).body;
    expect(search.expenses.map((e: { title: string }) => e.title)).toEqual(['Team lunch', 'Lunch']);

    const recent = (await call('GET', `/expenses?from=${addDays(TODAY, -7)}&to=${TODAY}`)).body;
    expect(recent.summary).toMatchObject({ count: 2, total: rupees(1400) });
  });

  test('treats % and _ in a search literally', async () => {
    await call('POST', '/expenses', expense('100% juice', 'food', 50));
    await call('POST', '/expenses', expense('Coffee', 'food', 50));
    expect((await call('GET', '/expenses?search=%25')).body.expenses).toHaveLength(1);
  });

  test('rejects a date range that ends before it starts', async () => {
    const { status, body } = await call('GET', `/expenses?from=${TODAY}&to=${addDays(TODAY, -1)}`);
    expect(status).toBe(400);
    expect(body.fields.to).toMatch(/on or after/);
  });

  test('rejects broken JSON', async () => {
    expect((await call('POST', '/expenses', '{oops')).status).toBe(400);
  });
});

describe('budget and overview', () => {
  const overview = async () => (await call('GET', `/overview?month=${MONTH}`)).body;
  const summary = async () => (await call('GET', '/expenses')).body.summary;

  test('with no salary or budget yet, everything is zero instead of broken', async () => {
    const o = await overview();
    expect(o).toMatchObject({ month: MONTH, spent: 0, budgetIsSuggested: true, suggestedBudget: 0 });
    expect(o.budget).toMatchObject({ budget: 0, spent: 0, remaining: 0, level: 'ok' });
  });

  test("the brief's ₹5,000 scenario, step by step", async () => {
    await call('PUT', '/settings', { monthlyBudget: rupees(5000) });
    const ids: Record<string, number> = {};
    for (const [title, category, amount] of [
      ['Lunch', 'food', 250],
      ['Bus Pass', 'travel', 800],
      ['Movie', 'entertainment', 350],
      ['Groceries', 'food', 1200],
      ['Internet', 'bills', 700],
    ] as const) {
      ids[title] = (await call('POST', '/expenses', expense(title, category, amount))).body.id;
    }

    let s = await summary();
    expect(s.total).toBe(rupees(3300));
    expect(s.byCategory).toMatchObject({ food: rupees(1450), travel: rupees(800), entertainment: rupees(350), bills: rupees(700) });
    expect(s.topCategories).toEqual(['food']);
    expect((await overview()).budget).toMatchObject({ remaining: rupees(1700), level: 'ok' });

    await call('PUT', `/expenses/${ids.Lunch}`, expense('Lunch', 'food', 300));
    s = await summary();
    expect(s).toMatchObject({ total: rupees(3350), count: 5 });
    expect((await overview()).budget.remaining).toBe(rupees(1650));

    await call('DELETE', `/expenses/${ids.Movie}`);
    s = await summary();
    expect(s).toMatchObject({ total: rupees(3000), count: 4 });
    expect(s.byCategory.entertainment).toBe(0);
    expect((await overview()).budget.remaining).toBe(rupees(2000));

    await call('POST', '/expenses', expense('Laptop repair', 'others', 3000));
    expect((await overview()).budget).toMatchObject({ spent: rupees(6000), remaining: -rupees(1000), level: 'over' });
  });

  test('saved this month is salary − spending − EMIs, once a salary is set', async () => {
    expect((await overview()).savings).toBeNull();
    await call('PUT', '/settings', { salary: rupees(20_000), monthlyBudget: rupees(12_000) });
    await call('POST', '/expenses', expense('Groceries', 'food', 9933.23));
    await call('POST', '/loans', { name: 'Phone', price: rupees(18_000), downPayment: 0, months: 12, emi: rupees(1500), month: MONTH });
    expect((await overview()).savings).toEqual({
      salary: rupees(20_000),
      spent: rupees(9933.23),
      emis: rupees(1500),
      saved: rupees(8566.77),
    });
  });

  test('salary split: every expense counts in its category bucket', async () => {
    await call('PUT', '/settings', { salary: rupees(50_000) });
    await call('POST', '/expenses', expense('Rent share', 'bills', 10_000));
    await call('POST', '/expenses', expense('Shoes', 'shopping', 2000));
    // No bucket sent: the category decides.
    const hat = await call('POST', '/expenses', expense('Hat', 'shopping', 500));
    expect(hat.body.bucket).toBe('guiltFree');

    const o = await overview();
    expect(o.spentByBucket).toMatchObject({ essentials: rupees(10_000), guiltFree: rupees(2500), emi: 0 });
    // No EMIs: the 10% EMI share goes to Short-term goals by default.
    expect(o.allocation.buckets).toEqual({
      essentials: rupees(27_500),
      guiltFree: rupees(2500),
      emi: 0,
      shortTerm: rupees(12_500),
      longTerm: rupees(7500),
    });
    // With no budget set, the suggested one (Essentials + Guilt-free) is used.
    expect(o).toMatchObject({ budgetIsSuggested: true, suggestedBudget: rupees(30_000) });
    expect(o.budget).toMatchObject({ budget: rupees(30_000), spent: rupees(12_500) });
  });

  test('the user can pick another bucket for an expense', async () => {
    await call('PUT', '/settings', { salary: rupees(50_000) });
    const trip = await call('POST', '/expenses', { ...expense('Goa trip', 'travel', 8000), bucket: 'shortTerm' });
    expect(trip.status).toBe(201);
    expect(trip.body).toMatchObject({ category: 'travel', bucket: 'shortTerm' });
    const o = (await call('GET', `/overview?month=${MONTH}`)).body;
    expect(o.spentByBucket).toMatchObject({ shortTerm: rupees(8000), essentials: 0 });

    // Editing without a bucket goes back to the category's.
    const edited = await call('PUT', `/expenses/${trip.body.id}`, expense('Goa trip', 'travel', 8000));
    expect(edited.body.bucket).toBe('essentials');

    const bad = await call('POST', '/expenses', { ...expense('X', 'food', 10), bucket: 'holiday' });
    expect(bad.status).toBe(400);
    expect(bad.body.fields.bucket).toBe('Pick one of the five buckets.');
  });

  test('EMIs are blocked in the EMI bucket and the rest goes where the user chooses', async () => {
    await call('PUT', '/settings', { salary: rupees(50_000), surplusTo: 'longTerm' });
    await call('POST', '/loans', { name: 'Phone', price: rupees(36_000), months: 12, emi: rupees(3000), month: MONTH });
    const o = await overview();
    expect(o.allocation).toMatchObject({ emiDue: rupees(3000), surplus: rupees(2000) });
    expect(o.allocation.buckets).toMatchObject({ emi: rupees(3000), shortTerm: rupees(7500), longTerm: rupees(9500) });
    expect(o.spentByBucket.emi).toBe(rupees(3000));
    // EMIs are not expenses: the spending budget is untouched.
    expect(o.budget.spent).toBe(0);
  });

  test('only counts the requested month', async () => {
    await call('PUT', '/settings', { monthlyBudget: rupees(1000) });
    await call('POST', '/expenses', expense('Old', 'food', 900, '2025-01-15'));
    expect((await overview()).budget).toMatchObject({ spent: 0, remaining: rupees(1000) });
  });

  test('validates settings', async () => {
    expect((await call('PUT', '/settings', { monthlyBudget: 0 })).status).toBe(400);
    expect((await call('PUT', '/settings', { salary: 10.5 })).status).toBe(400);
    expect((await call('PUT', '/settings', { percents: { ...DEFAULT_PERCENTS, essentials: 60 } })).status).toBe(400);
    expect((await call('PUT', '/settings', { surplusTo: 'essentials' })).status).toBe(400);
    expect((await call('PUT', '/settings', { name: 'x'.repeat(41) })).status).toBe(400);
    expect((await call('PUT', '/settings', {})).status).toBe(400);
    const huge = await call('PUT', '/settings', { monthlyBudget: 1_500_000_000_00 });
    expect(huge.body.fields.monthlyBudget).toBe("The amount can't be more than ₹1,00,00,000.");
    expect((await call('PUT', '/settings', { monthlyBudget: -5 })).body.fields.monthlyBudget).toBe('Enter an amount greater than zero.');
    expect((await call('GET', '/overview?month=2026-13')).status).toBe(400);
  });

  test('saves the name, trimmed', async () => {
    const { body } = await call('PUT', '/settings', { name: '  Anshul ' });
    expect(body.name).toBe('Anshul');
    expect((await call('GET', '/settings')).body).toMatchObject({ name: 'Anshul', surplusTo: 'shortTerm' });
  });

  test('the budget cannot be more than the salary', async () => {
    await call('PUT', '/settings', { salary: rupees(20_000) });
    const tooHigh = await call('PUT', '/settings', { monthlyBudget: rupees(30_000) });
    expect(tooHigh.status).toBe(400);
    expect(tooHigh.body.fields.monthlyBudget).toMatch(/more than your monthly salary/);
    expect((await call('PUT', '/settings', { monthlyBudget: rupees(20_000) })).status).toBe(200);

    // Lowering the salary below the saved budget is refused too.
    const lowSalary = await call('PUT', '/settings', { salary: rupees(10_000) });
    expect(lowSalary.status).toBe(400);
    expect(lowSalary.body.fields.salary).toMatch(/less than your monthly budget/);
    expect((await call('GET', '/settings')).body).toMatchObject({ salary: rupees(20_000), monthlyBudget: rupees(20_000) });
  });

  test('a budget can be cleared, going back to the suggested one', async () => {
    await call('PUT', '/settings', { monthlyBudget: rupees(5000) });
    const { body } = await call('PUT', '/settings', { monthlyBudget: null });
    expect(body.monthlyBudget).toBeNull();
    expect((await overview()).budgetIsSuggested).toBe(true);
  });

  test('clearing all data removes expenses, EMIs and settings', async () => {
    await call('PUT', '/settings', { name: 'A', salary: rupees(10_000) });
    await call('POST', '/expenses', expense('Lunch', 'food', 100));
    await call('POST', '/loans', { name: 'Phone', price: rupees(1200), months: 12, emi: rupees(100) });
    expect((await call('DELETE', '/data')).status).toBe(204);
    expect((await call('GET', '/expenses')).body.expenses).toEqual([]);
    expect((await call('GET', '/loans')).body.loans).toEqual([]);
    expect((await call('GET', '/settings')).body).toMatchObject({ name: '', salary: null });
  });
});

describe('persistence', () => {
  test('data survives closing and reopening the database', async () => {
    const { mkdtempSync, rmSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const dir = mkdtempSync(join(tmpdir(), 'expenses-'));
    const file = join(dir, 'test.db');

    const first = await openDb(file);
    first
      .prepare("INSERT INTO expenses (title, amount, category, bucket, date) VALUES ('Lunch', 250, 'food', 'essentials', '2026-12-01')")
      .run();
    first.close();

    const second = await openDb(file);
    expect(second.prepare('SELECT title, amount FROM expenses').all()).toEqual([{ title: 'Lunch', amount: 250 }]);
    second.close();
    rmSync(dir, { recursive: true });
  });
});

describe('EMIs (loans) API', () => {
  const phone = { name: 'Phone', price: rupees(36_000), months: 12, emi: rupees(3000) };

  test('adds an EMI starting this month, with its monthly amount and progress', async () => {
    const { status, body } = await call('POST', '/loans', { ...phone, month: MONTH });
    expect(status).toBe(201);
    expect(body).toMatchObject({ name: 'Phone', startMonth: MONTH, monthly: rupees(3000) });
    expect(body.status).toMatchObject({ paid: 1, left: 11, remaining: rupees(33_000), dueThisMonth: rupees(3000) });
  });

  test('stores the down payment and the EMI entered, and blocks exactly that EMI', async () => {
    // ₹36,000 phone: ₹12,000 down, then 12 EMIs of ₹2,100 (interest included).
    const { status, body } = await call('POST', '/loans', {
      ...phone,
      downPayment: rupees(12_000),
      emi: rupees(2100),
      month: MONTH,
    });
    expect(status).toBe(201);
    expect(body).toMatchObject({ downPayment: rupees(12_000), emi: rupees(2100), monthly: rupees(2100) });
    expect(body.status).toMatchObject({ dueThisMonth: rupees(2100), remaining: rupees(2100 * 11) });
    await call('PUT', '/settings', { salary: rupees(50_000) });
    expect((await call('GET', `/overview?month=${MONTH}`)).body.allocation.emiDue).toBe(rupees(2100));

    const missing = await call('PUT', `/loans/${body.id}`, { ...phone, emi: null });
    expect(missing.status).toBe(400);
    expect(missing.body.fields).toEqual({ emi: 'Enter the monthly EMI.' });
  });

  test('stores money in rupees in the database and returns exact paise', async () => {
    const { body } = await call('POST', '/expenses', { title: 'Concert', amount: 550075, category: 'entertainment', date: TODAY });
    expect(body.amount).toBe(550075);
    expect(db.prepare('SELECT amount FROM expenses WHERE id = ?').get(body.id)).toEqual({ amount: 5500.75 });
    await call('PUT', '/settings', { salary: rupees(20_000), monthlyBudget: rupees(12_345.67) });
    expect(db.prepare('SELECT salary, monthly_budget FROM settings').get()).toEqual({ salary: 20000, monthly_budget: 12345.67 });
    expect((await call('GET', '/settings')).body).toMatchObject({ salary: rupees(20_000), monthlyBudget: 1234567 });
  });

  test('rejects an invalid EMI with a message per field', async () => {
    const { status, body } = await call('POST', '/loans', { name: ' ', price: 0, months: 0, emi: rupees(100) });
    expect(status).toBe(400);
    expect(Object.keys(body.fields).sort()).toEqual(['months', 'name', 'price']);
    expect((await call('POST', '/loans', { ...phone, month: '2026-13' })).status).toBe(400);
  });

  test('edits in place, keeping the start month, and deletes', async () => {
    const created = (await call('POST', '/loans', { ...phone, month: '2026-01' })).body;
    const edited = await call('PUT', `/loans/${created.id}`, { name: 'iPhone', price: rupees(24_000), months: 12, emi: rupees(2000) });
    expect(edited.body).toMatchObject({ id: created.id, name: 'iPhone', startMonth: '2026-01', monthly: rupees(2000) });
    expect((await call('GET', '/loans')).body.loans).toHaveLength(1);

    expect((await call('DELETE', `/loans/${created.id}`)).status).toBe(204);
    expect((await call('PUT', `/loans/${created.id}`, phone)).status).toBe(404);
    expect((await call('DELETE', `/loans/${created.id}`)).status).toBe(404);
  });

  test('an EMI that has ended no longer takes money', async () => {
    await call('POST', '/loans', { name: 'Old', price: rupees(1200), months: 3, emi: rupees(400), month: '2020-01' });
    const { body } = await call('GET', `/loans?month=${MONTH}`);
    expect(body.loans[0].status).toMatchObject({ done: true, dueThisMonth: 0, remaining: 0 });
  });
});

describe('upgrading an older database', () => {
  test('turns EMI plans into loans and keeps the buckets users picked', async () => {
    const old = await openDbAt(3);
    old.exec(`
      INSERT INTO settings (id, monthly_budget, salary, percents) VALUES (1, NULL, 5000000, '${JSON.stringify(DEFAULT_PERCENTS)}');
      INSERT INTO emi_plans (id, name, category, total_amount, monthly_amount, paid_before) VALUES (1, 'Phone', 'shopping', 3600000, 300000, 2);
      INSERT INTO expenses (title, amount, category, bucket, date, emi_id) VALUES ('EMI', 300000, 'shopping', 'emi', '${TODAY}', 1);
      INSERT INTO expenses (title, amount, category, bucket, date) VALUES ('Trip', 500000, 'travel', 'shortTerm', '${TODAY}');
    `);
    await upgrade(old);
    const loan = old.prepare('SELECT name, price, down_payment AS downPayment, months, emi, start_month AS startMonth FROM emis').get() as Record<string, unknown>;
    // 2 paid before the app + 1 recorded in it = 3 paid, so this month is the 4th instalment.
    const [y, m] = MONTH.split('-').map(Number);
    const start = new Date(y, m - 1 - 3, 1);
    expect(loan).toEqual({
      name: 'Phone',
      price: 36000, // stored in rupees since migration 7
      downPayment: 0,
      months: 12,
      emi: null,
      startMonth: `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}`,
    });
    // The recorded EMI payment goes back to its category's bucket; a bucket the user picked is kept.
    expect(old.prepare('SELECT title, amount, bucket FROM expenses ORDER BY id').all()).toEqual([
      { title: 'EMI', amount: 3000, bucket: 'guiltFree' },
      { title: 'Trip', amount: 5000, bucket: 'shortTerm' },
    ]);
    // The old EMI design's table and link are gone, and EMIs live in a table named for them.
    const tables = old.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[];
    expect(tables.map((t) => t.name)).toEqual(expect.arrayContaining(['emis', 'expenses', 'settings']));
    expect(tables.map((t) => t.name)).not.toContain('emi_plans');
    expect(tables.map((t) => t.name)).not.toContain('loans');
    const columns = old.prepare('PRAGMA table_info(expenses)').all() as { name: string }[];
    expect(columns.map((c) => c.name)).not.toContain('emi_id');
    expect(old.prepare('SELECT name, surplus_to FROM settings').get()).toEqual({ name: '', surplus_to: 'shortTerm' });
    old.close();
  });
});
