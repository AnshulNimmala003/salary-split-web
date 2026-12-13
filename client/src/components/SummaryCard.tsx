import { CATEGORIES, CATEGORY_IDS, type CategoryId } from '@salary-split/shared/categories';
import type { Expense, Summary } from '@salary-split/shared/expenses';
import { formatMonth } from '@salary-split/shared/dates';
import { formatMoney } from '@salary-split/shared/money';
import { comparePeriods, PERIODS, shortMonth, type PeriodComparison, type PeriodId } from '@salary-split/shared/trends';
import { useEffect, useRef, useState, type ReactNode } from 'react';

import { CategoryBreakdown } from './CategoryBreakdown';
import { Donut } from './Donut';

const SLIDES = ['Overview', 'Categories', 'Trend', 'Compare'] as const;

type Props = {
  /** Summary of the expenses in the page's date range matching the filters: for the overview and the donut. */
  summary: Summary;
  /** The page's date range, e.g. "Last 3 months". */
  rangeLabel: string;
  /** True while a search or category filter is set. */
  filtering: boolean;
  /** Expenses matching the search and category, any date: the trend and comparison pick their own months. */
  periodExpenses: Expense[];
  /** The monthly budget, drawn as a line on the trend chart. */
  budget: number;
  /** "YYYY-MM" the trend and comparison end at: the last month of the page's date range. */
  month: string;
  /** Whether `month` is the current month (for wording like "this month so far"). */
  current: boolean;
};

/**
 * The summary as slides: swipe (or scroll sideways, or pick a tab) between the overview, a category donut,
 * the monthly trend and a category comparison. The last two compare with the period before it:
 * last month, or the 3, 6 or 12 months before.
 */
export function SummaryCard(props: Props) {
  const track = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(0);
  const [height, setHeight] = useState<number>();
  const [period, setPeriod] = useState<PeriodId>('1M');
  const months = PERIODS.find((p) => p.id === period)!.months;
  const comparison = comparePeriods(props.periodExpenses, props.month, months);

  // The card takes the height of the slide on screen, not the tallest one.
  useEffect(() => {
    const slide = track.current?.children[page] as HTMLElement | undefined;
    if (!slide) return;
    const observer = new ResizeObserver(() => setHeight(slide.offsetHeight));
    observer.observe(slide);
    return () => observer.disconnect();
  }, [page]);

  const goTo = (index: number) => {
    const el = track.current;
    if (!el) return;
    setPage(index);
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollTo({ left: index * el.clientWidth, behavior: smooth ? 'smooth' : 'auto' });
  };

  const onScroll = () => {
    const el = track.current;
    if (!el || el.clientWidth === 0) return;
    const index = Math.round(el.scrollLeft / el.clientWidth);
    if (index !== page && index >= 0 && index < SLIDES.length) setPage(index);
  };

  const scope =
    (page < 2 ? props.rangeLabel : props.current ? 'Up to this month' : `Up to ${formatMonth(props.month)}`) +
    (props.filtering ? ' · filtered' : '');

  return (
    <section className="card summary-card" aria-labelledby="summary-heading">
      <div className="card-header">
        <h2 id="summary-heading" className="title2">
          Summary
        </h2>
        <span className="footnote secondary">
          {scope}
        </span>
      </div>

      <div className="segmented-tabs" role="tablist" aria-label="Summary views">
        {SLIDES.map((label, i) => (
          <button
            key={label}
            type="button"
            role="tab"
            id={`summary-tab-${i}`}
            aria-selected={page === i}
            aria-controls={`summary-slide-${i}`}
            className={page === i ? 'active' : ''}
            onClick={() => goTo(i)}>
            {label}
          </button>
        ))}
      </div>

      <div className="slides" ref={track} onScroll={onScroll} style={{ height }}>
        <Slide index={0} active={page === 0}>
          <Overview summary={props.summary} />
        </Slide>
        <Slide index={1} active={page === 1}>
          <CategoryDonut summary={props.summary} />
        </Slide>
        <Slide index={2} active={page === 2}>
          <PeriodPicker value={period} onChange={setPeriod} />
          <Trend comparison={comparison} period={period} budget={props.budget} current={props.current} />
        </Slide>
        <Slide index={3} active={page === 3}>
          <PeriodPicker value={period} onChange={setPeriod} />
          <Compare comparison={comparison} period={period} current={props.current} month={props.month} />
        </Slide>
      </div>

      <div className="slide-dots">
        {SLIDES.map((label, i) => (
          <button
            key={label}
            type="button"
            className={page === i ? 'active' : ''}
            aria-label={`Show ${label}`}
            onClick={() => goTo(i)}
          />
        ))}
      </div>
    </section>
  );
}

function Slide({ index, active, children }: { index: number; active: boolean; children: ReactNode }) {
  return (
    <div
      className="slide"
      role="tabpanel"
      id={`summary-slide-${index}`}
      aria-labelledby={`summary-tab-${index}`}
      // Off-screen slides stay out of the tab order and away from screen readers.
      inert={!active}>
      {children}
    </div>
  );
}


function PeriodPicker({ value, onChange }: { value: PeriodId; onChange: (p: PeriodId) => void }) {
  return (
    <div className="segmented-tabs period" role="radiogroup" aria-label="Period">
      {PERIODS.map((p) => (
        <button
          key={p.id}
          type="button"
          role="radio"
          aria-checked={value === p.id}
          aria-label={p.months === 1 ? 'This month vs last month' : `Last ${p.months} months`}
          className={value === p.id ? 'active' : ''}
          onClick={() => onChange(p.id)}>
          {p.id}
        </button>
      ))}
    </div>
  );
}

function Overview({ summary }: { summary: Summary }) {
  return (
    <>
      <div className="stats">
        <div className="stat">
          <span className="footnote secondary">Total spent</span>
          <strong className="stat-value num">{formatMoney(summary.total)}</strong>
        </div>
        <div className="stat">
          <span className="footnote secondary">Number of expenses</span>
          <strong className="stat-value num">{summary.count}</strong>
        </div>
        <div className="stat">
          <span className="footnote secondary">Top category</span>
          <strong className="stat-value">
            {summary.topCategories.length === 0 ? '—' : summary.topCategories.map((c) => CATEGORIES[c].label).join(', ')}
          </strong>
        </div>
      </div>
      {summary.total > 0 ? (
        <CategoryBreakdown summary={summary} />
      ) : (
        <p className="secondary">Spending per category will show here.</p>
      )}
    </>
  );
}

function CategoryDonut({ summary }: { summary: Summary }) {
  if (summary.total === 0) return <p className="secondary">Add expenses to see how they split across categories.</p>;
  const rows = CATEGORY_IDS.filter((c) => summary.byCategory[c] > 0).sort(
    (a, b) => summary.byCategory[b] - summary.byCategory[a],
  );
  return (
    <div className="breakdown">
      <div className="breakdown-chart">
        <Donut
          label="Spending by category"
          totalLabel="Total"
          items={rows.map((c) => ({ id: c, label: CATEGORIES[c].label, color: CATEGORIES[c].color, value: summary.byCategory[c] }))}
        />
      </div>
      <ul className="flex">
        {rows.map((c) => (
          <li key={c} className="breakdown-row">
            <span className="dot" style={{ background: CATEGORIES[c].color }} />
            <span className="flex">{CATEGORIES[c].label}</span>
            <span className="footnote secondary num">{Math.round((summary.byCategory[c] / summary.total) * 100)}%</span>
            <strong className="num breakdown-amount">{formatMoney(summary.byCategory[c])}</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}

const periodInfo = (period: PeriodId) => PERIODS.find((p) => p.id === period)!;

/** "₹500 more than last month (+25%)", red when more was spent and green when less. */
function ChangeLine({ comparison, period, current }: { comparison: PeriodComparison; period: PeriodId; current: boolean }) {
  const { change, changeRatio, previousTotal } = comparison;
  const previous = !current && periodInfo(period).months === 1 ? 'the month before' : periodInfo(period).previousLabel;
  if (previousTotal === 0) {
    return <p className="secondary">There&apos;s no spending from {previous} to compare with yet.</p>;
  }
  if (change === 0) return <p className="secondary">The same as {previous}.</p>;
  const pct = changeRatio === null ? '' : ` (${change > 0 ? '+' : '−'}${Math.abs(Math.round(changeRatio * 100))}%)`;
  return (
    <p className={`change ${change > 0 ? 'danger' : 'success'}`}>
      {formatMoney(Math.abs(change))} {change > 0 ? 'more' : 'less'} than {previous}
      {pct}
    </p>
  );
}

/** "₹14.5k", "₹1.2L": short enough to sit on top of a bar. */
function compactMoney(paise: number): string {
  const rupees = paise / 100;
  if (rupees >= 100000) return `₹${(rupees / 100000).toFixed(rupees >= 1000000 ? 0 : 1).replace(/\.0$/, '')}L`;
  if (rupees >= 1000) return `₹${(rupees / 1000).toFixed(rupees >= 10000 ? 0 : 1).replace(/\.0$/, '')}k`;
  return `₹${Math.round(rupees)}`;
}

/** Monthly totals as labelled bars, with the budget as a dashed line. Bars over the budget are red. */
function Trend({
  comparison,
  period,
  budget,
  current,
}: {
  comparison: PeriodComparison;
  period: PeriodId;
  budget: number;
  current: boolean;
}) {
  const bars = comparison.monthly;
  const last = bars[bars.length - 1].month;
  const highest = Math.max(...bars.map((b) => b.total), 0);
  // The budget line only when it fits without squashing the bars.
  const showBudget = budget > 0 && highest > 0 && budget <= highest * 1.6;
  const top = Math.max(highest, showBudget ? budget : 0) * 1.15 || 1;
  const months = periodInfo(period).months;
  const many = bars.length > 6;
  const anyOver = budget > 0 && bars.some((b) => b.total > budget);

  return (
    <>
      <div className="trend-header">
        <strong className="hero-amount small num">{formatMoney(comparison.total)}</strong>
        <span className="footnote secondary">
          {months === 1
            ? current
              ? 'spent this month so far'
              : `spent in ${shortMonth(last, true)}`
            : `spent in the ${months} months to ${shortMonth(last, true)}`}
        </span>
        <ChangeLine comparison={comparison} period={period} current={current} />
      </div>

      <div
        className={`bar-chart${many ? ' many' : ''}`}
        role="img"
        aria-label={bars.map((b) => `${shortMonth(b.month, true)} ${formatMoney(b.total)}`).join(', ')}>
        {showBudget && (
          <div className="budget-line" style={{ bottom: `${(budget / top) * 100}%` }} aria-hidden="true" />
        )}
        {bars.map((b) => {
          const over = budget > 0 && b.total > budget;
          return (
            <div key={b.month} className={`bar-column${b.month === last ? ' latest' : ''}`}>
              {b.total > 0 && <span className="bar-value num">{compactMoney(b.total)}</span>}
              <span
                className={`bar${over ? ' over' : ''}`}
                style={{ height: b.total > 0 ? `max(3px, ${(b.total / top) * 100}%)` : 0 }}
              />
            </div>
          );
        })}
      </div>
      <div className="bar-labels" aria-hidden="true">
        {bars.map((b) => (
          <span key={b.month} className={b.month === last ? 'latest' : ''}>
            {many ? shortMonth(b.month).charAt(0) : shortMonth(b.month)}
          </span>
        ))}
      </div>
      {showBudget && (
        <p className="footnote secondary">
          Dashed line: your monthly budget, {formatMoney(budget)}.{anyOver && ' Red bars went over it.'}
        </p>
      )}
    </>
  );
}

/** Every category, this period against the one before: one line each, with the change. */
function Compare({
  comparison,
  period,
  current,
  month,
}: {
  comparison: PeriodComparison;
  period: PeriodId;
  current: boolean;
  month: string;
}) {
  const { byCategory, previousByCategory } = comparison;
  const rows = CATEGORY_IDS.filter((c) => byCategory[c] > 0 || previousByCategory[c] > 0).sort(
    (a, b) => byCategory[b] - byCategory[a] || previousByCategory[b] - previousByCategory[a],
  );
  if (rows.length === 0) return <p className="secondary">No spending in these periods yet.</p>;

  const months = periodInfo(period).months;
  const currentLabel =
    months === 1 ? (current ? 'This month' : formatMonth(month)) : current ? `Last ${months} months` : `${months} months to ${shortMonth(month, true)}`;
  const previousLabel =
    months === 1 ? (current ? 'Last month' : 'Month before') : months === 12 ? 'Year before' : `${months} months before`;

  return (
    <>
      <div className="compare-totals">
        <div className="stat">
          <span className="footnote secondary">{previousLabel}</span>
          <strong className="num">{formatMoney(comparison.previousTotal)}</strong>
        </div>
        <div className="stat">
          <span className="footnote secondary">{currentLabel}</span>
          <strong className="num">{formatMoney(comparison.total)}</strong>
        </div>
      </div>
      <ChangeLine comparison={comparison} period={period} current={current} />
      <table className="compare-table">
        <thead>
          <tr>
            <th scope="col">Category</th>
            <th scope="col" className="num">
              {previousLabel}
            </th>
            <th scope="col" className="num">
              {currentLabel}
            </th>
            <th scope="col" className="num">
              Change
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((c: CategoryId) => {
            const before = previousByCategory[c];
            const now = byCategory[c];
            const change = now - before;
            const pct = before > 0 ? Math.round((change / before) * 100) : null;
            return (
              <tr key={c}>
                <th scope="row">
                  <span className="dot" style={{ background: CATEGORIES[c].color }} />
                  {CATEGORIES[c].label}
                </th>
                <td className="num secondary">{formatMoney(before)}</td>
                <td className="num">
                  <strong>{formatMoney(now)}</strong>
                </td>
                <td className={`num change-cell ${change > 0 ? 'danger' : change < 0 ? 'success' : 'secondary'}`}>
                  {change === 0 ? '–' : pct === null ? 'New' : `${change > 0 ? '▲' : '▼'} ${Math.abs(pct)}%`}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </>
  );
}
