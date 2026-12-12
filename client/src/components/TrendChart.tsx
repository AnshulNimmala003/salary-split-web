import { formatMonth } from '@salary-split/shared/dates';
import { formatCompact, formatMoney } from '@salary-split/shared/money';
import { useState } from 'react';

import { Segmented } from './Segmented';

export type TrendRange = '3' | '6' | '12';
type Order = 'month' | 'amount';
type Point = { month: string; total: number };

type Props = {
  /** Oldest first, ending with the current month. */
  trend: Point[];
  /** Monthly budget in paise, drawn as a dashed line; null when no budget is set. */
  budget: number | null;
  /** The month shown on the budget card; compared with the month before it. */
  selected: string;
  onSelect: (month: string) => void;
  range: TrendRange;
  onRangeChange: (range: TrendRange) => void;
};

/** "2026-12" -> "Dec". */
function shortMonth(month: string): string {
  const [year, m] = month.split('-').map(Number);
  return new Date(year, m - 1, 1).toLocaleDateString('en-IN', { month: 'short' });
}

/** "₹500 more than November (+9%)", or null when there is nothing to compare with. */
function comparison(trend: Point[], month: string): { text: string; up: boolean } | null {
  const i = trend.findIndex((t) => t.month === month);
  if (i < 1) return null;
  const now = trend[i].total;
  const before = trend[i - 1].total;
  const previous = formatMonth(trend[i - 1].month).split(' ')[0];
  if (now === before) return { text: `Same as ${previous}`, up: false };
  const diff = Math.abs(now - before);
  const percent = before > 0 ? ` (${now > before ? '+' : '−'}${Math.round((diff / before) * 100)}%)` : '';
  return { text: `${formatMoney(diff)} ${now > before ? 'more' : 'less'} than ${previous}${percent}`, up: now > before };
}

const HEIGHT = 140; // drawing area for the bars, in SVG units
const BAR_GAP = 0.35; // share of each column left empty between bars

/**
 * Spending per month as a bar chart, drawn with plain SVG (no chart library). Choose 3, 6 or 12 months,
 * in date order or highest first. Months over budget are red; clicking a bar shows that month on the
 * budget card, and the header compares it with the month before.
 */
export function TrendChart({ trend, budget, selected, onSelect, range, onRangeChange }: Props) {
  const [order, setOrder] = useState<Order>('month');
  const bars = order === 'amount' ? [...trend].sort((a, b) => b.total - a.total) : trend;

  const max = Math.max(...trend.map((t) => t.total), budget ?? 0, 1);
  const y = (amount: number) => HEIGHT - (amount / max) * HEIGHT;
  const column = 100 / bars.length;
  const dense = bars.length > 6; // 12 bars: show amounts only for the selected month, to avoid crowding
  // Whole rupees: an average to the paisa is false precision.
  const average = Math.round(trend.reduce((sum, t) => sum + t.total, 0) / trend.length / 100) * 100;
  const focus = trend.some((t) => t.month === selected) ? selected : trend[trend.length - 1].month;
  const change = comparison(trend, focus);
  const summary = trend.map((t) => `${formatMonth(t.month)}: ${formatMoney(t.total)}`).join(', ');

  return (
    <section className="card trend" aria-labelledby="trend-heading">
      <div className="trend-header">
        <h2 id="trend-heading" className="headline">
          Spending by month
        </h2>
        <div className="trend-controls">
          <Segmented
            label="Months to show"
            options={[
              { value: '3', label: '3M' },
              { value: '6', label: '6M' },
              { value: '12', label: '12M' },
            ]}
            value={range}
            onChange={onRangeChange}
          />
          <Segmented
            label="Order"
            options={[
              { value: 'month', label: 'By month' },
              { value: 'amount', label: 'Highest' },
            ]}
            value={order}
            onChange={setOrder}
          />
        </div>
      </div>

      <div className="trend-facts footnote">
        <span>
          <strong>{formatMonth(focus)}</strong>{' '}
          {change ? <span className={change.up ? 'danger' : 'success'}>{change.text}</span> : null}
        </span>
        <span className="secondary">
          Average {formatMoney(average)} a month
          {budget !== null && (
            <>
              {' · '}
              <span className="trend-key" aria-hidden="true" /> Budget {formatMoney(budget)}
            </>
          )}
        </span>
      </div>

      <div className="trend-plot">
        <svg viewBox={`0 0 100 ${HEIGHT}`} preserveAspectRatio="none" role="img" aria-label={`Spending by month. ${summary}`}>
          {bars.map((t, i) => {
            const over = budget !== null && t.total > budget;
            const top = y(t.total);
            return (
              <rect
                key={t.month}
                className={`trend-bar${t.month === selected ? ' selected' : ''}${over ? ' over' : ''}`}
                x={i * column + (column * BAR_GAP) / 2}
                width={column * (1 - BAR_GAP)}
                y={top}
                height={Math.max(HEIGHT - top, t.total > 0 ? 1.5 : 0)}
                rx={1.2}
              />
            );
          })}
          {budget !== null && (
            <line className="trend-budget" x1={0} x2={100} y1={y(budget)} y2={y(budget)} vectorEffect="non-scaling-stroke" />
          )}
        </svg>

        {/* Real buttons on top of the bars, so months can be picked with a mouse, touch or keyboard. */}
        <div className="trend-columns">
          {bars.map((t) => (
            <button
              key={t.month}
              type="button"
              className={`trend-column${t.month === selected ? ' selected' : ''}`}
              onClick={() => onSelect(t.month)}
              aria-pressed={t.month === selected}
              aria-label={`${formatMonth(t.month)}: ${formatMoney(t.total)}`}
              title={`${formatMonth(t.month)}: ${formatMoney(t.total)}`}
            >
              <span className={`trend-amount num${dense && t.month !== selected ? ' hide-dense' : ''}`}>
                {t.total > 0 ? formatCompact(t.total) : '–'}
              </span>
              <span className="trend-month">{shortMonth(t.month)}</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
