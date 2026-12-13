# 💰 Salary Split

A responsive expense tracker built around your monthly salary. Salary Split helps you record
expenses, sort them into categories, split your salary into five buckets, track EMIs and stay
within a monthly budget. It runs as a website and as an Android app built from the same code.

## 📸 Screenshots

| Dashboard | Add Expense (validation) | Budget Exceeded | Mobile |
|---|---|---|---|
| ![Home with the budget card and summary](docs/screenshots/dashboard.jpg) | ![Form showing "Enter a title." and "The amount must be greater than zero."](docs/screenshots/validation.jpg) | ![₹1,000 over a ₹5,000 budget with a red warning](docs/screenshots/budget-exceeded.jpg) | ![Home and Plan on a phone-width screen](docs/screenshots/mobile.jpg) |

| Empty state | Filters in use | Delete confirmation | Date range |
|---|---|---|---|
| ![No expenses yet](docs/screenshots/empty-state.jpg) | ![Search "LUN" with the Food chip](docs/screenshots/filters.jpg) | ![Delete this expense? dialog](docs/screenshots/delete-confirmation.jpg) | ![Date range menu](docs/screenshots/date-range.jpg) |

| Categories | Trend | Compare | Expense list |
|---|---|---|---|
| ![Donut of spending per category](docs/screenshots/categories.png) | ![Monthly bars with the budget line](docs/screenshots/trend.png) | ![This month against last month, per category](docs/screenshots/compare.png) | ![Expenses, newest first](docs/screenshots/expense-list.jpg) |

| Plan: salary split | Plan: EMIs and budget | Add an EMI | Settings | Light mode |
|---|---|---|---|---|
| ![Salary split into five buckets](docs/screenshots/plan.jpg) | ![EMIs, unused EMI money and monthly budget](docs/screenshots/plan-emis-budget.jpg) | ![EMI form with its preview](docs/screenshots/emi-form.jpg) | ![Name, salary and split percentages](docs/screenshots/settings.jpg) | ![Home in light mode](docs/screenshots/light-mode.jpg) |

The budget-exceeded, filters, delete and validation screenshots use the brief's ₹5,000 scenario (see [Problem-Solving Scenario Results](#-problem-solving-scenario-results)). The others use a year of sample data.

## 🧰 Tech Stack & Why

| Layer | Tech | Why |
|---|---|---|
| Frontend | React 19 + Vite, TypeScript, React Router | Component-based UI, a fast dev setup, and easy to make responsive. TypeScript catches mistakes like passing rupees where paise are expected. |
| Styling | Plain CSS with CSS variables | The app is small, so a CSS framework would add more than it saves. The variables make light and dark mode one switch. |
| Backend | Node.js + Express 5, TypeScript | A lightweight REST API that keeps business logic out of the UI. One language across the project, so validation and calculations are written once and shared. |
| Database | SQLite (`better-sqlite3`) | Persistent storage with zero setup: the reviewer runs it with `npm install`. `CHECK` constraints are a last guard against bad data. |
| Phone app | Capacitor 8 + `@capacitor-community/sqlite` | The Android app is the same React code in a native shell, storing data in SQLite on the phone, so it works offline. |
| Tests | Vitest | Fast, works with TypeScript as-is. |

If this needed multiple users, I'd move from SQLite to PostgreSQL and add accounts. All SQL is in one file (`shared/core/repositories.ts`), so the change would stay in one place.

## 🚀 How to Run

### Prerequisites

- **Node.js 22.22 or newer** and npm (React Router 8 needs Node 22.22+; built and tested on 22.22.3).

### Backend and frontend together

The project is one npm workspace (`client`, `server`, `shared`), so a single install covers both:

```bash
npm install      # installs client, server and shared
npm run dev      # API on http://localhost:3001, web app on http://localhost:5173
```

Open **http://localhost:5173**. The database file is created automatically at `server/data/expenses.db` on first run. The first screen asks for your name and monthly salary.

| Command | What it does |
|---|---|
| `npm run dev` | Starts the API and the Vite dev server together |
| `npm test` | Runs all 112 automated tests |
| `npm run typecheck` | Type-checks every package |
| `npm run build && npm start` | Builds the React app; Express then serves it and the API on http://localhost:3001 |

Optional environment variables: `PORT` (default `3001`), `DB_PATH` (default `server/data/expenses.db`) and `HOST` (default `127.0.0.1`).

### Android app (optional)

It needs Android Studio (which brings the Android SDK and JDK):

```bash
npm run android:sync -w client   # build the web app and copy it into client/android
npm run android:open -w client   # open in Android Studio, then press Run
```

To build an APK: **Build > Build App Bundle(s) / APK(s) > Build APK(s)** in Android Studio, or `./gradlew assembleDebug` in `client/android`. The phone app doesn't talk to the Express server. It runs the same service code (`shared/core/`) on a SQLite database on the phone.

## 📁 Project Structure

```
shared/                  → business rules, used by the browser, the server and the phone app
  expenses.ts              validation, summary (totals, per category, top category), duplicate check
  budget.ts                spent / remaining / % used, near or over budget
  split.ts                 salary split into buckets, EMIs blocked, unused EMI money moved
  loans.ts                 EMI validation, monthly amount, progress
  trends.ts, ranges.ts     period comparisons, the Home date range
  money.ts, dates.ts       paise ↔ "₹1,234.50", calendar-date checks
  core/
    service.ts             one function per API action: checks input, applies the rules
    repositories.ts        all SQL lives here
    schema.ts              database migrations
server/src/
  app.ts                 → API endpoints: each route calls the service
  db.ts                  → SQLite connection
client/src/
  pages/                 → Home, Plan, Settings, onboarding, expense form, EMI form
  components/            → budget card, summary slides, charts, filters, list, dialogs
  api.ts                 → the only place that loads data: HTTP in a browser, the on-phone service in the app
  native/                → the phone's SQLite database
client/android/          → the Android project (Capacitor)
```

React components only display data and collect input, `shared/` decides what is valid and how totals are computed, and `repositories.ts` is the only code that writes SQL.

## 🔌 API Endpoints

All amounts are **integers in paise** (₹250.50 is `25050`); dates are `"YYYY-MM-DD"`. Invalid input returns `400` with `{ error, fields: { title: "..." } }`.

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/expenses` | List expenses, newest first, with a summary of exactly those (supports `?category=&search=&from=&to=`) |
| GET | `/api/expenses/:id` | One expense |
| POST | `/api/expenses` | Add an expense (`201`) |
| PUT | `/api/expenses/:id` | Update an expense in place (`404` if it no longer exists) |
| DELETE | `/api/expenses/:id` | Delete an expense (`204`) |
| GET | `/api/overview?month=YYYY-MM` | That month's spending, budget status, salary split with EMIs blocked, spending per bucket, and savings (salary − spending − EMIs) |
| GET / PUT | `/api/settings` | Name, monthly budget, salary, split percentages, where unused EMI money goes |
| GET / POST | `/api/loans?month=YYYY-MM` | List EMIs with their progress / add one |
| GET / PUT / DELETE | `/api/loans/:id` | One EMI / edit it / delete it |
| DELETE | `/api/data` | Delete every expense, EMI and setting |

The database has three tables: `expenses`, `emis` and `settings`. It stores money in rupees (`250.5`) so it reads naturally in a database viewer; the code converts to exact paise when reading.

## ✅ Features Completed

- Add, view, edit and delete expenses (delete asks for confirmation)
- Sorted by date, most recent first
- 6 predefined categories: Food, Travel, Shopping, Bills, Entertainment, Others
- Summary: total spent, number of expenses, per-category totals, top category (ties show every tied category)
- Search by title, filter by category, and a page-wide date range (This month, Last month, Last 3 or 6 months, This year, All time, custom dates)
- Monthly budget with spent / remaining, a warning from 80% used, and an over-budget warning; the same card shows how much of the salary is saved that month
- Validation on both frontend and backend, with a message under each invalid field
- Responsive on desktop and mobile
- Data persists across restarts (SQLite)
- Extras:
  - **Salary split:** salary divided into Essentials, Guilt-free spending, EMI, Short-term goals and Long-term investing (55/5/10/15/15 by default, editable). Each category counts in a bucket, and you can pick another for a single expense.
  - **EMIs:** price, optional down payment, tenure and monthly EMI. The EMI is blocked in the EMI bucket every month until it ends; unused EMI money goes to the bucket you pick.
  - **Charts:** category donut, monthly trend with the budget line, and a category comparison against the previous 1, 3, 6 or 12 months
  - **Saved this month** on Home's budget card: what's left of your salary after spending and EMIs (e.g. "Saved so far this month ₹18,750 · ₹20,000 salary − ₹0 spent − ₹1,250 EMIs"). It follows the card's month, so a past month shows "Saved in November".
  - Suggested budget (Essentials + Guilt-free) when you haven't set one
  - Duplicate warning before saving the same expense twice
  - Light and dark mode
  - Android app from the same code (Capacitor)
  - 112 automated tests and 36 documented manual test scenarios

## 🧮 Handling the Business Rules

| Rule | How it's handled |
|---|---|
| Amount > 0 | Money fields accept only digits and one decimal point. `validateExpense` checks the amount in the browser and the API (`400` with a field message), and the database has `CHECK (amount > 0)`. Amounts over ₹1 crore get their own message. |
| Title not empty/spaces | Trimmed before validation; the database also has `CHECK (length(trim(title)) > 0)`. |
| Invalid dates | Checked as a real calendar date on the backend: `2026-02-30` and `2026-13-01` are rejected, as are future dates and dates before 2000. |
| No duplicate on edit | Edit is `PUT /api/expenses/:id`, which runs `UPDATE … WHERE id = ?`, never `INSERT`. It returns `404` if the expense was deleted meanwhile. |
| Delete updates summary | Totals are never stored. They're recalculated from the database on every request, and the page reloads the summary, list and budget after every change. |
| Empty state | "No expenses yet" with an "Add your first expense" button. There are separate messages for no matches, no expenses in the date range, and no EMIs. |
| Decimal accuracy | All maths is done in integer paise (₹12.50 → `1250`), never floating-point rupees, so ₹0.10 + ₹0.20 is exactly ₹0.30. The database stores rupees with two decimals and the code rounds back to exact paise when reading. |
| Budget can't exceed salary | A budget above the salary is refused (browser and server), and so is lowering the salary below the budget. |

## 🧪 Problem-Solving Scenario Results

Monthly budget ₹5,000. Run in the browser on a fresh database on 13 Dec 2026. The expenses were added, edited and deleted through the app's own forms, and the totals were checked against the API. The same steps are TESTING.md tests 10, 11, 13 and 14.

**Starting expenses**

| Expense | Category | Amount |
|---|---|---|
| Lunch | Food | ₹250 |
| Bus Pass | Travel | ₹800 |
| Movie | Entertainment | ₹350 |
| Groceries | Food | ₹1,200 |
| Internet | Bills | ₹700 |

**Results after each action**

| Step | Total spending | Remaining budget | Spending by category | Highest category |
|---|---|---|---|---|
| Initial 5 expenses | ₹3,300 | ₹1,700 | Food ₹1,450 · Travel ₹800 · Bills ₹700 · Entertainment ₹350 | Food (₹1,450) |
| Scenario 1: Lunch ₹250 → ₹300 | ₹3,350 | ₹1,650 | Food ₹1,500 · Travel ₹800 · Bills ₹700 · Entertainment ₹350 | Food (₹1,500) |
| Scenario 2: Delete Movie | ₹3,000 | ₹2,000 | Food ₹1,500 · Travel ₹800 · Bills ₹700 | Food (₹1,500) |
| Scenario 3: Add "Laptop repair" ₹3,000 (Others) | ₹6,000 | −₹1,000: "₹1,000 over budget this month" in red, plus the warning "You've spent ₹1,000 more than your monthly budget." | Others ₹3,000 · Food ₹1,500 · Travel ₹800 · Bills ₹700 | Others (₹3,000) |

**What to notice**
- **Scenario 1:** editing updates the existing expense. There are still 5 expenses, not a new sixth one.
- **Scenario 2:** Entertainment disappears from the breakdown once its only expense is deleted.
- **Scenario 3:** the expense is still saved even though it goes over the budget. The app warns instead of blocking it: the progress bar turns red and the highest category switches to Others.

**Screenshots**

| Initial 5 expenses | Scenario 1: Lunch edited to ₹300 |
|---|---|
| ![Initial 5 expenses: ₹3,300 spent, ₹1,700 left](docs/screenshots/scenario-start.jpg) | ![After editing Lunch: ₹3,350 spent, ₹1,650 left](docs/screenshots/scenario-1-edit-lunch.jpg) |
| **Scenario 2: Movie deleted** | **Scenario 3: ₹3,000 expense, over budget** |
| ![After deleting Movie: ₹3,000 spent, ₹2,000 left](docs/screenshots/scenario-2-delete-movie.jpg) | ![Over budget: ₹6,000 spent, ₹1,000 over](docs/screenshots/scenario-3-over-budget.jpg) |

## 📌 Assumptions

- Single user, no login: a personal tracker on your own machine, so the server only listens on `localhost`.
- Currency is INR, at most 2 decimal places, from ₹0.01 to ₹1 crore.
- The budget is one amount for every month. Spent and remaining count only expenses dated in that calendar month (the current month, or the month the chosen date range falls in).
- Future dates are not allowed, because the tracker records money already spent. The server allows one extra day so a user in a time zone ahead of the server isn't blocked.
- Scenario 3's ₹3,000 expense was assumed to be "Others" (a laptop repair), since the category wasn't specified.
- The summary shows the expenses in the chosen date range (This month by default), narrowed by any search or category; its heading says which.
- On a tie for the top category, all tied categories are shown.
- The budget comes out of the salary, so it can't be higher than the salary when one is set. Without a budget of your own, the suggested one (Essentials + Guilt-free) is used.
- EMIs aren't expenses: they're blocked in the EMI bucket each month and aren't counted against the spending budget.

## 🧠 Independent Thinking Questions

**1. What assumptions did you make?**

The main one is that this is a personal, single-user tracker for a student or a fresher on a fixed monthly salary, so I kept it on one machine with no login and built the budget around the salary. The full list, including how I read the parts of the brief that were open to interpretation, is in the [Assumptions](#-assumptions) section above.

**2. How would you handle a user entering the same expense twice?**
Two identical expenses can be legitimate (two coffees in one day), so I don't block them. Instead, I show a warning if an expense with the same title (ignoring case and extra spaces), amount, category and date already exists, and let the user confirm: *"You already have 'Lunch' for ₹300 on 13 Dec 2026. Is this a second, separate expense?"*. The Save button is also disabled while a request is in progress, so a double-click can't create two records.

**3. What should happen when the budget is reduced below the amount already spent?**
The change should be allowed (it's the user's choice), but the app immediately shows the over-budget warning and "₹X over budget" in red, so the user clearly sees the impact. It doesn't silently reject the change or delete any expenses. Remaining is always `budget − spent` and may go negative, so this case and overspending follow one rule (`budgetStatus` in `shared/budget.ts`).

**4. What would you improve with two more days?**
- User accounts with login
- Budgets per category (e.g. ₹2,000 for Food), with category-level warnings
- Recurring expenses (rent, subscriptions), blocked in their bucket the way EMIs are
- Remembering the chosen date range, and a month-by-month history page
- Browser end-to-end tests (Playwright) for the main flows
- Building and testing the Android APK on a real phone
- Deployment
- Enhancing the logic behind emi
- Tracking of credit card payments 

**5. Most challenging part and how you resolved it?**

The most challenging part was managing my time: there were a lot of features to build in 48 hours, and it was easy to keep adding more instead of finishing the basics.
I solved this by building the core first (adding, editing and deleting expenses, the summary and the budget) and testing it before adding extras like EMIs and charts.
Keeping the money calculations exact was also tricky, so I stored all amounts in paise to avoid rounding errors.
Testing each feature as I finished it helped me catch bugs early instead of at the last minute.

## 🧪 Testing

See [TESTING.md](TESTING.md) for 36 documented test scenarios (Scenario | Input | Expected | Actual | Pass/Fail), the bugs found while testing and how they were fixed, and the automated tests.

```bash
npm test    # 76 tests for the business rules + 36 for the API and the phone database
```

## ⚠️ Known Issues / Limitations

- Single user only, no authentication. Anyone who can reach the server can see the data, which is why it only listens on localhost by default.
- **The Android app hasn't been built into an APK or run on a phone yet.** This laptop doesn't have Android Studio, which the build needs. Its data layer is tested through a stand-in for the SQLite plugin. Next step: install Android Studio, run the two commands under [Android app](#android-app-optional), build the APK and go through the device checklist in TESTING.md.
- The phone app keeps its own data; there's no sync with the website.
- The expense list isn't paginated, which is fine for months of personal expenses but not for years.
- The date range goes back to This month on every visit, and the greeting always names the current month.
- The duplicate check needs an exact match (same day, amount and category).

## 🤖 Use of AI Tools

I used Claude Code to write most of the code in this repository, working from my Salary Split app's ideas (money in paise, the salary split) and the requirements in the brief. I used it for:

- Planning the project structure and API design
- Writing the React pages, the Express API, the SQLite layer and the shared business rules
- Writing the automated tests, and suggesting edge cases to test
- The Capacitor Android setup

I decided the features and the design, and reviewed every change in the running app before keeping it. Things I asked to change after reviewing them:

- **Storage:** changed the database to store amounts in rupees (the app still calculates in paise) and renamed the `loans` table to `emis` so it matches what the app calls them.
- **Date range:** replaced the per-list date filter with one date range picker at the top right of Home that controls the whole page.
- **Charts:** simplified the category donut, the Trend chart and the Compare view after finding the first versions hard to read.
- **Saved this month:** first added on Plan, then moved into Home's budget card, where it makes more sense next to the budget.
- **Layout:** reorganised the Plan page so the EMIs and Monthly budget cards line up.
- **Testing:** went through the scenarios in TESTING.md myself and re-ran the brief's ₹5,000 scenario on a fresh database.

I wrote the answers to the independent thinking questions myself. I ran the automated tests after every change, and I understand and can explain all the code in this repository.
