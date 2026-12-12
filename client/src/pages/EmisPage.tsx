import { mdiCheckCircle, mdiDeleteOutline, mdiPencilOutline, mdiPlus } from '@mdi/js';
import { CATEGORIES } from '@salary-split/shared/categories';
import { formatDate, formatMonth, monthOf, today } from '@salary-split/shared/dates';
import { formatMoney } from '@salary-split/shared/money';
import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';

import { api, ApiError, type EmiPlanView } from '../api';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EmptyState, ErrorMessage, Toast } from '../components/Feedback';
import { CategoryIcon, Icon } from '../components/Icon';
import { ProgressBar } from '../components/ProgressBar';
import { useResource } from '../hooks/useResource';

/**
 * Things bought on EMI: how much is paid and left, and a button to record this month's EMI.
 * Recording it adds an expense (the plan's category, paid from the EMI bucket).
 */
export function EmisPage() {
  const month = monthOf(today());
  const emis = useResource(() => api.listEmis(month), month);
  const navigate = useNavigate();
  const location = useLocation();

  const [notice, setNotice] = useState<string | null>((location.state as { notice?: string } | null)?.notice ?? null);
  const clearNotice = useCallback(() => setNotice(null), []);
  useEffect(() => {
    if (location.state) navigate('.', { replace: true, state: null });
  }, [location.state, navigate]);

  const [error, setError] = useState<string | null>(null);
  const [paying, setPaying] = useState<number | null>(null);
  const [toDelete, setToDelete] = useState<EmiPlanView | null>(null);
  const [deleting, setDeleting] = useState(false);

  const pay = async (plan: EmiPlanView) => {
    setPaying(plan.id);
    setError(null);
    try {
      const { expense } = await api.payEmi(plan.id, today());
      setNotice(`Recorded ${formatMoney(expense.amount)} for ${plan.name} as an expense.`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not record the payment.');
    } finally {
      setPaying(null);
      emis.reload();
    }
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await api.deleteEmi(toDelete.id);
      setNotice(`Deleted the ${toDelete.name} plan. Its payments stay in your expenses.`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not delete the plan.');
    } finally {
      setDeleting(false);
      setToDelete(null);
      emis.reload();
    }
  };

  const plans = emis.data?.plans ?? [];
  const active = plans.filter((p) => !p.status.done);

  return (
    <main className="page">
      <div className="page-header">
        <h1 className="large-title">EMIs</h1>
        <Link to="/emis/new" className="btn btn-primary btn-inline">
          <Icon path={mdiPlus} /> Add EMI
        </Link>
      </div>

      {notice && <Toast message={notice} onDone={clearNotice} />}
      {error && <ErrorMessage message={error} />}
      {emis.error && <ErrorMessage message={emis.error} onRetry={emis.reload} />}
      {!emis.data && emis.loading && <p className="secondary center">Loading…</p>}

      {emis.data && plans.length === 0 && (
        <EmptyState title="No EMIs yet">
          <p className="secondary">
            Bought something on instalments? Add it here to track what's paid and what's left, and record each
            month's EMI with one click.
          </p>
          <button type="button" className="btn btn-primary btn-inline" onClick={() => navigate('/emis/new')}>
            <Icon path={mdiPlus} /> Add your first EMI
          </button>
        </EmptyState>
      )}

      {plans.length > 0 && (
        <>
          <div className="stats">
            <div className="stat">
              <span className="footnote secondary">Due each month</span>
              <strong className="stat-value num">{formatMoney(emis.data!.committed)}</strong>
            </div>
            <div className="stat">
              <span className="footnote secondary">Active EMIs</span>
              <strong className="stat-value num">{active.length}</strong>
            </div>
            <div className="stat">
              <span className="footnote secondary">Still to repay</span>
              <strong className="stat-value num">
                {formatMoney(active.reduce((sum, p) => sum + p.status.remainingAmount, 0))}
              </strong>
            </div>
          </div>

          <div className="stack-lg">
            {plans.map((plan) => (
              <EmiCard
                key={plan.id}
                plan={plan}
                month={month}
                paying={paying === plan.id}
                onPay={() => pay(plan)}
                onDelete={() => setToDelete(plan)}
              />
            ))}
          </div>
        </>
      )}

      <ConfirmDialog
        open={toDelete !== null}
        title="Delete this EMI plan?"
        message={
          toDelete
            ? `The ${toDelete.name} plan will be removed. EMIs you've already recorded stay in your expenses. This can't be undone.`
            : ''
        }
        confirmLabel="Delete"
        busy={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setToDelete(null)}
      />
    </main>
  );
}

function EmiCard({
  plan,
  month,
  paying,
  onPay,
  onDelete,
}: {
  plan: EmiPlanView;
  month: string;
  paying: boolean;
  onPay: () => void;
  onDelete: () => void;
}) {
  const { status } = plan;
  const monthName = formatMonth(month).split(' ')[0];

  return (
    <section className="card stack emi-card" aria-label={plan.name}>
      <div className="row emi-head">
        <CategoryIcon category={plan.category} size={36} />
        <div className="flex stack">
          <strong>{plan.name}</strong>
          <span className="footnote secondary">
            {CATEGORIES[plan.category].label} · {formatMoney(plan.monthlyAmount)} a month · {formatMoney(plan.totalAmount)} in
            total
          </span>
        </div>
        <Link to={`/emis/${plan.id}/edit`} className="icon-btn" aria-label={`Edit ${plan.name}`}>
          <Icon path={mdiPencilOutline} />
        </Link>
        <button type="button" className="icon-btn" onClick={onDelete} aria-label={`Delete ${plan.name}`}>
          <Icon path={mdiDeleteOutline} />
        </button>
      </div>

      <ProgressBar
        value={status.paidAmount / plan.totalAmount}
        color={CATEGORIES[plan.category].color}
        height={6}
        label={`${plan.name} repaid`}
      />

      <div className="emi-facts">
        <div>
          <span className="footnote secondary">EMIs paid</span>
          <strong className="num">
            {status.paid} of {status.installments}
          </strong>
        </div>
        <div>
          <span className="footnote secondary">EMIs remaining</span>
          <strong className="num">{status.remaining}</strong>
        </div>
        <div>
          <span className="footnote secondary">Repaid</span>
          <strong className="num">{formatMoney(status.paidAmount)}</strong>
        </div>
        <div>
          <span className="footnote secondary">Left to repay</span>
          <strong className="num">{formatMoney(status.remainingAmount)}</strong>
        </div>
      </div>

      {status.done ? (
        <p className="emi-paid success">
          <Icon path={mdiCheckCircle} />
          <span>Fully paid</span>
        </p>
      ) : plan.paidThisMonth ? (
        <p className="emi-paid success">
          <Icon path={mdiCheckCircle} />
          <span>
            {monthName}'s EMI is recorded
            {plan.lastPaymentDate && <span className="secondary"> · {formatDate(plan.lastPaymentDate)}</span>}
          </span>
        </p>
      ) : (
        <button type="button" className="btn btn-secondary" onClick={onPay} disabled={paying}>
          {paying ? 'Recording…' : `Pay ${formatMoney(status.nextAmount)} for ${monthName}`}
          {status.remaining === 1 && !paying ? ' (last EMI)' : ''}
        </button>
      )}
    </section>
  );
}
