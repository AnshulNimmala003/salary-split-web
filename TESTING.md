# Testing

Testing was done in two ways:

1. **Automated tests** (74 tests, run with `npm test`):
   - `shared/__tests__/` has 47 unit tests for the business rules: validation, totals, top category, budget status, salary split, dates and money formatting.
   - `server/src/app.test.ts` has 27 API tests. They run against a real Express server and an in-memory SQLite database, and include one that closes and reopens a database file to prove data persists.
2. **Manual tests in the browser** (Chrome, desktop and a narrow mobile-width window), listed below. Each result was observed in the running app on 11 Dec 2026.

## Manual test scenarios

| # | Scenario | Input / action | Expected result | Actual result | Status |
|---|----------|----------------|-----------------|---------------|--------|
| 1 | No expenses yet | Open the app with an empty database | A clear message and a button to add the first expense, instead of an empty list | "No expenses yet" message with an "Add your first expense" button | ✅ Pass |
| 2 | Spaces-only title and zero amount are rejected | New expense: title `"   "`, amount `0`, no category, then **Add expense** | Not saved; a message under each invalid field | "Enter a title.", "The amount must be greater than zero.", "Pick a category." shown; nothing saved. (Negative amounts are rejected by the server and covered by automated tests; the form can't type a minus sign, see test 3.) | ✅ Pass |
| 3 | Money fields accept only numbers | Type `-1500000000abc.999` in the budget field; `20k000` in the salary field | Letters and the minus sign are ignored; at most two decimals; a clear message if over the limit | Budget field shows `15000000.99` and, on Save, "The amount can't be more than ₹1,00,00,000."; salary field shows `20000`. Same behaviour in the expense amount field | ✅ Pass |
| 4 | Brief's starting data | Budget ₹5,000; add Lunch ₹250 (Food), Bus Pass ₹800 (Travel), Movie ₹350 (Entertainment), Groceries ₹1,200 (Food), Internet ₹700 (Bills) | Total ₹3,300, remaining ₹1,700, Food ₹1,450 (highest), Travel ₹800, Bills ₹700, Entertainment ₹350 | Exactly these figures; Food shown as top category; 5 expenses. (Lunch was added through the form; the other four through the API, to save time.) | ✅ Pass |
| 5 | Scenario 1: edit lunch ₹250 → ₹300 | Edit Lunch, change amount, **Save changes** | Total ₹3,350, remaining ₹1,650, Food ₹1,500, still 5 expenses (no duplicate) | ₹3,350 spent, ₹1,650 left, Food ₹1,500, count 5 | ✅ Pass |
| 6 | Scenario 2: delete the movie | Click delete on Movie, confirm in the dialog | Asks first; then total ₹3,000, remaining ₹2,000, Entertainment ₹0, 4 expenses | Confirmation dialog shown; after Delete: ₹3,000 spent, ₹2,000 left, Entertainment ₹0, count 4 | ✅ Pass |
| 7 | Scenario 3: exceed the budget | Add "Laptop repair" ₹3,000 (Others) | Total ₹6,000; shows ₹1,000 **over** budget with a warning; Others becomes highest | "₹1,000 over budget" in red, red bar, "You've gone over your monthly budget by ₹1,000.", top category Others | ✅ Pass |
| 8 | Cancel a delete | Click delete on Groceries, press Escape | Dialog closes, nothing deleted | Dialog closed; still 5 expenses | ✅ Pass |
| 9 | Search and category filter | Search `LUN`, category Food | Only Lunch is listed; the summary covers only the match | 1 expense, total ₹300, Food 100% | ✅ Pass |
| 10 | Invalid date range | From 10 Dec 2026, To 1 Dec 2026 | Error message instead of results | "The end date must be on or after the start date." and "Check the date range" message | ✅ Pass (after a fix, see below) |
| 11 | Same expense entered twice | Add ` lunch ` ₹300.00 Food dated today (Lunch ₹300 already exists) | Warns before saving and lets the user choose | "You already have "Lunch" for ₹300 on 11 Dec 2026. Is this a second, separate expense?" with **Yes, save it anyway** | ✅ Pass |
| 12 | Salary split | Salary ₹20,000 with the default 55/5/10/15/15 split | Essentials ₹11,000, Guilt-free ₹1,000, EMI ₹2,000, Short-term ₹3,000, Long-term ₹3,000; Food+Travel+Bills counted against Essentials | Matches; Essentials shows ₹2,950 spent (₹250+₹800+₹1,200+₹700) | ✅ Pass |
| 13 | Data survives a restart | Stop the server, start it again on the same database file | Expenses and budget are still there | After restart: 5 expenses totalling ₹6,000, budget ₹5,000, salary ₹20,000, all unchanged. (Also covered by an automated test.) | ✅ Pass |
| 14 | Dark mode and mobile layout | Toggle the theme; view at phone width (390px) | Readable in both themes; nothing cut off; filters, stats and categories re-flow to two columns | Works; no horizontal scrolling at 390px; the theme choice is remembered after reload | ✅ Pass |
| 15 | Budget higher than salary is refused | Salary ₹20,000; budget ₹30,000, then **Save** | Not saved; a message under the field | "The budget can't be more than your monthly salary (₹20,000)." Nothing saved. Lowering the salary below a saved budget is refused the same way (automated test) | ✅ Pass |
| 16 | Monthly spending chart | Expenses in Aug–Dec, budget ₹5,000; click the Nov bar; switch to dark mode; view at 390px | Six bars (Jul–Dec), months over budget in red, dashed budget line; clicking a month shows it on the budget card without the chart moving | Jul shows –, Aug ₹1.8K … Nov ₹5.5K and Dec ₹6K in red; clicking Nov switched the card to November 2026 (₹500 over); readable in dark mode and at 390px | ✅ Pass |
| 17 | EMI expense fills the EMI bucket | Salary ₹20,000. Edit "shoe emi" ₹1,500: category Shopping, Paid from EMI | The bucket follows the category until changed; after saving, the list says "paid from EMI" and the Budget page shows ₹1,500 spent from EMI, not from Guilt-free or Essentials | Picking Shopping selected Guilt-free automatically; switched to EMI; list shows "Shopping · paid from EMI"; EMI ₹1,500 spent · ₹500 left of ₹2,000; Guilt-free ₹0 | ✅ Pass |
| 18 | Compare and sort months | Click 12M, then Highest; then 3M and By month | 12 bars, tallest first; header compares the month with the previous one and shows the average | 12M showed Jan–Dec; Highest put Dec (₹4.9K) first; header "December 2026 ₹4,900 more than November", "Average ₹817 a month" (whole rupees); 3M/6M work | ✅ Pass |
| 19 | Category pie chart | 4 expenses: Others ₹2,000, Shopping ₹1,500, Bills ₹1,200, Food ₹200; focus the Bills slice; view at 390px | Slices match the list's shares, with gaps between them; total in the middle; focusing a slice shows its figures | Slices 41% / 31% / 24% / 4%; middle shows "Total ₹4,900", then "Bills ₹1,200 24%" with the other slices dimmed; stacks above the list at 390px with no sideways scrolling | ✅ Pass |
| 20 | Add an EMI plan | EMIs → Add EMI: submit empty, then Laptop, Shopping, total ₹60,000, monthly ₹5,000, 4 already paid | Messages for each empty field; a live preview of the plan; after saving, progress on the EMIs page | "Enter what you bought.", "Pick a category.", "Enter the total amount.", "Enter the monthly EMI."; preview "12 EMIs · 8 remaining · ₹40,000 left"; card shows 4 of 12 paid, ₹20,000 repaid | ✅ Pass |
| 21 | Pay this month's EMI | Click **Pay ₹5,000 for December** | Records an expense paid from EMI; counts update; can't pay December twice | Expense "Laptop EMI 5/12 · Shopping · paid from EMI · ₹5,000" added; card shows 5 of 12, 7 remaining, ₹35,000 left, "December's EMI is recorded"; the button is replaced, and the API refuses a second December payment (automated test) | ✅ Pass |
| 22 | EMIs on the Budget page | Salary ₹20,000 (EMI bucket ₹2,000), Laptop plan ₹5,000/month | EMI bucket shows what was spent, and warns that the plans need more than the bucket | "₹6,500 spent · ₹4,500 over" (shoes ₹1,500 + laptop ₹5,000); "Your EMI plans need ₹5,000 a month, ₹3,000 more than this bucket." | ✅ Pass |

### Bugs found while testing, and fixed

- **Invalid date range still listed every expense.** The error message appeared, but the list underneath showed all expenses under "All expenses", which was misleading. The list is now replaced by a "Check the date range" message until the range is valid.
- **An invalid field lost its red border while focused.** The focus style overrode the error style. The error style now wins.
- **A budget above ₹1 crore said "Enter an amount greater than zero."** The server used one message for every invalid amount. It now says "The amount can't be more than ₹1,00,00,000.", and the browser checks the limit before sending.
- **Money fields accepted letters.** They now accept only digits and one decimal point (up to two decimals).
- **An EMI expense could never fill the EMI bucket.** Buckets came only from the category, and no category maps to EMI, so shoes bought on EMI counted as Guilt-free. Each expense now stores the bucket that paid for it (default: the category's), with a database migration that fills it in for existing expenses.
- **The monthly average showed paise** (₹816.67). It is now rounded to whole rupees.
- **`/expenses/abc/edit` showed an empty "new expense" form**, so saving would have created a new record. A non-numeric id now shows "Expense not found".

## Automated tests

```bash
npm test
```

```
shared:  Test Files 4 passed (4)   Tests 47 passed (47)
server:  Test Files 1 passed (1)   Tests 27 passed (27)
```

They cover, among others:

- the brief's ₹5,000 scenario, step by step, both as pure logic and through the real API;
- decimal accuracy (₹0.10 + ₹0.20 = exactly ₹0.30);
- the validation rules: zero and negative amounts, spaces-only titles, impossible dates (`2026-02-30`), future dates;
- editing in place (no duplicate rows), deleting twice (404), newest-first ordering;
- `%` and `_` in a search being treated as plain text;
- invalid settings, and data persisting after the database is reopened.
