import { mdiDeleteOutline, mdiPencilOutline } from '@mdi/js';
import { BUCKETS } from '@salary-split/shared/buckets';
import { CATEGORIES } from '@salary-split/shared/categories';
import { formatDate } from '@salary-split/shared/dates';
import { defaultBucket, type Expense } from '@salary-split/shared/expenses';
import { formatMoney } from '@salary-split/shared/money';
import { Link } from 'react-router';

import { CategoryIcon, Icon } from './Icon';

type Props = {
  expenses: Expense[];
  onDelete: (expense: Expense) => void;
};

export function ExpenseList({ expenses, onDelete }: Props) {
  return (
    <ul className="section-card expense-list">
      {expenses.map((e) => (
        <li key={e.id} className="row expense-row">
          <CategoryIcon category={e.category} />
          <div className="flex stack">
            <span className="ellipsis">{e.title}</span>
            <span className="footnote secondary ellipsis">
              {CATEGORIES[e.category].label}
              {e.bucket !== defaultBucket(e.category) && <> · paid from {BUCKETS[e.bucket].label}</>} ·{' '}
              {formatDate(e.date)}
              {e.description ? ` · ${e.description}` : ''}
            </span>
          </div>
          <span className="num amount">{formatMoney(e.amount)}</span>
          <div className="row-actions">
            <Link to={`/expenses/${e.id}/edit`} className="icon-btn" aria-label={`Edit ${e.title}`} title="Edit">
              <Icon path={mdiPencilOutline} />
            </Link>
            <button
              type="button"
              className="icon-btn danger-hover"
              onClick={() => onDelete(e)}
              aria-label={`Delete ${e.title}`}
              title="Delete">
              <Icon path={mdiDeleteOutline} />
            </button>
          </div>
        </li>
      ))}
    </ul>
  );
}
