import { mdiDownload, mdiPlus } from '@mdi/js';
import { isCategoryId } from '@salary-split/shared/categories';
import { formatMoney } from '@salary-split/shared/money';
import { addMonths, monthOf, today } from '@salary-split/shared/dates';
import type { Expense } from '@salary-split/shared/expenses';
import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';

import { api, ApiError, type ExpenseFilters as ApiFilters } from '../api';
import { BudgetCard } from '../components/BudgetCard';
import { TrendChart, type TrendRange } from '../components/TrendChart';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EmptyState, ErrorMessage, Toast } from '../components/Feedback';
import { EMPTY_FILTERS, ExpenseFilters, type FilterValues } from '../components/ExpenseFilters';
import { ExpenseList } from '../components/ExpenseList';
import { Icon } from '../components/Icon';
import { SummaryPanel } from '../components/SummaryPanel';
import { useDebounced } from '../hooks/useDebounced';
import { useResource } from '../hooks/useResource';
import { downloadCsv } from '../lib/csv';

/** The home page: this month's budget, the summary, filters and the list of expenses. */
export function ExpensesPage() {
  const navigate = useNavigate();
  const location = useLocation();
  // Filters live in the URL, so a filtered view survives a reload and can be bookmarked.
  const [params, setParams] = useSearchParams();
  const filters: FilterValues = {
    search: params.get('search') ?? '',
    category: params.get('category') ?? '',
    from: params.get('from') ?? '',
    to: params.get('to') ?? '',
    sort: params.get('sort') ?? 'date',
  };
  const setFilters = (next: FilterValues) => {
    const entries = Object.entries(next).filter(([key, value]) => value && value !== EMPTY_FILTERS[key as keyof FilterValues]);
    setParams(new URLSearchParams(entries), { replace: true });
  };

  const search = useDebounced(filters.search.trim());
  const dateError = filters.from && filters.to && filters.from > filters.to ? 'The end date must be on or after the start date.' : undefined;
  const apiFilters: ApiFilters = {
    search: search || undefined,
    category: isCategoryId(filters.category) ? filters.category : undefined,
    from: dateError ? undefined : filters.from || undefined,
    to: dateError ? undefined : filters.to || undefined,
    sort: filters.sort === 'amount' ? 'amount' : undefined,
  };
  const filtered = !!(apiFilters.search || apiFilters.category || apiFilters.from || apiFilters.to);

  const currentMonth = monthOf(today());
  const [month, setMonth] = useState(currentMonth);

  const list = useResource(() => api.listExpenses(apiFilters), JSON.stringify(apiFilters));
  const overview = useResource(() => api.getOverview(month), month);
  // The chart always shows the six months up to today, so it doesn't shift when another month is picked.
  const [range, setRange] = useState<TrendRange>('6');
  const recent = useResource(() => api.getOverview(currentMonth, Number(range)), `${currentMonth}:${range}`);

  // "Expense added" etc., passed along by the form page.
  const [notice, setNotice] = useState<string | null>((location.state as { notice?: string } | null)?.notice ?? null);
  const clearNotice = useCallback(() => setNotice(null), []);
  useEffect(() => {
    // Forget the notice in the browser history, so reloading the page doesn't show it again.
    if (location.state) navigate({ search: location.search }, { replace: true, state: null });
  }, [location.state, location.search, navigate]);

  const [toDelete, setToDelete] = useState<Expense | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const confirmDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await api.deleteExpense(toDelete.id);
      setNotice(`Deleted “${toDelete.title}”.`);
      setDeleteError(null);
    } catch (e) {
      setDeleteError(e instanceof ApiError ? e.message : 'Could not delete the expense.');
    } finally {
      setDeleting(false);
      setToDelete(null);
      // Refresh the list, summary and budget so they reflect the deletion (or the server's real state).
      list.reload();
      overview.reload();
      recent.reload();
    }
  };

  const expenses = list.data?.expenses ?? [];
  const nothingYet = !filtered && list.data && expenses.length === 0;

  return (
    <main className="page">
      <div className="page-header">
        <h1 className="large-title">Expenses</h1>
        <Link to="/expenses/new" className="btn btn-primary btn-inline">
          <Icon path={mdiPlus} /> Add expense
        </Link>
      </div>

      {notice && <Toast message={notice} onDone={clearNotice} />}
      {deleteError && <ErrorMessage message={deleteError} />}

      {overview.error ? (
        <ErrorMessage message={overview.error} onRetry={overview.reload} />
      ) : (
        <BudgetCard
          month={month}
          budget={overview.data?.budget}
          spent={overview.data?.summary.total ?? 0}
          isCurrentMonth={month >= currentMonth}
          onMonthChange={(by) => setMonth((m) => addMonths(m, by))}
        />
      )}

      {!nothingYet && recent.data && (
        <TrendChart
          trend={recent.data.trend}
          budget={recent.data.budget?.budget ?? null}
          selected={month}
          onSelect={setMonth}
          range={range}
          onRangeChange={setRange}
        />
      )}

      {list.error && <ErrorMessage message={list.error} onRetry={list.reload} />}

      {nothingYet ? (
        <EmptyState title="No expenses yet">
          <p className="secondary">Add your first expense to see where your money goes.</p>
          <button type="button" className="btn btn-primary btn-inline" onClick={() => navigate('/expenses/new')}>
            <Icon path={mdiPlus} /> Add your first expense
          </button>
        </EmptyState>
      ) : (
        list.data && (
          <>
            <SummaryPanel summary={list.data.summary} filtered={filtered} />

            <section className="stack-lg" aria-labelledby="list-heading">
              <div className="list-heading">
                <h2 id="list-heading" className="section-header">
                  {filtered ? 'Matching expenses' : 'All expenses'}
                </h2>
                {expenses.length > 0 && (
                  <button
                    type="button"
                    className="text-btn"
                    onClick={() => downloadCsv(expenses, `expenses-${today()}.csv`)}>
                    <Icon path={mdiDownload} size={16} /> Export CSV
                  </button>
                )}
              </div>
              <ExpenseFilters values={filters} onChange={setFilters} dateError={dateError} />

              {dateError ? (
                <EmptyState title="Check the date range">
                  <p className="secondary">Pick an end date on or after the start date to see expenses.</p>
                </EmptyState>
              ) : expenses.length > 0 ? (
                <ExpenseList expenses={expenses} onDelete={setToDelete} />
              ) : (
                <EmptyState title="No matching expenses">
                  <p className="secondary">Try a different search, category or date range.</p>
                  <button type="button" className="text-btn" onClick={() => setFilters({ ...EMPTY_FILTERS, sort: filters.sort })}>
                    Clear filters
                  </button>
                </EmptyState>
              )}
            </section>
          </>
        )
      )}

      {!list.data && list.loading && <p className="secondary center">Loading…</p>}

      <ConfirmDialog
        open={toDelete !== null}
        title="Delete this expense?"
        message={toDelete ? `“${toDelete.title}” (${formatMoney(toDelete.amount)}) will be removed. This can't be undone.` : ''}
        confirmLabel="Delete"
        busy={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setToDelete(null)}
      />
    </main>
  );
}
