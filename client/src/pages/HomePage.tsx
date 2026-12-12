import { monthOf, today } from '@salary-split/shared/dates';
import type { Expense } from '@salary-split/shared/expenses';
import { formatMoney } from '@salary-split/shared/money';
import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';

import { api, ApiError } from '../api';
import { BudgetCard } from '../components/BudgetCard';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EMPTY_FILTERS, ExpenseFilters, type FilterValues } from '../components/ExpenseFilters';
import { ExpenseList } from '../components/ExpenseList';
import { SummaryCard } from '../components/SummaryCard';
import { EmptyState, ErrorMessage, Toast } from '../components/Feedback';
import { useDebounced } from '../hooks/useDebounced';
import { useResource } from '../hooks/useResource';
import { useSettings } from '../settings';

function greetingFor(hour: number) {
  if (hour < 5) return 'Working late';
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

/** Home: a greeting, this month's budget, a summary, and every expense with search and filters. */
export function HomePage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { settings } = useSettings();
  const month = monthOf(today());
  const now = new Date();

  const [filters, setFilters] = useState<FilterValues>(EMPTY_FILTERS);
  const search = useDebounced(filters.search.trim(), 250);
  const dateError =
    filters.from && filters.to && filters.from > filters.to
      ? 'The end date must be on or after the start date.'
      : undefined;
  const active = { search, category: filters.category, from: filters.from, to: dateError ? '' : filters.to };
  const filtering = Object.values(active).some(Boolean);

  const overview = useResource(() => api.getOverview(month), month);
  const list = useResource(
    () =>
      api.listExpenses({
        search: active.search || undefined,
        category: (active.category || undefined) as Expense['category'] | undefined,
        from: active.from || undefined,
        to: active.to || undefined,
      }),
    JSON.stringify(active),
  );
  // Whether there are any expenses at all, to tell "none yet" from "none match".
  const all = useResource(() => api.listExpenses(), 'all');

  // "Expense added" etc., passed along by the form pages.
  const [notice, setNotice] = useState<string | null>((location.state as { notice?: string } | null)?.notice ?? null);
  const clearNotice = useCallback(() => setNotice(null), []);
  useEffect(() => {
    if (location.state) navigate('.', { replace: true, state: null });
  }, [location.state, navigate]);

  const [pendingDelete, setPendingDelete] = useState<Expense | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await api.deleteExpense(pendingDelete.id);
      setNotice('Expense deleted.');
    } catch (e) {
      setDeleteError(e instanceof ApiError ? e.message : 'Could not delete the expense. Please try again.');
    }
    setDeleting(false);
    setPendingDelete(null);
    overview.reload();
    list.reload();
    all.reload();
  };

  // The trend and comparison choose their own months, so only the search and category apply to them.
  const periodExpenses = (all.data?.expenses ?? []).filter(
    (e) =>
      (!active.category || e.category === active.category) &&
      (!active.search || e.title.toLowerCase().includes(active.search.toLowerCase())),
  );

  const name = settings?.name.trim();
  const hasAny = (all.data?.expenses.length ?? 0) > 0;

  return (
    <main className="page wide">
      {notice && <Toast message={notice} onDone={clearNotice} />}

      <header className="greeting">
        <h1 className="large-title">Hi {name || 'there'}</h1>
        <p className="secondary">
          {greetingFor(now.getHours())}! Here&apos;s how {now.toLocaleDateString(undefined, { month: 'long' })} is
          going.
        </p>
      </header>

      <div className="home-top">
        {overview.error ? (
          <ErrorMessage message={overview.error} onRetry={overview.reload} />
        ) : (
          overview.data && (
            <BudgetCard
              month={month}
              budget={overview.data.budget}
              suggested={overview.data.budgetIsSuggested}
              emis={{ due: overview.data.allocation.emiDue, shortfall: overview.data.allocation.shortfall }}
            />
          )
        )}

        {list.data && (
          <SummaryCard
            summary={list.data.summary}
            filtering={filtering}
            periodExpenses={periodExpenses}
            periodFiltering={!!(active.search || active.category)}
            dateFiltering={!!(active.from || active.to)}
            budget={overview.data?.budget.budget ?? 0}
            month={month}
          />
        )}
      </div>

      <section className="stack-lg" aria-labelledby="expenses-heading">
        <div className="list-heading">
          <h2 id="expenses-heading" className="title2">
            Expenses
          </h2>
          {(filtering || filters.search) && (
            <button type="button" className="text-btn" onClick={() => setFilters(EMPTY_FILTERS)}>
              Clear filters
            </button>
          )}
        </div>

        {hasAny && <ExpenseFilters values={filters} onChange={setFilters} dateError={dateError} />}
        {deleteError && <ErrorMessage message={deleteError} />}
        {list.error && <ErrorMessage message={list.error} onRetry={list.reload} />}

        {all.data && !hasAny ? (
          <EmptyState title="No expenses yet">
            <p className="secondary">
              Add your first expense and it will show up here, newest first, with a summary above.
            </p>
            <Link to="/expenses/new" className="btn btn-primary">
              Add your first expense
            </Link>
          </EmptyState>
        ) : list.data && list.data.expenses.length === 0 ? (
          <EmptyState title="No matching expenses">
            <p className="secondary">Nothing matches these filters. Try another search, category or date range.</p>
            <button type="button" className="btn btn-secondary" onClick={() => setFilters(EMPTY_FILTERS)}>
              Clear filters
            </button>
          </EmptyState>
        ) : (
          list.data && <ExpenseList expenses={list.data.expenses} onDelete={setPendingDelete} />
        )}
      </section>

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Delete this expense?"
        message={
          pendingDelete
            ? `"${pendingDelete.title}" (${formatMoney(pendingDelete.amount)}) will be removed for good.`
            : ''
        }
        confirmLabel="Delete"
        busy={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </main>
  );
}
