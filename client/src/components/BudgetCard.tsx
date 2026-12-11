import { mdiAlertCircle, mdiChevronLeft, mdiChevronRight } from '@mdi/js';
import type { BudgetStatus } from '@salary-split/shared/budget';
import { formatMonth, monthRange, today } from '@salary-split/shared/dates';
import { formatMoney } from '@salary-split/shared/money';
import { Link } from 'react-router';

import { Icon } from './Icon';
import { ProgressBar } from './ProgressBar';

type Props = {
  month: string;
  budget: BudgetStatus | null | undefined;
  /** Spent this month, shown even when no budget is set. */
  spent: number;
  onMonthChange: (by: number) => void;
  isCurrentMonth: boolean;
};

/** Days left in the month including today, when `month` is the current month. */
function daysLeft(month: string): number | null {
  const now = today();
  if (now.slice(0, 7) !== month) return null;
  return Number(monthRange(month).to.slice(8)) - Number(now.slice(8)) + 1;
}

function warningFor(status: BudgetStatus): string | null {
  switch (status.level) {
    case 'over':
      return `You've gone over your monthly budget by ${formatMoney(-status.remaining)}.`;
    case 'reached':
      return "You've used your whole budget for this month.";
    case 'near':
      return `You've used ${Math.floor(status.used * 100)}% of your budget. Spend carefully.`;
    default:
      return null;
  }
}

/** The month's spending against the budget: what's left, a progress bar and a warning when needed. */
export function BudgetCard({ month, budget, spent, onMonthChange, isCurrentMonth }: Props) {
  const warning = budget ? warningFor(budget) : null;
  const days = daysLeft(month);
  const perDay = budget && budget.remaining > 0 && days ? Math.floor(budget.remaining / days / 100) * 100 : 0;

  return (
    <section className="card budget-card" aria-labelledby="budget-heading">
      <div className="month-switcher">
        <button type="button" className="round-btn" onClick={() => onMonthChange(-1)} aria-label="Previous month">
          <Icon path={mdiChevronLeft} />
        </button>
        <h2 id="budget-heading" className="headline">
          {formatMonth(month)}
        </h2>
        <button
          type="button"
          className="round-btn"
          onClick={() => onMonthChange(1)}
          disabled={isCurrentMonth}
          aria-label="Next month">
          <Icon path={mdiChevronRight} />
        </button>
      </div>

      {budget ? (
        <>
          <div className="budget-figures">
            <div>
              <div className={`hero-amount num ${budget.remaining < 0 ? 'danger' : ''}`}>
                {formatMoney(Math.abs(budget.remaining))}
              </div>
              <div className="secondary">{budget.remaining < 0 ? 'over budget' : 'left to spend'}</div>
            </div>
            <div className="budget-spent">
              <div className="num">
                <strong>{formatMoney(budget.spent)}</strong> spent
              </div>
              <div className="secondary num">of {formatMoney(budget.budget)}</div>
            </div>
          </div>
          <ProgressBar value={budget.used} height={8} label="Budget used" color={budget.level === 'near' ? 'var(--warning)' : undefined} />
          {warning && (
            <div className={`alert ${budget.level === 'near' ? 'alert-warning' : 'alert-danger'}`} role="alert">
              <Icon path={mdiAlertCircle} />
              <span>{warning}</span>
            </div>
          )}
          {perDay > 0 && (
            <p className="footnote secondary">
              About {formatMoney(perDay)} a day for the {days === 1 ? 'last day' : `${days} days left`}.
            </p>
          )}
        </>
      ) : (
        <div className="stack">
          <div className="hero-amount num">{formatMoney(spent)}</div>
          <div className="secondary">
            spent{isCurrentMonth ? ' this month' : ''}.{' '}
            <Link to="/budget" className="tint">
              Set a monthly budget
            </Link>{' '}
            to track what's left.
          </div>
        </div>
      )}
    </section>
  );
}
