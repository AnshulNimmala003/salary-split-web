# Testing

Testing was done in two ways:

1. **Automated tests** (88 tests, run with `npm test`):
   - `shared/__tests__/` has 60 unit tests for the business rules: validation, totals, top category, budget status, salary split and EMI blocking, EMIs, period comparisons, settings, dates and money formatting.
   - `server/src/app.test.ts` has 28 API tests. They run against a real Express server and an in-memory SQLite database. They include one that closes and reopens a database file to prove data persists, and one that upgrades an older database.
2. **Manual tests in the browser** (Chrome), listed below. Tests 1–13 and 15 were run on 11 Dec 2026 on the previous design (separate Expenses and Budget pages); some message wording has changed since. Tests 23–31 were run on 13 Dec 2026 on the current 3-page design.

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
| 10 | Invalid date range | Date range menu → Custom: From 10 Dec 2026, To 1 Dec 2026 | Error message; the range is not applied | "The end date must be on or after the start date." and Apply dates is disabled | ✅ Pass |
| 11 | Same expense entered twice | Add ` lunch ` ₹300.00 Food dated today (Lunch ₹300 already exists) | Warns before saving and lets the user choose | "You already have "Lunch" for ₹300 on 11 Dec 2026. Is this a second, separate expense?" with **Yes, save it anyway** | ✅ Pass |
| 12 | Salary split | Salary ₹20,000 with the default 55/5/10/15/15 split | Essentials ₹11,000, Guilt-free ₹1,000, EMI ₹2,000, Short-term ₹3,000, Long-term ₹3,000; Food+Travel+Bills counted against Essentials | Matches; Essentials shows ₹2,950 spent (₹250+₹800+₹1,200+₹700) | ✅ Pass |
| 13 | Data survives a restart | Stop the server, start it again on the same database file | Expenses and budget are still there | After restart: 5 expenses totalling ₹6,000, budget ₹5,000, salary ₹20,000, all unchanged. (Also covered by an automated test.) | ✅ Pass |
| 15 | Budget higher than salary is refused | Salary ₹20,000; budget ₹30,000, then **Save** | Not saved; a message under the field | "The budget can't be more than your monthly salary (₹20,000)." Nothing saved. Lowering the salary below a saved budget is refused the same way (automated test) | ✅ Pass |
| 23 | Spaces-only title, no amount | New expense: title `"   "`, empty amount, **Add expense** | Not saved; a message under each field | "Enter a title." and "Enter an amount."; nothing saved | ✅ Pass |
| 24 | Bucket follows the category | New expense: pick Food, then Entertainment | The form says which bucket it counts in | "Food is counted in your Essentials bucket", then "Entertainment is counted in your Guilt-free spending bucket" | ✅ Pass |
| 25 | Going over budget, with decimals | Budget ₹15,000, ₹10,000 spent; add "Concert tickets" ₹5,500.75 | ₹500.75 over budget, in red, with a warning | "₹500.75 over budget this month", "₹15,500.75 spent of ₹15,000", "You've spent ₹500.75 more than your monthly budget." | ✅ Pass |
| 26 | Delete updates the budget and summary | Delete "Concert tickets", confirm | Asks first; totals go back | Dialog "Delete this expense?"; after Delete: ₹5,000 left, ₹10,000 spent, toast "Expense deleted." | ✅ Pass |
| 27 | Search follows into the summary | Search `emi` | Only matching expenses; summary says "Matching your filters" | 2 expenses, ₹6,500, Shopping 100% | ✅ Pass |
| 28 | EMI blocked in the EMI bucket | Salary ₹20,000 (EMI share ₹2,000), existing ₹1,500/month EMI; add Phone ₹12,000 over 12 months | Preview ₹1,000 a month; EMI bucket ₹2,500 and the extra ₹500 taken from the other buckets | Preview "₹1,000 a month … last EMI in November 2027"; EMI ₹2,500 "Blocked for 2 EMIs"; "Your EMIs need ₹500 more, so it is taken from the other buckets."; buckets add up to ₹20,000 | ✅ Pass |
| 29 | Name and percentages in Settings | Save name "Anshul"; set Essentials to 60% | Greeting updates; a total over 100% can't be saved | Home shows "Hi Anshul"; "Total: 105% (5% too much)" in red, Save disabled | ✅ Pass (after a fix, see below) |
| 30 | Pick another bucket | New expense "Goa trip" ₹800, Travel; **Change** → Short-term goals; save, then edit it | Saved in Short-term goals; the edit form remembers the choice; Plan counts it there, not in Essentials | Note "Counted in your Short-term goals bucket, as you chose."; edit form reopened with Short-term goals selected; Plan: Short-term goals "₹800 used", Essentials unchanged. (Test expense deleted afterwards.) | ✅ Pass |
| 31 | Summary slides and periods | Temporary expenses in Mar, Sep, Oct, Nov (₹20,000) and Dec (₹10,000), budget ₹15,000; open each slide, switch 1M / 1Y / 3M, hover a bar, swipe sideways | Each slide shows the right figures; the card fits the slide on screen | Categories donut totals ₹57,000; 1M "₹10,000 less than last month (−50%)" with November red (over budget); 1Y average ₹4,750 a month; hovering Oct shows "Oct 2026 ₹15,000"; Compare 3M "₹42,000 more than the 3 months before" (₹45,000 vs ₹3,000); a sideways scroll snaps to the next slide and the tabs follow. (Temporary expenses deleted afterwards.) | ✅ Pass |
| 32 | Monthly EMI entered by the user | New EMI: Phone, ₹60,000, 12 months; enter ₹5,300, then ₹4,000 | ₹5,300: that amount and the extra paid; ₹4,000: refused | "₹5,300 a month … You'll pay ₹63,600 in all, ₹3,600 more than the price."; "12 EMIs of this amount don't cover the price." with focus on the field (not saved) | ✅ Pass |
| 33 | Category chips | Open New expense | Each chip's text sits inside its pill with even padding | Fixed: a general `.form-field label` rule had removed the chip padding | ✅ Pass (after a fix, see below) |
| 34 | Down payment, EMI required | New EMI: phone, ₹60,000, 12 months, EMI ₹2,000; then down payment ₹36,000 | Without a down payment, ₹2,000 is refused; with it, accepted | "12 EMIs of ₹2,000 come to ₹24,000, less than the ₹60,000 left to pay…"; then "₹2,000 a month … ₹36,000 down, so the EMIs pay off ₹24,000. You'll pay ₹60,000 in all." (not saved) | ✅ Pass |
| 35 | EMIs on Home | Salary ₹20,000 (EMI share ₹2,000), budget ₹13,000; a ₹1/month EMI exists; add a temporary ₹2,000/month EMI | The budget card shows the month's EMIs without counting them as spending | "₹2,001 in EMIs this month. That's ₹1 more than your salary's EMI share, so the rest comes from your other buckets."; "₹500 spent of ₹13,000" unchanged. (Temporary EMI deleted afterwards.) | ✅ Pass |
| 36 | Desktop layout | Open Home and Plan in a wide browser window (about 1,470px) | Pages use the width instead of a phone-width column; phones unchanged | Home: budget card beside a wider summary dashboard (2 : 3), then expenses full width with search and dates on one row and the category chips below; Plan: one Salary split card with the donut centred beside its buckets, then EMIs and Unused EMI money beside the monthly budget, then spending categories full width in two columns; Settings: name and salary beside the split percentages, with Your data (Clear all data) full width below; header aligned to the same width. Below 1024px: one column as before | ✅ Pass |
| 37 | Light/dark switch | Device in dark mode; click the sun button, open Plan, then clear the saved choice | Switches at once, stays after a page load, then follows the device again | Header button "Switch to light mode" turned the whole app light, with the icon changing to a moon; Plan loaded in light mode; after removing the saved choice the app followed the device (dark) again | ✅ Pass |
| 38 | Amounts in rupees in the database | Upgrade the running database to version 7; open it in DB Browser | Money columns read in rupees; the app shows the same amounts; old EMI table gone | `settings.salary` = 20000.0 (was 2000000); API still returns 2000000 paise and the app shows ₹20,000; tables are only expenses, loans, settings (+ sqlite_sequence) | ✅ Pass |
| 39 | EMIs table named as in the app | Upgrade the running database to version 8 | `loans` becomes `emis`, data kept; EMIs still load | Tables: expenses, emis, settings (+ sqlite_sequence); `GET /api/loans` still answers | ✅ Pass |
| 40 | Page-wide date range (top right of Home) | This month → Last month → This year → Custom 1–30 Sep 2026 | Summary, list and budget card follow the range; Trend/Compare end at its last month | Nov: ₹14,513.72, 20 expenses, budget card "over budget that month"; This year: ₹1,64,529.42, 230; Sep: budget card for Sep, Trend "spent in Sept 2026, less than the month before" | ✅ Pass |
| 41 | Simpler summary charts | Categories, Trend 6M, Compare 1M with the sample data | Bigger donut fills the card; trend bars show their amounts; compare is one table row per category | Donut 280px; bars labelled ₹11k…₹9.9k with "Budget ₹12k" on the line, Aug/Oct/Nov red; table Last month / This month / Change, e.g. Travel ▲224%, Food ▼69% | ✅ Pass |

### Bugs found while testing, and fixed

- **Invalid date range still listed every expense.** The error message appeared, but the list underneath showed all expenses under "All expenses", which was misleading. The list is now replaced by a "Check the date range" message until the range is valid.
- **An invalid field lost its red border while focused.** The focus style overrode the error style. The error style now wins.
- **A budget above ₹1 crore said "Enter an amount greater than zero."** The server used one message for every invalid amount. It now says "The amount can't be more than ₹1,00,00,000.", and the browser checks the limit before sending.
- **Money fields accepted letters.** They now accept only digits and one decimal point (up to two decimals).
- **An EMI expense could never fill the EMI bucket.** Buckets came only from the category, and no category maps to EMI, so shoes bought on EMI counted as Guilt-free. Each expense now stores the bucket that paid for it (default: the category's), with a database migration that fills it in for existing expenses.
- **The monthly average showed paise** (₹816.67). It is now rounded to whole rupees.
- **The percentage preview showed the wrong rupees while the total wasn't 100%.** The rounding remainder went into Essentials, which made it ₹11,000 at 60%. It now shows each bucket's plain share until the total is valid.
- **Category chip text ran into the pill's edge.** The form's label style removed the chips' padding. The chips now have their own padding.
- **On wide screens the header stayed 640px wide.** Its wide-screen rule came before the base rule in the stylesheet, so the base rule won. It now comes after.
- **Money fields showed a second focus ring inside the box.** Two malformed CSS selectors re-applied the focus outline to every input. They now apply only to their own controls.
- **`/expenses/abc/edit` showed an empty "new expense" form**, so saving would have created a new record. A non-numeric id now shows "Expense not found".

### Still to check on an Android phone

The phone app's data layer is covered by automated tests: the same service runs on a stand-in for
the Capacitor SQLite plugin, with the ₹5,000 scenario, EMI blocking, form errors and clear-all in
one transaction. These checks need a real device:

- [ ] First launch shows onboarding; data is still there after closing and reopening the app
- [ ] Turn on airplane mode: adding, editing and deleting still work
- [ ] The header isn't hidden under the status bar, and the bottom tabs sit above the gesture bar
- [ ] The back button moves between pages instead of closing the app
- [ ] A form error (e.g. amount 0) appears under the field, as on the website
- [ ] Settings > Clear all data empties everything

## Automated tests

```bash
npm test
```

```
shared:  Tests 67 passed (67)
server:  Tests 35 passed (35)   (30 API tests + 5 for the phone database)
```

They cover, among others:

- the brief's ₹5,000 scenario, step by step, both as pure logic and through the real API;
- decimal accuracy (₹0.10 + ₹0.20 = exactly ₹0.30);
- the validation rules: zero and negative amounts, spaces-only titles, impossible dates (`2026-02-30`), future dates;
- editing in place (no duplicate rows), deleting twice (404), newest-first ordering;
- `%` and `_` in a search being treated as plain text;
- EMIs: monthly amount and last instalment, blocking in the EMI bucket, unused share to the chosen bucket, extra taken from the other buckets;
- invalid settings, clearing all data, upgrading an older database, and data persisting after the database is reopened.
