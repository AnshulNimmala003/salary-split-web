import { mdiAlertCircle, mdiChevronRight } from '@mdi/js';
import type { BudgetStatus, Savings } from '@salary-split/shared/budget';
import { formatMonth } from '@salary-split/shared/dates';
import { formatMoney } from '@salary-split/shared/money';
import { Link } from 'react-router';

import { Icon } from './Icon';
import { ProgressBar } from './ProgressBar';

type Props = {
  month: string;
  /** Whether `month` is the current month; past months read "left over" instead of "left to spend". */
  current: boolean;
  budget: BudgetStatus;
  /** True while the user hasn't set a budget of their own and the suggested one is used. */
  suggested: boolean;
  /**
   * Salary − spending − EMIs for the card's month; null without a salary. Unspent budget counts as saved, since it
   * never left the account. Past months show it only if something was recorded, so an empty month isn't "saved".
   */
  savings?: Savings | null;
  /** EMIs due this month, and how much of that the EMI share of the salary couldn't cover. */
  emis: { due: number; shortfall: number };
};

/**
 * EMIs are paid from the salary's EMI share, not from this budget, so they aren't in "spent". This says how much
 * leaves the account for them anyway, and whether they spill over into the other buckets.
 */
function emiNote({ shortfall }: Props['emis'], suggested: boolean): string {
  if (shortfall === 0) return "Paid from your salary's EMI share, not from this budget.";
  return `That's ${formatMoney(shortfall)} more than your salary's EMI share, so the rest comes from your other buckets${
    suggested ? ', which lowers this suggested budget' : ''
  }.`;
}

/** "November", or "November 2025" outside this year. */
function monthName(month: string): string {
  const [year, m] = month.split('-').map(Number);
  const sameYear = year === new Date().getFullYear();
  return new Date(year, m - 1, 1).toLocaleDateString('en-IN', sameYear ? { month: 'long' } : { month: 'long', year: 'numeric' });
}

function warningFor(status: BudgetStatus, current: boolean): string | null {
  if (!current) return null;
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
export function BudgetCard({ month, budget, suggested, emis, current, savings }: Props) {
  const over = budget.level === 'over';
  const warning = warningFor(budget, current);
  const showSavings = !!savings && (current || savings.spent > 0 || savings.emis > 0);
  const when = current ? 'this month' : 'that month';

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
        <p className="lead secondary">{over ? `over budget ${when}` : current ? 'left to spend this month' : 'left over that month'}</p>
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
      {emis.due > 0 && (
        <Link to="/plan" className="budget-emis">
          <span>
            <span>
              <strong className="num">{formatMoney(emis.due)}</strong> in EMIs {when}
            </span>
            <span className="footnote secondary">{emiNote(emis, suggested)}</span>
          </span>
          <Icon path={mdiChevronRight} />
        </Link>
      )}
      {showSavings && savings && (
        <div className="budget-savings">
          <div className="row-baseline">
            <span className="flex">
              {savings.saved < 0 ? 'Over your salary' : current ? 'Saved so far this month' : `Saved in ${monthName(month)}`}
            </span>
            <strong className={`num ${savings.saved < 0 ? 'danger' : 'success'}`}>
              {formatMoney(Math.abs(savings.saved))}
            </strong>
          </div>
          <span className="footnote secondary num">
            {formatMoney(savings.salary)} salary − {formatMoney(savings.spent)} spent − {formatMoney(savings.emis)} EMIs
          </span>
        </div>
      )}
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
