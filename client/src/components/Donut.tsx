import { formatMoney } from '@salary-split/shared/money';
import { useState } from 'react';

const RADIUS = 40;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
/** Surface-coloured gap between slices, in SVG units, so neighbouring colours never touch. */
const GAP = 1.2;

export type DonutItem = { id: string; label: string; color: string; value: number };

/**
 * Shares as a donut, drawn with plain SVG. Hover or focus a slice to see its figures in the middle;
 * otherwise the middle shows the total. Pair it with a list that names every slice, so nothing depends
 * on colour alone.
 */
export function Donut({ items, totalLabel, label }: { items: DonutItem[]; totalLabel: string; label: string }) {
  const [active, setActive] = useState<string | null>(null);
  const total = items.reduce((sum, i) => sum + i.value, 0);
  if (total <= 0) return null;

  const parts = items.filter((i) => i.value > 0);
  const gap = parts.length > 1 ? GAP : 0;
  let start = 0;
  const slices = parts.map((item) => {
    const length = (item.value / total) * CIRCUMFERENCE;
    const slice = { ...item, offset: start, length };
    start += length;
    return slice;
  });

  const shown = parts.find((i) => i.id === active) ?? null;
  const describe = parts.map((i) => `${i.label} ${Math.round((i.value / total) * 100)}%`).join(', ');

  return (
    <div className="donut">
      <svg viewBox="0 0 100 100" role="img" aria-label={`${label}: ${describe}`}>
        <g transform="rotate(-90 50 50)">
          {slices.map((s) => (
            <circle
              key={s.id}
              className={`donut-slice${shown && shown.id !== s.id ? ' dim' : ''}`}
              cx={50}
              cy={50}
              r={RADIUS}
              stroke={s.color}
              strokeDasharray={`${Math.max(s.length - gap, 0.01)} ${CIRCUMFERENCE}`}
              strokeDashoffset={-s.offset}
              tabIndex={0}
              aria-label={`${s.label}: ${formatMoney(s.value)}`}
              onMouseEnter={() => setActive(s.id)}
              onMouseLeave={() => setActive(null)}
              onFocus={() => setActive(s.id)}
              onBlur={() => setActive(null)}
            />
          ))}
        </g>
      </svg>
      <div className="donut-center" aria-live="polite">
        <span className="footnote secondary">{shown ? shown.label : totalLabel}</span>
        <strong className="num">{formatMoney(shown ? shown.value : total)}</strong>
        {shown && <span className="footnote secondary num">{Math.round((shown.value / total) * 100)}%</span>}
      </div>
    </div>
  );
}
