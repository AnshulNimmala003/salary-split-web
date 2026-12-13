# Salary Split: expense tracker

A personal expense tracker built around your monthly salary. It has three pages:

1. **Home:** "Hi {name}", this month's budget, a summary, and every expense with search and filters.
2. **Plan:** your salary split into five buckets (Essentials, Guilt-free spending, EMI, Short-term goals, Long-term investing), your EMIs, and the monthly budget.
3. **Settings:** your name, monthly salary and the split percentages.

The web app mirrors the Salary Split mobile app (Expo): the same pages, rules and look.

## Features

**Home**

- **Greeting:** "Hi Anshul" plus a time-of-day message.
- **Monthly budget:**
  - Spent and remaining this month, with a progress bar.
  - A warning from 80% used, and in red once you're over, with the amount over.
  - If you haven't set a budget, the suggested one (Essentials + Guilt-free) is used.
- **Expenses:**
  - Add, view, edit and delete (with a confirmation dialog), newest first.
  - Each expense has a title, amount, category and date.
  - The form has Today and Yesterday shortcuts.
  - Deleting is also possible from the edit form.
- **Summary:** four slides. Swipe or scroll sideways between them, or pick a tab.
  - **Overview:** total spent, number of expenses, the amount per category (with a share bar) and the top category. Ties show every tied category.
  - **Categories:** a donut chart of each category's share.
  - **Trend:** monthly spending as bars, with the budget as a dashed line and months over it in red. It shows the change against the previous period and the average a month.
  - **Compare:** each category against the previous period.
  - Trend and Compare have a **1M / 3M / 6M / 1Y** switch. 1M is this month against last month; 3M is the last 3 months against the 3 before, and so on.
  - Overview and Categories follow all the filters. Trend and Compare follow the search and category but pick their own months. The heading says which expenses are included.
- **Date range for the whole Home page** (top right): This month, Last month, Last 3 or 6 months, This year, All time, or custom dates. The summary and the expense list cover that range, Trend and Compare count back from its last month, and a range inside one month moves the budget card to that month. Custom dates that end before they start get an error message.
- **Filters:** search by title and a category chip, within the chosen date range.
- **Duplicate warning:** if the same title, amount, category and date already exists, the app asks before saving.

**Plan**

- **Salary split:** a donut chart and a list of the five buckets, each with what was used from it this month.
- **Categories go into buckets automatically:** Food, Travel and Bills go to Essentials; Shopping, Entertainment and Others go to Guilt-free spending. The expense form shows which bucket an expense will count in, and **Change** lets you pick another one (e.g. shoes bought on EMI, or a trip paid from Short-term goals).
- **EMIs:**
  - Add a product bought on EMI with its name, price, an optional down payment, the tenure (months) and the monthly EMI your bank charges.
  - The EMI is **blocked in the EMI bucket** every month from this month until it ends. It can include interest, but the EMIs must cover the price less the down payment (up to ₹1 short per instalment is allowed, because banks round).
  - The form shows the total you'll pay, and how much more than the price that is.
  - EMIs come out of the salary's EMI share, not the monthly budget, so they aren't counted as spending. Home shows a line under the budget, e.g. "₹2,000 in EMIs this month". If the EMIs cost more than the EMI share, the line says the rest comes from the other buckets, which also lowers a *suggested* budget.
  - Click an EMI to edit or delete it.
- **Unused EMI money:**
  - When your EMIs need less than the EMI share of your salary, the rest goes to **Short-term goals** or **Long-term investing**. You pick which.
  - When they need more, the extra is taken proportionally from the other buckets.
- **Monthly budget:** set your own amount, or go back to the suggested one.

**Settings**

- Name, monthly salary, and the split percentages, with a live preview in rupees. The percentages must add up to 100%.
- Reset to the default 55 / 5 / 10 / 15 / 15.
- Clear all data, after a confirmation.

On first run, the app asks for your name and salary before opening Home.

**Everywhere**

- **Validation:**
  - Fields are checked in the browser for instant feedback, then again on the server.
  - A message appears under each invalid field.
  - The server never trusts the browser.
- **Persistence:** everything is stored in SQLite and survives restarts.
- **Light and dark mode:** the sun/moon button in the header switches between them, and the choice is remembered on that device. Until you choose, the app follows the device's setting.
- 88 automated tests (see [TESTING.md](TESTING.md)).

## Tech stack and why

| Part | Choice | Why |
|------|--------|-----|
| Frontend | **React 19 + Vite**, TypeScript, React Router | React is what I know best. Vite starts instantly and needs almost no configuration. TypeScript catches mistakes like passing rupees where paise are expected. |
| Styling | Plain CSS with CSS variables | The app is small, so a framework would add more than it saves. The variables make dark mode a single switch. The look follows Apple's design guidelines, carried over from my Salary Split app. Category colours were checked with a colour-blindness validator; Entertainment moved from purple to mint so neighbouring pie slices stay distinguishable. |
| Backend | **Node.js + Express 5**, TypeScript (run with `tsx`) | One language across the whole project, so validation and calculations are written once and shared. Express is simple and well understood. |
| Database | **SQLite** via `better-sqlite3` | A single file with no database server to install, so the app runs with `npm install && npm run dev`. The schema has `CHECK` constraints as a final guard against bad data. |
| Phone app | **Capacitor 8** + `@capacitor-community/sqlite` | The Android app *is* the web app: the same React code, wrapped in a native shell. Inside it, data is stored in SQLite on the phone, so it works offline. The app runs the same service code as the server, so the rules can't drift apart. Capacitor 9 needs Node 24; this project is on Node 22, so it uses 8, which the SQLite plugin supports. |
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

## The Android app

The phone app is the same React app as the website, packaged with Capacitor. It doesn't talk to the
Express server. It runs the same service code (`shared/core/`) directly, on a SQLite database stored on
the phone. Its data is separate from the website's data on your laptop.

One-time setup: install a current **Android Studio**. It brings the Android SDK and the JDK 21
that Gradle needs. Then:

```bash
npm run android:sync -w client   # build the React app and copy it into client/android
npm run android:open -w client   # open the project in Android Studio, then press Run
```

To build an installable APK, use **Build > Build App Bundle(s) / APK(s) > Build APK(s)** in Android
Studio. Or, from `client/android`, run `./gradlew assembleDebug`. The APK is written to
`client/android/app/build/outputs/apk/debug/app-debug.apk`.

Android's own backup is left on, so the app's data comes back when restored to a new phone. The SQLite plugin's README suggests turning backup off for encrypted databases, but this one isn't encrypted.

Run `npm run android:sync -w client` again after every change to the web code. `client/android/` is
normal source code: commit it, and edit it there when native settings need changing.

## How it's organised

```
shared/          Business rules: pure TypeScript, no UI, no database. Used by both client and server.
  expenses.ts      validateExpense, summarize (totals, per category, top category), findDuplicate, ordering
  budget.ts        budgetStatus: spent, remaining, % used, ok / near / reached / over
  split.ts         splitSalary, allocate (EMIs blocked, unused share moved), suggestedBudget
  trends.ts        comparePeriods: this period vs the one before, per month and per category
  loans.ts         validateLoan, monthlyEmi, loanStatus: paid / left / remaining / due this month
  settings.ts      name and "unused EMI money goes to" rules
  money.ts         paise <-> "₹1,234.50", Indian digit grouping (from Salary Split)
  dates.ts         calendar-date validation and helpers
  categories.ts    the six categories and the default bucket for each
  core/            the app's API without HTTP, used by the server and the phone app
    service.ts       one function per endpoint: checks input, applies the rules, throws ServiceError
    repositories.ts  all SQL lives here
    schema.ts        schema migrations
    sql.ts           the small database interface the core needs
  __tests__/       unit tests
server/src/      Express API
  app.ts           HTTP only: each route calls the service; one error handler for the whole API
  db.ts            better-sqlite3 behind the core's database interface
                   (to look at the data, open the database file in DB Browser for SQLite, read-only)
client/src/      React app
  pages/           Home, Plan, Settings, Onboarding, Expense form, EMI form
  components/      BudgetCard, CategoryBreakdown, Donut, ExpenseFilters, ExpenseList, ConfirmDialog...
  settings.tsx     the user's settings, shared by every page
  api.ts           the only place that loads data: HTTP in a browser, the on-phone service in the app
  native/          the phone database (Capacitor SQLite plugin behind the core's database interface)
  android/         the Android project generated by Capacitor
```

Presentation, business logic and data access are kept apart:

- React components only display data and collect input.
- `shared/` decides what is valid and how totals are computed.
- `shared/core/repositories.ts` is the only code that writes SQL.

Because validation lives in `shared/`, the browser, the server and the phone app apply exactly the same rules.

### API

The database has three tables, named for what they hold: **`expenses`** (one row per expense), **`emis`** (one row per product bought on EMI) and **`settings`** (one row: name, salary, budget, split and where unused EMI money goes). The API path for EMIs is still `/api/loans`.

All amounts in the API are **integers in paise** (₹250.50 is `25050`). The database itself stores rupees (`250.5`) so it's easy to read; see below. Dates are `"YYYY-MM-DD"`.

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/expenses?search=&category=&from=&to=` | Matching expenses, newest first, plus a summary of exactly those expenses |
| GET | `/api/expenses/:id` | One expense |
| POST | `/api/expenses` | Create an expense. `201`, or `400` with `{ error, fields: { title: "..." } }`. Send `bucket` to pick one; leave it out to use the category's |
| PUT | `/api/expenses/:id` | Update an expense in place. `404` if it no longer exists |
| DELETE | `/api/expenses/:id` | Delete an expense. `204` |
| GET | `/api/overview?month=YYYY-MM` | That month's spending, budget status (own or suggested), the salary split with EMIs blocked, and spending per bucket |
| GET / POST | `/api/loans?month=YYYY-MM` | EMIs with their monthly amount and progress / add one, starting in `month` |
| GET / PUT / DELETE | `/api/loans/:id` | One EMI / edit it (keeps its start month) / delete it |
| GET / PUT | `/api/settings` | `{ name, monthlyBudget, salary, percents, surplusTo }`. PUT changes only the fields sent |
| DELETE | `/api/data` | Deletes every expense, EMI and setting |

Older databases are upgraded on start. EMI payments recorded as expenses go back to their category's bucket (the EMI is now blocked instead); buckets users picked for other expenses are kept. Each old EMI plan becomes an EMI with the same price and tenure, starting so that the instalments already paid are counted.

## How the business rules are handled

| Rule | How |
|------|-----|
| Amount must be greater than zero | Money fields accept only digits and one decimal point (no letters or minus sign, at most two decimals). Then `validateExpense` checks it in the browser and on the server, and the database has `CHECK (amount > 0)`. Amounts above ₹1 crore get their own message. |
| Title can't be empty or only spaces | Titles are trimmed before checking. The database also has `CHECK (length(trim(title)) > 0)`. |
| Invalid dates are rejected | Real calendar dates only: `2026-02-30` and `2026-13-01` fail, as do dates in the future and dates before 2000. |
| Deleting updates the summary | Totals are never stored. They're recalculated from the expenses on every request, so they can't fall out of step. |
| Editing doesn't create a duplicate | Edit is a `PUT /api/expenses/:id` that runs `UPDATE ... WHERE id = ?`. It can't insert a row, and it returns 404 if the expense was deleted meanwhile. |
| Meaningful empty states | There are separate messages for "no expenses yet", "no expenses match these filters", "no expenses in this date range", "no EMIs", and custom dates that end before they start. |
| Budget can't be more than the salary | When a salary is set, a higher budget is refused (browser and server), and so is lowering the salary below the budget. |
| Budget exceeded | Remaining goes negative and is shown as "₹1,000 over budget" in red, with a warning. |
| Decimal accuracy | The app does all its maths in whole **paise** (integers), never in floating-point rupees, so ₹0.10 + ₹0.20 is exactly ₹0.30. The database stores rupees with at most two decimals so it reads naturally (₹500.75 is `500.75`); `shared/core/repositories.ts` converts at the boundary and rounds back to exact paise when reading. |

## Assumptions

> **TODO (Anshul):** review these and change anything you'd decide differently. Delete this note before submitting.

- **One user, no login.** It's a personal tracker running on the user's own machine, so the server only listens on `localhost`.
- **Amounts are in Indian rupees** with at most two decimal places, from ₹0.01 up to ₹1 crore.
- **Expenses can't be dated in the future.** The tracker records money already spent. The server allows one extra day so a user in a time zone ahead of the server isn't blocked.
- **The budget comes out of the salary**, so it can't be higher than the salary when one is set. The salary is optional; without it, any budget is allowed.
- **The budget is a single monthly amount** that applies to every month. "Spent" and "remaining" are for the current calendar month. Without one, the suggested budget is Essentials + Guilt-free, the money meant for spending.
- **The summary follows the filters.** With no filters it covers all expenses; with filters it covers only the matching ones, and its heading says which. The budget card always covers the whole month.
- **The category decides the bucket by default.** Food, Travel and Bills are needs (Essentials); Shopping, Entertainment and Others are wants (Guilt-free). The user can pick another bucket for a single expense. Editing it later keeps that choice until they switch back to the category's bucket.
- **EMIs aren't expenses.** An EMI is blocked in the EMI bucket every month until it ends; it isn't counted in the spending budget or the expense summary. It starts in the month it's added. The price is what will be repaid in all.
- **Unused EMI money is saved, not spent:** it goes to Short-term goals by default, or Long-term investing if the user chooses.
- **Expense dates are calendar dates** (`YYYY-MM-DD`) with no time or time zone, so an expense from the 5th stays on the 5th.

## Answers to the independent thinking questions

> **TODO (Anshul):** these are drafts. Rewrite them in your own words, because the brief asks for *your* reasoning. Delete this note before submitting.

**What assumptions did you make?** See [Assumptions](#assumptions) above.

**How would you handle a user entering the same expense twice?**
I don't block it, because buying the same thing twice in a day is real (two bus tickets, two coffees). Instead, if an expense with the same title (ignoring case and extra spaces), amount, category and date already exists, the form asks *"You already have 'Lunch' for ₹300 today. Is this a second, separate expense?"* and the user chooses. To guard against accidental double-submits, the Save button is disabled while saving. With more time I'd add an idempotency key per form submission, so a retried request can't create a second row.

**What should happen when the monthly budget is reduced below the amount already spent?**
It should be allowed, since it's the user's decision and maybe they want to cut back. The app should be honest about the result rather than showing a confusing negative number or refusing. The budget card shows "₹Y over budget" with the warning, exactly as if the spending had gone over. Remaining is always `budget - spent`, allowed to go negative, so both cases share one rule (`budgetStatus` in `shared/budget.ts`).

**What would you improve with another two days?**
- Budgets per month and per category (e.g. ₹2,000 for Food), with category-level warnings.
- Recurring expenses for things that aren't EMIs (rent, internet), blocked in their bucket the same way EMIs are.
- A history of past months and a spending trend.
- User accounts, if the app were hosted for several people.
- Pagination for the expense list once there are thousands of rows.
- Browser-level end-to-end tests (Playwright) for the main flows.

**What was the most challenging part, and how did you resolve it?**
> **TODO (Anshul):** write this from your own experience. Possible topics: keeping the money maths exact (paise integers);
> making validation identical on client and server without duplicating it (the `shared/` package);
> deciding what "the summary" means when filters are on; merging the Salary Split idea with the brief.

## Known issues and limitations

- The phone app keeps its own data. There's no sync between the phone and the website.
- The phone app has not yet been built into an APK or run on a device. Its data layer is tested only through a stand-in for the SQLite plugin; see the device checklist in TESTING.md.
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

> **TODO (Anshul):** the screenshots in `docs/screenshots/` show the previous design (separate Expenses, EMIs and Budget pages). Retake them for Home, Plan, Settings and the forms.
