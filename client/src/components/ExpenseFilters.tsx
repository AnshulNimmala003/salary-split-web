import { mdiMagnify } from '@mdi/js';
import { CATEGORIES, CATEGORY_IDS } from '@salary-split/shared/categories';

import { Chip } from './Chip';
import { Icon } from './Icon';

export type FilterValues = {
  search: string;
  category: string;
  from: string;
  to: string;
};

export const EMPTY_FILTERS: FilterValues = { search: '', category: '', from: '', to: '' };

type Props = {
  values: FilterValues;
  onChange: (values: FilterValues) => void;
  /** Shown under the date fields, e.g. when the range ends before it starts. */
  dateError?: string;
};

/** Search by title, a category chip, and a date range. */
export function ExpenseFilters({ values, onChange, dateError }: Props) {
  const set = (key: keyof FilterValues) => (e: { target: { value: string } }) => onChange({ ...values, [key]: e.target.value });

  return (
    <section className="card filters" aria-label="Filter expenses">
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

      <div className="chips" role="radiogroup" aria-label="Category">
        <Chip label="All" color="var(--text-tertiary)" selected={values.category === ''} onSelect={() => onChange({ ...values, category: '' })} />
        {CATEGORY_IDS.map((id) => (
          <Chip
            key={id}
            label={CATEGORIES[id].label}
            color={CATEGORIES[id].color}
            selected={values.category === id}
            onSelect={() => onChange({ ...values, category: id })}
          />
        ))}
      </div>

      <div className="date-range">
        <label className="control">
          <span className="footnote secondary">From</span>
          <input type="date" value={values.from} onChange={set('from')} max={values.to || undefined} aria-invalid={!!dateError} />
        </label>
        <label className="control">
          <span className="footnote secondary">To</span>
          <input type="date" value={values.to} onChange={set('to')} min={values.from || undefined} aria-invalid={!!dateError} />
        </label>
      </div>

      {dateError && (
        <p className="field-error" role="alert">
          {dateError}
        </p>
      )}
    </section>
  );
}
