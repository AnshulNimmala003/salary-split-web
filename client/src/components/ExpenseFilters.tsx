import { mdiMagnify } from '@mdi/js';
import { CATEGORIES, CATEGORY_IDS } from '@salary-split/shared/categories';

import { Chip } from './Chip';
import { Icon } from './Icon';

export type FilterValues = {
  search: string;
  category: string;
};

export const EMPTY_FILTERS: FilterValues = { search: '', category: '' };

type Props = {
  values: FilterValues;
  onChange: (values: FilterValues) => void;
};

/** Search by title and a category chip. The dates come from the range at the top of the page. */
export function ExpenseFilters({ values, onChange }: Props) {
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

    </section>
  );
}
