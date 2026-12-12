import { CATEGORIES, CATEGORY_IDS } from '@salary-split/shared/categories';
import type { Summary } from '@salary-split/shared/expenses';
import { formatMoney } from '@salary-split/shared/money';

/**
 * Spending per category as one bar split into coloured parts, with a labelled row per category
 * (so colour is never the only way to tell them apart). Categories with nothing spent are left out
 * unless `showEmpty` is set.
 */
export function CategoryBreakdown({ summary, showEmpty = false }: { summary: Summary; showEmpty?: boolean }) {
  const share = (amount: number) => (summary.total > 0 ? Math.round((amount / summary.total) * 100) : 0);
  const ordered = [...CATEGORY_IDS].sort((a, b) => summary.byCategory[b] - summary.byCategory[a]);
  const rows = showEmpty ? ordered : ordered.filter((id) => summary.byCategory[id] > 0);
  // The bar keeps the fixed category order, so each colour always sits in the same place.
  const slices = CATEGORY_IDS.filter((id) => summary.byCategory[id] > 0);

  return (
    <div className="stack-lg">
      <div
        className="split-bar"
        role="img"
        aria-label={slices.map((id) => `${CATEGORIES[id].label} ${share(summary.byCategory[id])}%`).join(', ')}>
        {slices.map((id) => (
          <span key={id} style={{ flexGrow: summary.byCategory[id], background: CATEGORIES[id].color }} />
        ))}
      </div>
      <ul>
        {rows.map((id) => (
          <li key={id} className={`breakdown-row ${summary.byCategory[id] === 0 ? 'muted' : ''}`}>
            <span className="dot" style={{ background: CATEGORIES[id].color }} />
            <span className="flex">{CATEGORIES[id].label}</span>
            <span className="footnote secondary num">{share(summary.byCategory[id])}%</span>
            <strong className="num breakdown-amount">{formatMoney(summary.byCategory[id])}</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}
