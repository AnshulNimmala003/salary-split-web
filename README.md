# Personal Expense Tracker

A personal expense tracker built around your monthly salary. Record expenses, see where the money goes, set a monthly budget and get warned before and after it runs out.

It also includes the **salary split** from my earlier project, Salary Split: enter a monthly income and it is divided into five buckets (Essentials, Guilt-free spending, EMI, Short-term goals, Long-term investing). Each expense records which bucket paid for it. By default that follows the category (Food → Essentials, Shopping → Guilt-free), but it can be changed: shoes bought on instalments are **Shopping, paid from EMI**, and fill the EMI bucket.

![Dashboard, over budget](docs/screenshots/1-dashboard-over-budget.jpg)

## Features

**Required by the brief**

- **Expenses:** add, view, edit and delete (with a confirmation dialog). Each expense has a title, amount, category, date and optional description, and the list shows the most recent first.
- **Categories:** Food, Travel, Shopping, Bills, Entertainment, Others.
- **Summary:**
  - Total spent and number of expenses.
  - Amount per category, with a share bar.
  - The highest-spending category. Ties show every tied category.
- **Filtering and search:** search by title, filter by category and by date range. Filters stay in the URL, so a filtered view survives a reload.
- **Monthly budget:**
  - Set a budget and see spent and remaining for the month.
  - A warning appears at 80% used, at 100% used, and when spending goes over, along with the amount over.
  - Previous months can be viewed.
- **Validation:**
  - Fields are checked in the browser for instant feedback, then again on the server.
  - A message appears under each invalid field.
  - The server never trusts the browser.
- **Persistence:** everything is stored in SQLite and survives restarts.

**Optional extras**

- **Monthly spending chart:** bars for the last 3, 6 or 12 months, in date order or highest first. It compares the selected month with the one before (e.g. "₹500 more than November (+9%)") and shows the monthly average. Months over budget are red, the budget is a dashed line, and clicking a month shows it on the budget card. Plain SVG, no chart library.
- **Category pie (donut) chart:** each category's share of spending, beside the category list, which works as its legend and gives every amount and percentage. Hover or tab to a slice to see its figures in the middle. It follows the filters, like the rest of the summary.
- Salary split into five buckets, showing what has been spent from each. Every expense has a **Paid from** bucket (it follows the category unless you change it), with "Use as budget" (Essentials + Guilt-free + EMI).
- **EMI tracker:** add something bought on instalments (name, category, total amount, monthly EMI, EMIs already paid) and see EMIs paid, remaining, and the amount left to repay. **Pay ₹X for December** records that month's EMI as an expense (the plan's category, paid from EMI), so it counts in the summary, the budget and the EMI bucket. One payment per plan per month; the last EMI is automatically smaller when the total isn't a multiple of the EMI. Deleting a payment expense puts that EMI back as unpaid. The Budget page warns when your EMI plans need more than the EMI bucket holds.
- Duplicate warning: if the same title, amount, category and date already exists, the app asks before saving.
- Sort by amount.
- Export the listed expenses to CSV.
- Dark mode, following the device until you choose.
- A rough daily spending allowance for the rest of the month.
- 74 automated tests (see [TESTING.md](TESTING.md)).

## Tech stack and why

| Part | Choice | Why |
|------|--------|-----|
| Frontend | **React 19 + Vite**, TypeScript, React Router | React is what I know best. Vite starts instantly and needs almost no configuration. TypeScript catches mistakes like passing rupees where paise are expected. |
| Styling | Plain CSS with CSS variables | The app is small, so a framework would add more than it saves. The variables make dark mode a single switch. The look follows Apple's design guidelines, carried over from my Salary Split app. Category colours were checked with a colour-blindness validator; Entertainment moved from purple to mint so neighbouring pie slices stay distinguishable. |
| Backend | **Node.js + Express 5**, TypeScript (run with `tsx`) | One language across the whole project, so validation and calculations are written once and shared. Express is simple and well understood. |
| Database | **SQLite** via `better-sqlite3` | A single file with no database server to install, so the app runs with `npm install && npm run dev`. The schema has `CHECK` constraints as a final guard against bad data. |
| Tests | **Vitest** | Fast, works with TypeScript as-is, and uses the familiar `describe`/`expect` API. |

## Running it

You need **Node.js 22.22 or newer** (React Router 8 requires it). Built and tested on Node 22.22.3.

```bash
npm install      # installs client, server and shared packages (npm workspaces)
npm run dev      # API on http://localhost:3001, web app on http://localhost:5173
```

Open **http://localhost:5173**. The database file is created at `server/data/expenses.db` on first run.

| Command | What it does |
|---------|--------------|
| `npm run dev` | Starts the API and the Vite dev server together |
| `npm test` | Runs all automated tests |
| `npm run typecheck` | Type-checks every package |
| `npm run build && npm start` | Builds the React app; Express then serves it and the API on http://localhost:3001 |

Settings, through environment variables:

- `PORT`: the API port. Defaults to `3001`.
- `DB_PATH`: where the database file goes. Defaults to `server/data/expenses.db`.
- `HOST`: the address the server listens on. Defaults to `127.0.0.1`.

## How it's organised

```
shared/          Business rules: pure TypeScript, no UI, no database. Used by both client and server.
  expenses.ts      validateExpense, summarize (totals, per category, top category), findDuplicate, ordering
  budget.ts        budgetStatus: spent, remaining, % used, ok / near / reached / over
  split.ts         splitSalary and percentage rules (from Salary Split)
  emis.ts          validateEmiPlan, emiStatus: EMIs paid / remaining, amount left, next instalment
  money.ts         paise <-> "₹1,234.50", Indian digit grouping (from Salary Split)
  dates.ts         calendar-date validation and helpers
  categories.ts    the six categories and the default bucket for each
  __tests__/       unit tests
server/src/      Express API
  routes/          HTTP only: read the request, call the rules, send the response
  repositories/    all SQL lives here
  db.ts            opens SQLite and applies schema migrations
  app.ts           wires it together, plus one error handler for the whole API
client/src/      React app
  pages/           Expenses (home), Expense form (add/edit), EMIs, EMI form, Budget
  components/      BudgetCard, SummaryPanel, ExpenseFilters, ExpenseList, ConfirmDialog...
  api.ts           the only place that calls the server
```

Presentation, business logic and data access are kept apart:

- React components only display data and collect input.
- `shared/` decides what is valid and how totals are computed.
- `server/src/repositories/` is the only code that writes SQL.

Because validation lives in `shared/`, the browser and the server apply exactly the same rules.

### API

All amounts are **integers in paise** (₹250.50 is `25050`). Dates are `"YYYY-MM-DD"`.

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/expenses?search=&category=&from=&to=&sort=date\|amount` | Matching expenses, plus a summary of exactly those expenses |
| GET | `/api/expenses/:id` | One expense |
| POST | `/api/expenses` | Create an expense. `201`, or `400` with `{ error, fields: { title: "..." } }` |
| PUT | `/api/expenses/:id` | Update an expense in place. `404` if it no longer exists |
| DELETE | `/api/expenses/:id` | Delete an expense. `204` |
| GET | `/api/overview?month=YYYY-MM&months=3\|6\|12` | That month's total, budget status, salary split, and the spending trend for the last 3, 6 (default) or 12 months |
| GET / POST | `/api/emis?month=YYYY-MM` | EMI plans with progress and whether this month is paid / create a plan |
| GET / PUT / DELETE | `/api/emis/:id` | One plan / update it / delete it (its payments stay as expenses) |
| POST | `/api/emis/:id/payments` | Record a month's EMI as an expense. `409` if that month is already recorded or the plan is fully paid |
| GET / PUT | `/api/settings` | `{ monthlyBudget, salary, percents }`. PUT changes only the fields sent |

## How the business rules are handled

| Rule | How |
|------|-----|
| Amount must be greater than zero | Money fields accept only digits and one decimal point (no letters or minus sign, at most two decimals). Then `validateExpense` checks it in the browser and on the server, and the database has `CHECK (amount > 0)`. Amounts above ₹1 crore get their own message. |
| Title can't be empty or only spaces | Titles are trimmed before checking. The database also has `CHECK (length(trim(title)) > 0)`. |
| Invalid dates are rejected | Real calendar dates only: `2026-02-30` and `2026-13-01` fail, as do dates in the future and dates before 2000. |
| Deleting updates the summary | Totals are never stored. They're recalculated from the expenses on every request, so they can't fall out of step. |
| Editing doesn't create a duplicate | Edit is a `PUT /api/expenses/:id` that runs `UPDATE ... WHERE id = ?`. It can't insert a row, and it returns 404 if the expense was deleted meanwhile. |
| Meaningful empty states | There are separate messages for "no expenses yet", "no expenses match these filters" and "fix the date range". |
| Budget can't be more than the salary | When a salary is set, a higher budget is refused (browser and server), and so is lowering the salary below the budget. |
| Budget exceeded | Remaining goes negative and is shown as "₹1,000 over budget" in red, with a warning. |
| Decimal accuracy | Money is stored and added as whole **paise** (integers), never as floating-point rupees, so ₹0.10 + ₹0.20 is exactly ₹0.30. |

## Assumptions

> **TODO (Anshul):** review these and change anything you'd decide differently. Delete this note before submitting.

- **One user, no login.** It's a personal tracker running on the user's own machine, so the server only listens on `localhost`.
- **Amounts are in Indian rupees** with at most two decimal places, from ₹0.01 up to ₹1 crore.
- **Expenses can't be dated in the future.** The tracker records money already spent. The server allows one extra day so a user in a time zone ahead of the server isn't blocked.
- **The budget comes out of the salary**, so it can't be higher than the salary when one is set. The salary is optional; without it, any budget is allowed.
- **The budget is a single monthly amount** that applies to every month. "Spent" and "remaining" are for the calendar month on the budget card, which defaults to the current month.
- **The summary follows the filters.** With no filters it covers all expenses; with filters it covers only the matching ones, and its heading says which. The budget card always covers the whole month.
- **Each expense is paid from one salary bucket.** By default the category decides: Food, Travel and Bills are needs (Essentials); Shopping, Entertainment and Others are wants (Guilt-free). The user can pick another bucket, e.g. EMI for something bought on instalments, or Short-term goals for a trip they saved for. The category (what it was) and the bucket (which money paid for it) are separate, so the brief's six categories stay unchanged.
- **EMI payments are recorded with one click, not automatically.** Creating expenses on their own could record money that wasn't actually paid. The total amount is what will be repaid in all (including interest), and EMIs paid before using the app are entered as a count.
- **The monthly budget counts every expense**, whichever bucket paid for it. The budget suggested from the split is Essentials + Guilt-free + EMI, the money paid out each month; Short-term goals and Long-term investing are kept.
- **Expense dates are calendar dates** (`YYYY-MM-DD`) with no time or time zone, so an expense from the 5th stays on the 5th.

## Answers to the independent thinking questions

> **TODO (Anshul):** these are drafts. Rewrite them in your own words, because the brief asks for *your* reasoning. Delete this note before submitting.

**What assumptions did you make?** See [Assumptions](#assumptions) above.

**How would you handle a user entering the same expense twice?**
I don't block it, because buying the same thing twice in a day is real (two bus tickets, two coffees). Instead, if an expense with the same title (ignoring case and extra spaces), amount, category and date already exists, the form asks *"You already have 'Lunch' for ₹300 today. Is this a second, separate expense?"* and the user chooses. To guard against accidental double-submits, the Save button is disabled while saving. With more time I'd add an idempotency key per form submission, so a retried request can't create a second row.

**What should happen when the monthly budget is reduced below the amount already spent?**
It should be allowed, since it's the user's decision and maybe they want to cut back. The app should be honest about the result rather than showing a confusing negative number or refusing. The Budget page warns before saving ("you've already spent ₹X, so this budget will show you ₹Y over"). Afterwards the budget card shows "₹Y over budget" with the warning, exactly as if the spending had gone over. Remaining is always `budget - spent`, allowed to go negative, so both cases share one rule (`budgetStatus` in `shared/budget.ts`).

**What would you improve with another two days?**
- Budgets per month and per category (e.g. ₹2,000 for Food), with category-level warnings.
- Recurring expenses for things that aren't EMIs (rent, internet), reusing the EMI plan's one-click monthly payment, plus reminders when a month's EMI hasn't been recorded.
- User accounts, if the app were hosted for several people.
- Pagination for the expense list once there are thousands of rows.
- Browser-level end-to-end tests (Playwright) for the main flows.

**What was the most challenging part, and how did you resolve it?**
> **TODO (Anshul):** write this from your own experience. Possible topics: keeping the money maths exact (paise integers);
> making validation identical on client and server without duplicating it (the `shared/` package);
> deciding what "the summary" means when filters are on; merging the Salary Split idea with the brief.

## Known issues and limitations

- No user accounts. Anyone who can reach the server can see the data, which is why it only listens on localhost by default.
- The expense list isn't paginated. That's fine for a few months of personal expenses but would need paging for years of data.
- The monthly budget is one amount for every month. There are no separate budgets per month or per category.
- The duplicate check looks for an exact match (same day, amount and category). Near-duplicates, such as the same lunch logged on two different days, aren't detected.

## Use of AI tools

> **TODO (Anshul):** the brief requires this section. Fill it in honestly before submitting.
> What happened: most of the code in this repository was written by Claude Code (Anthropic's AI coding assistant), working from
> my Salary Split app's logic (money handling in paise, the salary split) and the requirements in the brief. Describe what you
> asked it to do, which files you read and understood, what you changed yourself, and how you checked the result
> (running `npm test`, going through the scenarios in TESTING.md).

## Screenshots

| | |
|---|---|
| ![Dashboard](docs/screenshots/1-dashboard-over-budget.jpg) Budget exceeded after scenario 3 | ![Search](docs/screenshots/2-search-and-filter.jpg) Search + category filter; the summary covers only the match |
| ![Validation](docs/screenshots/3-form-validation.jpg) Field validation messages | ![Delete](docs/screenshots/4-delete-confirmation.jpg) Delete confirmation |
| ![Salary split](docs/screenshots/5-budget-salary-split.jpg) Salary split, with spending per bucket | ![Mobile](docs/screenshots/7-mobile-list.png) Expense list at phone width (390px) |
| ![Mobile](docs/screenshots/6-mobile.png) Dashboard and edit form at phone width (390px) | ![Trend](docs/screenshots/8-monthly-trend.jpg) Spending by month, with the 3/6/12-month and order controls |
| ![Pie](docs/screenshots/9-category-pie.png) Share of spending per category | ![EMIs](docs/screenshots/10-emi-plans.png) An EMI plan: paid, remaining and this month recorded |
