import { mdiClose, mdiMagnify } from '@mdi/js';
import { CATEGORIES, CATEGORY_IDS } from '@salary-split/shared/categories';

import { Icon } from './Icon';

export type FilterValues = {
  search: string;
  category: string;
  from: string;
  to: string;
  sort: string;
};

export const EMPTY_FILTERS: FilterValues = { search: '', category: '', from: '', to: '', sort: 'date' };

type Props = {
  values: FilterValues;
  onChange: (values: FilterValues) => void;
  /** Shown under the date fields, e.g. when the range ends before it starts. */
  dateError?: string;
};

/** Search by title, category, date range and sort order. */
export function ExpenseFilters({ values, onChange, dateError }: Props) {
  const set = (key: keyof FilterValues) => (e: { target: { value: string } }) => onChange({ ...values, [key]: e.target.value });
  const active = values.search || values.category || values.from || values.to;

  return (
    <section className="filters" aria-label="Filter expenses">
      <label className="search">
        <Icon path={mdiMagnify} />
        <input
          type="search"
          placeholder="Search by title"
          value={values.search}
          onChange={set('search')}
          aria-label="Search by title"
          maxLength={100}
        />
      </label>

      <div className="filter-grid">
        <label className="control">
          <span className="footnote secondary">Category</span>
          <select value={values.category} onChange={set('category')}>
            <option value="">All categories</option>
            {CATEGORY_IDS.map((id) => (
              <option key={id} value={id}>
                {CATEGORIES[id].label}
              </option>
            ))}
          </select>
        </label>
        <label className="control">
          <span className="footnote secondary">From</span>
          <input type="date" value={values.from} onChange={set('from')} max={values.to || undefined} aria-invalid={!!dateError} />
        </label>
        <label className="control">
          <span className="footnote secondary">To</span>
          <input type="date" value={values.to} onChange={set('to')} min={values.from || undefined} aria-invalid={!!dateError} />
        </label>
        <label className="control">
          <span className="footnote secondary">Sort by</span>
          <select value={values.sort} onChange={set('sort')}>
            <option value="date">Newest first</option>
            <option value="amount">Highest amount</option>
          </select>
        </label>
      </div>

      {dateError && (
        <p className="field-error" role="alert">
          {dateError}
        </p>
      )}
      {active && (
        <button type="button" className="text-btn" onClick={() => onChange({ ...EMPTY_FILTERS, sort: values.sort })}>
          <Icon path={mdiClose} size={16} /> Clear filters
        </button>
      )}
    </section>
  );
}
