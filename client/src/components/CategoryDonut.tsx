import { CATEGORIES, CATEGORY_IDS, type CategoryId } from '@salary-split/shared/categories';
import { formatMoney } from '@salary-split/shared/money';
import { useState } from 'react';

const RADIUS = 40;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
/** Surface-coloured gap between slices, in SVG units, so neighbouring colours never touch. */
const GAP = 1.2;

/**
 * Share of spending per category as a donut, drawn with plain SVG. Slices keep the fixed category order
 * (not ranked), so each colour always has the same neighbours. The category list beside it gives every
 * name, amount and share, so nothing depends on colour alone. Hover or focus a slice to see its figures
 * in the middle; otherwise the middle shows the total.
 */
export function CategoryDonut({ byCategory, total }: { byCategory: Record<CategoryId, number>; total: number }) {
  const [active, setActive] = useState<CategoryId | null>(null);
  if (total <= 0) return null;

  const parts = CATEGORY_IDS.filter((id) => byCategory[id] > 0);
  const gap = parts.length > 1 ? GAP : 0;
  let start = 0;
  const slices = parts.map((id) => {
    const length = (byCategory[id] / total) * CIRCUMFERENCE;
    const slice = { id, offset: start, length };
    start += length;
    return slice;
  });

  const shown = active && byCategory[active] > 0 ? active : null;
  const label = parts.map((id) => `${CATEGORIES[id].label} ${Math.round((byCategory[id] / total) * 100)}%`).join(', ');

  return (
    <div className="donut">
      <svg viewBox="0 0 100 100" role="img" aria-label={`Spending by category: ${label}`}>
        <g transform="rotate(-90 50 50)">
          {slices.map((s) => (
            <circle
              key={s.id}
              className={`donut-slice${shown && shown !== s.id ? ' dim' : ''}`}
              cx={50}
              cy={50}
              r={RADIUS}
              stroke={CATEGORIES[s.id].color}
              strokeDasharray={`${Math.max(s.length - gap, 0.01)} ${CIRCUMFERENCE}`}
              strokeDashoffset={-s.offset}
              tabIndex={0}
              aria-label={`${CATEGORIES[s.id].label}: ${formatMoney(byCategory[s.id])}`}
              onMouseEnter={() => setActive(s.id)}
              onMouseLeave={() => setActive(null)}
              onFocus={() => setActive(s.id)}
              onBlur={() => setActive(null)}
            />
          ))}
        </g>
      </svg>
      <div className="donut-center" aria-live="polite">
        <span className="footnote secondary">{shown ? CATEGORIES[shown].label : 'Total'}</span>
        <strong className="num">{formatMoney(shown ? byCategory[shown] : total)}</strong>
        {shown && <span className="footnote secondary num">{Math.round((byCategory[shown] / total) * 100)}%</span>}
      </div>
    </div>
  );
}
