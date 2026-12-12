import { CATEGORIES, CATEGORY_IDS } from '@salary-split/shared/categories';
import type { Summary } from '@salary-split/shared/expenses';
import { formatMoney } from '@salary-split/shared/money';

import { CategoryDonut } from './CategoryDonut';
import { CategoryIcon } from './Icon';
import { ProgressBar } from './ProgressBar';

/** Totals, the top category and spending per category, for the expenses currently listed. */
export function SummaryPanel({ summary, filtered }: { summary: Summary; filtered: boolean }) {
  const top = summary.topCategories.map((id) => CATEGORIES[id].label);
  const categories = [...CATEGORY_IDS].sort((a, b) => summary.byCategory[b] - summary.byCategory[a]);

  return (
    <section aria-labelledby="summary-heading" className="stack-lg">
      <h2 id="summary-heading" className="section-header">
        Summary · {filtered ? 'matching expenses' : 'all expenses'}
      </h2>
      <div className="stats">
        <div className="stat">
          <span className="footnote secondary">Total spent</span>
          <strong className="stat-value num">{formatMoney(summary.total)}</strong>
        </div>
        <div className="stat">
          <span className="footnote secondary">Expenses</span>
          <strong className="stat-value num">{summary.count}</strong>
        </div>
        <div className="stat">
          <span className="footnote secondary">{top.length > 1 ? 'Top categories (tie)' : 'Top category'}</span>
          <strong className="stat-value">{top.length ? top.join(' & ') : '—'}</strong>
          {top.length > 0 && (
            <span className="footnote secondary num">{formatMoney(summary.byCategory[summary.topCategories[0]])}</span>
          )}
        </div>
      </div>

      <div className="breakdown">
        {summary.total > 0 && (
          <div className="card breakdown-chart">
            <CategoryDonut byCategory={summary.byCategory} total={summary.total} />
          </div>
        )}
        <div className="section-card flex">
          {categories.map((id) => {
            const amount = summary.byCategory[id];
            const share = summary.total > 0 ? amount / summary.total : 0;
            return (
              <div key={id} className={`row ${amount === 0 ? 'muted' : ''}`}>
                <CategoryIcon category={id} size={29} />
                <div className="flex stack">
                  <div className="row-baseline">
                    <span className="flex">{CATEGORIES[id].label}</span>
                    <span className="num">{formatMoney(amount)}</span>
                    <span className="footnote secondary num share">{Math.round(share * 100)}%</span>
                  </div>
                  <ProgressBar value={share} color={CATEGORIES[id].color} height={4} label={`${CATEGORIES[id].label} share`} />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
