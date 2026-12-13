import { mdiArrowRight, mdiLockOutline } from '@mdi/js';
import { BUCKET_IDS, BUCKETS, type BucketId } from '@salary-split/shared/buckets';
import { CATEGORIES, CATEGORY_IDS } from '@salary-split/shared/categories';
import { formatMonth, monthOf, today } from '@salary-split/shared/dates';
import { cleanMoneyInput, formatMoney, parseMoney, toInputString } from '@salary-split/shared/money';
import type { SurplusBucket } from '@salary-split/shared/settings';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';

import type { Savings } from '@salary-split/shared/budget';

import { api, ApiError, type LoanView, type Overview } from '../api';
import { Chip } from '../components/Chip';
import { Donut } from '../components/Donut';
import { EmptyState, ErrorMessage } from '../components/Feedback';
import { BucketIcon, CategoryIcon, Icon } from '../components/Icon';
import { useResource } from '../hooks/useResource';
import { useSettings } from '../settings';

const SURPLUS_OPTIONS: SurplusBucket[] = ['shortTerm', 'longTerm'];

/** Plan the month around the salary: the bucket split, unused EMI money, EMIs, the budget and the categories. */
export function PlanPage() {
  const { settings, update } = useSettings();
  const month = monthOf(today());
  const overview = useResource(() => api.getOverview(month), `${month}-${JSON.stringify(settings)}`);
  const loans = useResource(() => api.listLoans(month), month);

  if (!settings) return null;
  const salary = settings.salary ?? 0;

  return (
    <main className="page wide">
      <header className="greeting">
        <h1 className="large-title">Plan</h1>
        <p className="secondary">
          Your {formatMoney(salary)} salary, split for {formatMonth(month)}.
        </p>
      </header>

      {overview.error && <ErrorMessage message={overview.error} onRetry={overview.reload} />}
      {overview.data && (
        <SplitCard
          overview={overview.data}
          salary={salary}
          percents={settings.percents}
          surplusTo={settings.surplusTo}
          loans={loans.data?.loans ?? []}
        />
      )}

      <div className="columns">
        <div className="column">
          <EmiSection loans={loans.data?.loans} error={loans.error} onRetry={loans.reload} />
          {overview.data && (
            <SurplusCard
              overview={overview.data}
              emiPercent={settings.percents.emi}
              value={settings.surplusTo}
              onChange={async (surplusTo) => {
                await update({ surplusTo });
                overview.reload();
              }}
            />
          )}
        </div>

        <div className="column">
          {overview.data && (
            <BudgetEditor
              key={settings.monthlyBudget ?? 'suggested'}
              current={settings.monthlyBudget}
              suggested={overview.data.suggestedBudget}
              onSaved={overview.reload}
            />
          )}
          {overview.data?.savings && <SavingsCard savings={overview.data.savings} />}
        </div>
      </div>

      <section className="card" aria-labelledby="categories-heading">
        <h2 id="categories-heading" className="title2">
          Spending categories
        </h2>
        <p className="secondary">
          Each expense goes into a bucket automatically, based on its category. You can pick another bucket when adding
          an expense.
        </p>
        <ul className="stack-lg category-map">
          {CATEGORY_IDS.map((c) => {
            const bucket = CATEGORIES[c].bucket;
            return (
              <li key={c} className="map-row">
                <CategoryIcon category={c} size={32} />
                <span className="flex">{CATEGORIES[c].label}</span>
                <span className="secondary">
                  <Icon path={mdiArrowRight} size={16} />
                </span>
                <span className="dot" style={{ background: BUCKETS[bucket].color }} />
                <span className="secondary">{BUCKETS[bucket].label}</span>
              </li>
            );
          })}
        </ul>
      </section>
    </main>
  );
}

function SplitCard({
  overview,
  salary,
  percents,
  surplusTo,
  loans,
}: {
  overview: Overview;
  salary: number;
  percents: Record<BucketId, number>;
  surplusTo: SurplusBucket;
  loans: LoanView[];
}) {
  const { buckets, emiDue, surplus } = overview.allocation;
  const due = loans.filter((l) => l.status.dueThisMonth > 0).length;

  const note = (id: BucketId): string => {
    if (id === 'emi')
      return emiDue === 0 ? 'No EMIs this month' : `Blocked for ${due} ${due === 1 ? 'EMI' : 'EMIs'} this month`;
    if (id === surplusTo && surplus > 0) return `${percents[id]}% + ${formatMoney(surplus)} unused EMI share`;
    return `${percents[id]}% · ${BUCKETS[id].description}`;
  };

  return (
    <section className="card split-card" aria-labelledby="split-heading">
      <div className="card-header">
        <h2 id="split-heading" className="title2">
          Salary split
        </h2>
        <Link to="/settings" className="tint">
          Change split
        </Link>
      </div>
      <div className="split-body">
        <div className="split-chart">
          <Donut
            label="Salary split"
            totalLabel="Salary"
            items={BUCKET_IDS.map((id) => ({
              id,
              label: BUCKETS[id].label,
              color: BUCKETS[id].color,
              value: buckets[id],
            }))}
          />
        </div>
        <ul className="split-buckets" aria-label="Buckets">
          {BUCKET_IDS.map((id) => (
            <li key={id} className="row">
              <BucketIcon bucket={id} size={36} />
              <div className="flex stack">
                <span>{BUCKETS[id].label}</span>
                <span className="footnote secondary">{note(id)}</span>
              </div>
              {id === 'emi' && emiDue > 0 && (
                <span className="secondary" title="Blocked for EMIs">
                  <Icon path={mdiLockOutline} size={16} label="Blocked" />
                </span>
              )}
              <div className="right stack">
                <strong className="num">{formatMoney(buckets[id])}</strong>
                <span className="footnote secondary num">{formatMoney(overview.spentByBucket[id])} used</span>
              </div>
            </li>
          ))}
        </ul>
      </div>
      {salary === 0 && <p className="secondary">Add your salary in Settings to see the split.</p>}
    </section>
  );
}

function SurplusCard({
  overview,
  emiPercent,
  value,
  onChange,
}: {
  overview: Overview;
  emiPercent: number;
  value: SurplusBucket;
  onChange: (v: SurplusBucket) => void;
}) {
  const { emiShare, emiDue, surplus, shortfall, emiOverSalary } = overview.allocation;
  return (
    <section className="card" aria-labelledby="surplus-heading">
      <h2 id="surplus-heading" className="title2">
        Unused EMI money
      </h2>
      <p className="secondary">
        Your EMI share is {formatMoney(emiShare)} ({emiPercent}%).{' '}
        {emiOverSalary
          ? `Your EMIs (${formatMoney(emiDue)}) are more than your whole salary.`
          : shortfall > 0
            ? `Your EMIs need ${formatMoney(shortfall)} more, so it is taken from the other buckets.`
            : emiDue === 0
              ? 'You have no EMIs, so all of it goes to the bucket you pick.'
              : `EMIs use ${formatMoney(emiDue)}; the other ${formatMoney(surplus)} goes to the bucket you pick.`}
      </p>
      <div className="chips" role="radiogroup" aria-label="Where unused EMI money goes">
        {SURPLUS_OPTIONS.map((id) => (
          <Chip
            key={id}
            label={BUCKETS[id].label}
            color={BUCKETS[id].color}
            selected={value === id}
            onSelect={() => onChange(id)}
          />
        ))}
      </div>
    </section>
  );
}

function EmiSection({
  loans,
  error,
  onRetry,
}: {
  loans: LoanView[] | undefined;
  error: string | null;
  onRetry: () => void;
}) {
  const active = loans?.filter((l) => !l.status.done || l.status.dueThisMonth > 0) ?? [];
  const finished = loans?.filter((l) => !active.includes(l)) ?? [];

  return (
    <section className="stack-lg" aria-labelledby="emis-heading">
      <div className="list-heading">
        <h2 id="emis-heading" className="title2">
          EMIs
        </h2>
        <Link to="/emis/new" className="tint">
          Add EMI
        </Link>
      </div>
      {error && <ErrorMessage message={error} onRetry={onRetry} />}
      {loans &&
        (active.length === 0 ? (
          <EmptyState title="No EMIs">
            <p className="secondary">
              Add a product bought on EMI with its price and tenure, and its monthly instalment is blocked in the EMI
              bucket until it ends.
            </p>
            <Link to="/emis/new" className="btn btn-secondary">
              Add EMI
            </Link>
          </EmptyState>
        ) : (
          <>
            <ul className="section-card">
              {active.map((l) => (
                <li key={l.id}>
                  <Link
                    to={`/emis/${l.id}/edit`}
                    className="row row-link"
                    aria-label={`${l.name}, ${formatMoney(l.monthly)} a month. Edit`}>
                    <BucketIcon bucket="emi" size={36} />
                    <div className="flex stack">
                      <span className="ellipsis">{l.name}</span>
                      <span className="footnote secondary">
                        {l.status.dueThisMonth === 0
                          ? `Starts ${formatMonth(l.startMonth)}`
                          : `EMI ${l.status.paid} of ${l.months} · ${formatMoney(l.status.remaining)} left · ends ${formatMonth(l.status.lastMonth)}`}
                      </span>
                    </div>
                    <strong className="num">{formatMoney(l.status.dueThisMonth || l.monthly)}/mo</strong>
                  </Link>
                </li>
              ))}
            </ul>
            <p className="footnote secondary page-intro">Click an EMI to edit or delete it.</p>
          </>
        ))}
      {finished.length > 0 && (
        <p className="footnote secondary page-intro">Paid off: {finished.map((l) => l.name).join(', ')}.</p>
      )}
    </section>
  );
}

/** The monthly spending budget: the user's own amount, or the suggested Essentials + Guilt-free. */
function BudgetEditor({
  current,
  suggested,
  onSaved,
}: {
  current: number | null;
  suggested: number;
  onSaved: () => void;
}) {
  const { update } = useSettings();
  const [input, setInput] = useState(current !== null ? toInputString(current) : '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const parsed = input.trim() === '' ? null : parseMoney(input);

  const save = async (value: number | null) => {
    setSaving(true);
    setError(null);
    try {
      await update({ monthlyBudget: value });
      onSaved();
    } catch (e) {
      setError(e instanceof ApiError ? (e.fields.monthlyBudget ?? e.message) : 'Could not save the budget.');
    }
    setSaving(false);
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (parsed === null || parsed <= 0) {
      setError('Enter a budget more than zero.');
      return;
    }
    save(parsed);
  };

  return (
    <section className="card" id="budget" aria-labelledby="budget-editor-heading">
      <h2 id="budget-editor-heading" className="title2">
        Monthly budget
      </h2>
      <p className="secondary">
        {current === null
          ? `Using the suggested ${formatMoney(suggested)}: your Essentials and Guilt-free buckets. Set your own below.`
          : `Your budget is ${formatMoney(current)}. The suggested amount is ${formatMoney(suggested)}.`}
      </p>
      <form className="stack-lg" onSubmit={onSubmit} noValidate>
        <div className="form-field">
          <label htmlFor="monthly-budget">Budget for each month</label>
          <div className="money-input" data-invalid={!!error}>
            <span className="secondary">₹</span>
            <input
              id="monthly-budget"
              inputMode="decimal"
              value={input}
              placeholder={toInputString(suggested)}
              onChange={(e) => {
                setInput(cleanMoneyInput(e.target.value));
                setError(null);
              }}
              aria-invalid={!!error}
              aria-describedby={error ? 'budget-error' : undefined}
            />
          </div>
          {error && (
            <p className="field-error" id="budget-error">
              {error}
            </p>
          )}
        </div>
        <div className="form-actions">
          <button
            type="submit"
            className="btn btn-primary"
            disabled={saving || input.trim() === '' || parsed === current}>
            Save budget
          </button>
          {current !== null && (
            <button type="button" className="btn btn-secondary" disabled={saving} onClick={() => save(null)}>
              Use suggested
            </button>
          )}
        </div>
      </form>
    </section>
  );
}

/**
 * What's left of the salary this month: salary − spending − EMIs. Budget that isn't spent counts as saved,
 * since it never left the account.
 */
function SavingsCard({ savings }: { savings: Savings }) {
  const over = savings.saved < 0;
  return (
    <section className="card savings-card" aria-labelledby="savings-heading">
      <h2 id="savings-heading" className="title2">
        Saved this month
      </h2>
      <dl className="savings-sum num">
        <div>
          <dt>Salary</dt>
          <dd>{formatMoney(savings.salary)}</dd>
        </div>
        <div>
          <dt>Spent so far</dt>
          <dd>− {formatMoney(savings.spent)}</dd>
        </div>
        <div>
          <dt>EMIs</dt>
          <dd>− {formatMoney(savings.emis)}</dd>
        </div>
        <div className={`savings-total ${over ? 'danger' : 'success'}`}>
          <dt>{over ? 'Over your salary' : 'Saved so far'}</dt>
          <dd>{formatMoney(Math.abs(savings.saved))}</dd>
        </div>
      </dl>
      <p className="footnote secondary">
        {over
          ? 'Spending and EMIs came to more than your salary this month.'
          : "What's left of your salary after this month's spending and EMIs, including budget you haven't spent. It goes down as you spend."}
      </p>
    </section>
  );
}
