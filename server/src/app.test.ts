import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import { DEFAULT_PERCENTS } from '@salary-split/shared/buckets';
import { addDays, monthOf, today } from '@salary-split/shared/dates';
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest';

import { createApp } from './app';
import { openDb, type Db } from './db';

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
  db = openDb(':memory:');
  server = createApp(db).listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});

afterAll(() => {
  server.close();
  db.close();
});

beforeEach(() => {
  db.exec('DELETE FROM expenses; DELETE FROM emi_plans; DELETE FROM settings;');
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
  test('no budget or salary set yet', async () => {
    const { body } = await call('GET', `/overview?month=${MONTH}`);
    expect(body).toMatchObject({ month: MONTH, budget: null, split: null });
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
    const overview = async () => (await call('GET', `/overview?month=${MONTH}`)).body;

    let o = await overview();
    expect(o.summary.total).toBe(rupees(3300));
    expect(o.budget).toMatchObject({ remaining: rupees(1700), level: 'ok' });
    expect(o.summary.byCategory).toMatchObject({ food: rupees(1450), travel: rupees(800), entertainment: rupees(350), bills: rupees(700) });
    expect(o.summary.topCategories).toEqual(['food']);

    await call('PUT', `/expenses/${ids.Lunch}`, expense('Lunch', 'food', 300));
    o = await overview();
    expect(o.summary).toMatchObject({ total: rupees(3350), count: 5 });
    expect(o.budget.remaining).toBe(rupees(1650));

    await call('DELETE', `/expenses/${ids.Movie}`);
    o = await overview();
    expect(o.summary).toMatchObject({ total: rupees(3000), count: 4 });
    expect(o.summary.byCategory.entertainment).toBe(0);
    expect(o.budget.remaining).toBe(rupees(2000));

    await call('POST', '/expenses', expense('Laptop repair', 'others', 3000));
    o = await overview();
    expect(o.summary.total).toBe(rupees(6000));
    expect(o.budget).toMatchObject({ remaining: -rupees(1000), level: 'over' });
  });

  test('salary split shows each bucket and what was spent from it', async () => {
    await call('PUT', '/settings', { salary: rupees(50_000) });
    await call('POST', '/expenses', expense('Rent share', 'bills', 10_000));
    await call('POST', '/expenses', expense('Shoes', 'shopping', 2000));
    const { body } = await call('GET', `/overview?month=${MONTH}`);
    expect(body.split.allocated).toEqual({
      essentials: rupees(27_500),
      guiltFree: rupees(2500),
      emi: rupees(5000),
      shortTerm: rupees(7500),
      longTerm: rupees(7500),
    });
    expect(body.split.spent).toMatchObject({ essentials: rupees(10_000), guiltFree: rupees(2000) });
    expect(body.split.suggestedBudget).toBe(rupees(35_000));
  });

  test('trend gives the last six months, with 0 for months with no spending', async () => {
    await call('POST', '/expenses', expense('Rent', 'bills', 1000, `${MONTH}-01`));
    await call('POST', '/expenses', expense('Food', 'food', 250.5, `${MONTH}-02`));
    await call('POST', '/expenses', expense('Too old', 'food', 999, '2020-01-01'));
    const { body } = await call('GET', `/overview?month=${MONTH}`);
    expect(body.trend).toHaveLength(6);
    expect(body.trend.at(-1)).toEqual({ month: MONTH, total: 125050 });
    expect(body.trend.slice(0, 5).every((t: { total: number }) => t.total === 0)).toBe(true);

    const year = await call('GET', `/overview?month=${MONTH}&months=12`);
    expect(year.body.trend).toHaveLength(12);
    expect(year.body.trend.at(-1).total).toBe(125050);
    expect((await call('GET', `/overview?month=${MONTH}&months=7`)).status).toBe(400);
  });

  test('an expense paid from EMI fills the EMI bucket, not its category\'s bucket', async () => {
    await call('PUT', '/settings', { salary: rupees(20_000) });
    const shoes = await call('POST', '/expenses', { ...expense('Shoes', 'shopping', 1500), bucket: 'emi' });
    expect(shoes.status).toBe(201);
    expect(shoes.body.bucket).toBe('emi');
    const plain = await call('POST', '/expenses', expense('T-shirt', 'shopping', 500));
    expect(plain.body.bucket).toBe('guiltFree'); // no bucket sent: the category decides

    const { body } = await call('GET', `/overview?month=${MONTH}`);
    expect(body.split.spent).toMatchObject({ emi: rupees(1500), guiltFree: rupees(500), essentials: 0 });
    expect(body.split.allocated.emi).toBe(rupees(2000));
    expect(body.summary.byCategory.shopping).toBe(rupees(2000)); // still Shopping in the category summary

    expect((await call('POST', '/expenses', { ...expense('X', 'food', 10), bucket: 'holiday' })).status).toBe(400);
  });

  test('only counts the requested month', async () => {
    await call('PUT', '/settings', { monthlyBudget: rupees(1000) });
    await call('POST', '/expenses', expense('Old', 'food', 900, '2025-01-15'));
    const { body } = await call('GET', `/overview?month=${MONTH}`);
    expect(body.budget).toMatchObject({ spent: 0, remaining: rupees(1000) });
  });

  test('validates settings', async () => {
    expect((await call('PUT', '/settings', { monthlyBudget: 0 })).status).toBe(400);
    expect((await call('PUT', '/settings', { salary: 10.5 })).status).toBe(400);
    expect((await call('PUT', '/settings', { percents: { ...DEFAULT_PERCENTS, essentials: 60 } })).status).toBe(400);
    expect((await call('PUT', '/settings', {})).status).toBe(400);
    const huge = await call('PUT', '/settings', { monthlyBudget: 1_500_000_000_00 });
    expect(huge.body.fields.monthlyBudget).toBe("The amount can't be more than ₹1,00,00,000.");
    expect((await call('PUT', '/settings', { monthlyBudget: -5 })).body.fields.monthlyBudget).toBe('Enter an amount greater than zero.');
    expect((await call('GET', '/overview?month=2026-13')).status).toBe(400);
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

  test('a budget can be cleared', async () => {
    await call('PUT', '/settings', { monthlyBudget: rupees(5000) });
    const { body } = await call('PUT', '/settings', { monthlyBudget: null });
    expect(body.monthlyBudget).toBeNull();
  });
});

describe('persistence', () => {
  test('data survives closing and reopening the database', async () => {
    const { mkdtempSync, rmSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const dir = mkdtempSync(join(tmpdir(), 'expenses-'));
    const file = join(dir, 'test.db');

    const first = openDb(file);
    first.prepare("INSERT INTO expenses (title, amount, category, date) VALUES ('Lunch', 25000, 'food', '2026-12-01')").run();
    first.close();

    const second = openDb(file);
    expect(second.prepare('SELECT title, amount FROM expenses').all()).toEqual([{ title: 'Lunch', amount: 25000 }]);
    second.close();
    rmSync(dir, { recursive: true });
  });
});

describe('EMI plans API', () => {
  const phone = { name: 'Phone', category: 'shopping', totalAmount: rupees(60_000), monthlyAmount: rupees(5_000), paidBefore: 4 };

  test('creates a plan and works out paid and remaining EMIs', async () => {
    const { status, body } = await call('POST', '/emis', phone);
    expect(status).toBe(201);
    expect(body).toMatchObject({ name: 'Phone', paidThisMonth: false });
    expect(body.status).toMatchObject({ installments: 12, paid: 4, remaining: 8, remainingAmount: rupees(40_000) });
  });

  test('rejects an invalid plan with a message per field', async () => {
    const { status, body } = await call('POST', '/emis', { ...phone, name: ' ', monthlyAmount: rupees(70_000) });
    expect(status).toBe(400);
    expect(body.fields).toMatchObject({ name: 'Enter what you bought.', monthlyAmount: expect.stringMatching(/more than the total/) });
  });

  test("paying this month's EMI records an expense from the EMI bucket, once per month", async () => {
    await call('PUT', '/settings', { salary: rupees(50_000) });
    const plan = (await call('POST', '/emis', phone)).body;

    const paid = await call('POST', `/emis/${plan.id}/payments`, { date: TODAY });
    expect(paid.status).toBe(201);
    expect(paid.body.expense).toMatchObject({ title: 'Phone EMI 5/12', amount: rupees(5_000), category: 'shopping', bucket: 'emi' });
    expect(paid.body.plan.status).toMatchObject({ paid: 5, remaining: 7 });
    expect(paid.body.plan.paidThisMonth).toBe(true);

    // It counts like any expense: in the summary and in the EMI bucket.
    const { body: overview } = await call('GET', `/overview?month=${MONTH}`);
    expect(overview.summary.total).toBe(rupees(5_000));
    expect(overview.split.spent.emi).toBe(rupees(5_000));
    expect(overview.split.emiCommitted).toBe(rupees(5_000));

    const again = await call('POST', `/emis/${plan.id}/payments`, { date: TODAY });
    expect(again.status).toBe(409);
    expect(again.body.error).toMatch(/already recorded/);
  });

  test('deleting a payment expense puts the EMI back as unpaid', async () => {
    const plan = (await call('POST', '/emis', phone)).body;
    const { body } = await call('POST', `/emis/${plan.id}/payments`, { date: TODAY });
    await call('DELETE', `/expenses/${body.expense.id}`);
    const after = (await call('GET', `/emis/${plan.id}?month=${MONTH}`)).body;
    expect(after.status).toMatchObject({ paid: 4, remaining: 8 });
    expect(after.paidThisMonth).toBe(false);
  });

  test('the final EMI is smaller, and a fully paid plan takes no more payments', async () => {
    const fridge = (await call('POST', '/emis', { ...phone, name: 'Fridge', totalAmount: rupees(25_000), monthlyAmount: rupees(6_000) })).body;
    const last = await call('POST', `/emis/${fridge.id}/payments`, { date: TODAY });
    expect(last.body.expense.amount).toBe(rupees(1_000));
    expect(last.body.plan.status.done).toBe(true);
    const extra = await call('POST', `/emis/${fridge.id}/payments`, { date: '2025-01-10' });
    expect(extra.status).toBe(409);
    expect(extra.body.error).toMatch(/fully paid/);
  });

  test('deleting a plan keeps its payments as expenses', async () => {
    const plan = (await call('POST', '/emis', phone)).body;
    await call('POST', `/emis/${plan.id}/payments`, { date: TODAY });
    expect((await call('DELETE', `/emis/${plan.id}`)).status).toBe(204);
    expect((await call('GET', `/emis/${plan.id}`)).status).toBe(404);
    expect((await call('GET', '/expenses')).body.summary.count).toBe(1);
  });
});
