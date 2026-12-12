import { mdiDeleteOutline } from '@mdi/js';
import { BUCKETS } from '@salary-split/shared/buckets';
import { CATEGORIES } from '@salary-split/shared/categories';
import { formatDate } from '@salary-split/shared/dates';
import type { Expense } from '@salary-split/shared/expenses';
import { formatMoney } from '@salary-split/shared/money';
import { Link } from 'react-router';

import { CategoryIcon, Icon } from './Icon';

type Props = {
  expenses: Expense[];
  onDelete: (expense: Expense) => void;
};

/** Expenses as rows: click one to edit it, or use the bin to delete it (after a confirmation). */
export function ExpenseList({ expenses, onDelete }: Props) {
  return (
    <ul className="section-card expense-list">
      {expenses.map((e) => (
        <li key={e.id} className="row expense-row">
          <Link to={`/expenses/${e.id}/edit`} className="row-link expense-main" aria-label={`${e.title}, ${formatMoney(e.amount)}. Edit`}>
            <CategoryIcon category={e.category} size={40} />
            <div className="flex stack">
              <span className="ellipsis expense-title">{e.title}</span>
              <span className="footnote secondary ellipsis">
                {CATEGORIES[e.category].label} · {formatDate(e.date)} · {BUCKETS[e.bucket].label}
              </span>
            </div>
            <span className="num amount">{formatMoney(e.amount)}</span>
          </Link>
          <button
            type="button"
            className="icon-btn danger-hover"
            onClick={() => onDelete(e)}
            aria-label={`Delete ${e.title}`}
            title="Delete">
            <Icon path={mdiDeleteOutline} />
          </button>
        </li>
      ))}
    </ul>
  );
}
