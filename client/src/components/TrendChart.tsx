import { formatMonth } from '@salary-split/shared/dates';
import { formatCompact, formatMoney } from '@salary-split/shared/money';

type Props = {
  /** Oldest first, ending with the selected month. */
  trend: { month: string; total: number }[];
  /** Monthly budget in paise, drawn as a dashed line; null when no budget is set. */
  budget: number | null;
  selected: string;
  onSelect: (month: string) => void;
};

/** "2026-12" -> "Dec". */
function shortMonth(month: string): string {
  const [year, m] = month.split('-').map(Number);
  return new Date(year, m - 1, 1).toLocaleDateString('en-IN', { month: 'short' });
}

const HEIGHT = 140; // drawing area for the bars, in SVG units
const BAR_GAP = 0.35; // share of each column left empty between bars

/**
 * Spending per month as a bar chart, drawn with plain SVG (no chart library).
 * Months over budget are red; clicking a bar shows that month on the budget card.
 */
export function TrendChart({ trend, budget, selected, onSelect }: Props) {
  const max = Math.max(...trend.map((t) => t.total), budget ?? 0, 1);
  const y = (amount: number) => HEIGHT - (amount / max) * HEIGHT;
  const column = 100 / trend.length;
  const summary = trend.map((t) => `${formatMonth(t.month)}: ${formatMoney(t.total)}`).join(', ');

  return (
    <section className="card trend" aria-labelledby="trend-heading">
      <div className="trend-header">
        <h2 id="trend-heading" className="headline">
          Last {trend.length} months
        </h2>
        {budget !== null && (
          <span className="footnote secondary">
            <span className="trend-key" aria-hidden="true" /> Budget {formatMoney(budget)}
          </span>
        )}
      </div>

      <div className="trend-plot">
        <svg viewBox={`0 0 100 ${HEIGHT}`} preserveAspectRatio="none" role="img" aria-label={`Spending by month. ${summary}`}>
          {trend.map((t, i) => {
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
          {trend.map((t) => (
            <button
              key={t.month}
              type="button"
              className={`trend-column${t.month === selected ? ' selected' : ''}`}
              onClick={() => onSelect(t.month)}
              aria-pressed={t.month === selected}
              aria-label={`${formatMonth(t.month)}: ${formatMoney(t.total)}`}
            >
              <span className="trend-amount num">{t.total > 0 ? formatCompact(t.total) : '–'}</span>
              <span className="trend-month">{shortMonth(t.month)}</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
