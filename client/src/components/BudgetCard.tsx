import { mdiAlertCircle } from '@mdi/js';
import type { BudgetStatus } from '@salary-split/shared/budget';
import { formatMonth } from '@salary-split/shared/dates';
import { formatMoney } from '@salary-split/shared/money';
import { Link } from 'react-router';

import { Icon } from './Icon';
import { ProgressBar } from './ProgressBar';

type Props = {
  month: string;
  budget: BudgetStatus;
  /** True while the user hasn't set a budget of their own and the suggested one is used. */
  suggested: boolean;
};

function warningFor(status: BudgetStatus): string | null {
  switch (status.level) {
    case 'over':
      return `You've spent ${formatMoney(-status.remaining)} more than your monthly budget.`;
    case 'reached':
      return "You've used your whole budget for this month.";
    case 'near':
      return `Careful: you've used ${Math.floor(status.used * 100)}% of your budget.`;
    default:
      return null;
  }
}

/** This month's spending against the budget: what's left, a progress bar, and a warning near or over it. */
export function BudgetCard({ month, budget, suggested }: Props) {
  const over = budget.level === 'over';
  const warning = warningFor(budget);

  return (
    <section className="card budget-card" aria-labelledby="budget-heading">
      <div className="card-header">
        <h2 id="budget-heading" className="secondary">
          {formatMonth(month)}
        </h2>
        <Link to="/plan#budget" className="footnote secondary">
          {suggested ? 'Suggested budget' : 'Your budget'} · {formatMoney(budget.budget)}
        </Link>
      </div>
      <div>
        <p className={`hero-amount num ${over ? 'danger' : ''}`}>{formatMoney(Math.abs(budget.remaining))}</p>
        <p className="lead secondary">{over ? 'over budget this month' : 'left to spend this month'}</p>
      </div>
      <ProgressBar
        value={budget.used}
        height={12}
        label="Budget used"
        color={budget.level === 'near' || budget.level === 'reached' ? 'var(--warning)' : undefined}
      />
      <p className="budget-facts num">
        <span>
          <strong>{formatMoney(budget.spent)}</strong> spent of {formatMoney(budget.budget)}
        </span>
      </p>
      {warning && (
        <div className={`alert ${over ? 'alert-danger' : 'alert-warning'}`} role="alert">
          <Icon path={mdiAlertCircle} />
          <span>{warning}</span>
        </div>
      )}
      <Link to="/expenses/new" className="btn btn-primary">
        Add expense
      </Link>
    </section>
  );
}
