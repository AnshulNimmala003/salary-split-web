import { mdiCheckCircle } from '@mdi/js';
import { BUCKET_IDS, BUCKETS, DEFAULT_PERCENTS, type BucketId, type Percents } from '@salary-split/shared/buckets';
import { CATEGORIES, CATEGORY_IDS } from '@salary-split/shared/categories';
import { budgetExceedsSalary } from '@salary-split/shared/budget';
import { formatMonth, monthOf, today } from '@salary-split/shared/dates';
import { AMOUNT_MAX, TOO_LARGE } from '@salary-split/shared/expenses';
import { cleanMoneyInput, formatMoney, parseMoney, toInputString } from '@salary-split/shared/money';
import { isValidPercents, totalPercent } from '@salary-split/shared/split';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';

import { api, ApiError, type Overview, type Settings } from '../api';
import { ErrorMessage, Toast } from '../components/Feedback';
import { BucketIcon, Icon } from '../components/Icon';
import { ProgressBar } from '../components/ProgressBar';
import { useResource } from '../hooks/useResource';

const month = monthOf(today());

/** Monthly budget, and the salary split from Salary Split: salary -> five buckets by percentage. */
export function BudgetPage() {
  const data = useResource(() => Promise.all([api.getSettings(), api.getOverview(month)]), month);
  const [notice, setNotice] = useState<string | null>(null);

  if (data.error) return <main className="page"><ErrorMessage message={data.error} onRetry={data.reload} /></main>;
  if (!data.data) return <main className="page secondary">Loading…</main>;

  const [settings, overview] = data.data;
  const saved = (message: string) => {
    setNotice(message);
    data.reload();
  };

  return (
    <main className="page">
      <h1 className="large-title">Budget</h1>
      {notice && <Toast message={notice} onDone={() => setNotice(null)} />}
      {/* Keyed by the saved values, so the forms reset to what was saved. */}
      <BudgetForm key={`b${settings.monthlyBudget}`} settings={settings} overview={overview} onSaved={saved} />
      <SalaryForm key={`s${settings.salary}`} settings={settings} onSaved={saved} />
      {overview.split && <SplitTable split={overview.split} onSaved={saved} hasBudget={settings.monthlyBudget !== null} />}
    </main>
  );
}

type FormProps = { settings: Settings; onSaved: (message: string) => void };

/** Shared save logic: sends the change, shows the server's message on failure. */
function useSave(onSaved: (message: string) => void) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async (changes: Partial<Settings>, message: string) => {
    setSaving(true);
    setError(null);
    try {
      await api.updateSettings(changes);
      onSaved(message);
    } catch (e) {
      const fieldMessage = e instanceof ApiError ? Object.values(e.fields)[0] : undefined;
      setError(fieldMessage ?? (e instanceof ApiError ? e.message : 'Could not save. Please try again.'));
    } finally {
      setSaving(false);
    }
  };
  return { saving, error, setError, save };
}

function BudgetForm({ settings, overview, onSaved }: FormProps & { overview: Overview }) {
  const [input, setInput] = useState(settings.monthlyBudget ? toInputString(settings.monthlyBudget) : '');
  const { saving, error, setError, save } = useSave(onSaved);
  const spent = overview.summary.total;

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const budget = parseMoney(input);
    if (budget === null || budget <= 0) return setError('Enter a budget greater than zero, like 5000.');
    if (budget > AMOUNT_MAX) return setError(TOO_LARGE);
    if (budgetExceedsSalary(budget, settings.salary))
      return setError(`The budget can't be more than your monthly salary (${formatMoney(settings.salary!)}).`);
    save({ monthlyBudget: budget }, 'Monthly budget saved.');
  };
  const typed = parseMoney(input);

  return (
    <section className="card" aria-labelledby="budget-form-heading">
      <div className="stack">
        <h2 id="budget-form-heading" className="headline">
          Monthly spending budget
        </h2>
        <p className="footnote secondary">The most you want to spend each month. You'll be warned at 80% and when you go over.</p>
      </div>
      <form className="inline-form" onSubmit={onSubmit} noValidate>
        <div className="money-input flex" data-invalid={!!error}>
          <span className="secondary">₹</span>
          <input
            inputMode="decimal"
            value={input}
            onChange={(e) => {
              setInput(cleanMoneyInput(e.target.value));
              setError(null);
            }}
            placeholder="5000"
            aria-label="Monthly budget"
            aria-invalid={!!error}
          />
        </div>
        <button type="submit" className="btn btn-primary btn-inline" disabled={saving}>
          {saving ? 'Saving…' : 'Save'}
        </button>
      </form>
      {error && <p className="field-error">{error}</p>}
      {typed !== null && typed > 0 && typed < spent && (
        <p className="footnote danger">
          You've already spent {formatMoney(spent)} in {formatMonth(month)}, so this budget will show you{' '}
          {formatMoney(spent - typed)} over.
        </p>
      )}
      {!error && typed !== null && budgetExceedsSalary(typed, settings.salary) && (
        <p className="footnote danger">
          That's more than your monthly salary of {formatMoney(settings.salary!)}.
          {overview.split && <> Your salary split suggests {formatMoney(overview.split.suggestedBudget)} (Essentials + Guilt-free + EMI).</>}
        </p>
      )}
      {settings.monthlyBudget !== null && (
        <button type="button" className="text-btn left" onClick={() => save({ monthlyBudget: null }, 'Budget removed.')} disabled={saving}>
          Remove budget
        </button>
      )}
    </section>
  );
}

function SalaryForm({ settings, onSaved }: FormProps) {
  const [salaryInput, setSalaryInput] = useState(settings.salary ? toInputString(settings.salary) : '');
  const [percentInputs, setPercentInputs] = useState(() => toInputs(settings.percents));
  const { saving, error, setError, save } = useSave(onSaved);

  const percents = Object.fromEntries(BUCKET_IDS.map((id) => [id, percentInputs[id] === '' ? 0 : Number(percentInputs[id])])) as Percents;
  const total = totalPercent(percents);
  const typedSalary = parseMoney(salaryInput);

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const salary = parseMoney(salaryInput);
    if (salary === null || salary <= 0) return setError('Enter your monthly salary, greater than zero.');
    if (salary > AMOUNT_MAX) return setError(TOO_LARGE);
    if (budgetExceedsSalary(settings.monthlyBudget, salary))
      return setError(`The salary can't be less than your monthly budget (${formatMoney(settings.monthlyBudget!)}). Lower the budget first.`);
    if (!isValidPercents(percents)) return setError(`The percentages add up to ${total}%. They must add up to 100%.`);
    save({ salary, percents }, 'Salary split saved.');
  };

  return (
    <section className="card" aria-labelledby="salary-heading">
      <div className="stack">
        <h2 id="salary-heading" className="headline">
          Salary split
        </h2>
        <p className="footnote secondary">
          Enter your monthly take-home pay and it's split into five buckets. Food, Travel and Bills come out of
          Essentials; Shopping, Entertainment and Others out of Guilt-free spending.
        </p>
      </div>
      <form className="form" onSubmit={onSubmit} noValidate>
        <div className="form-field">
          <label htmlFor="salary">Monthly salary</label>
          <div className="money-input">
            <span className="secondary">₹</span>
            <input
              id="salary"
              inputMode="decimal"
              value={salaryInput}
              onChange={(e) => {
                setSalaryInput(cleanMoneyInput(e.target.value));
                setError(null);
              }}
              placeholder="50000"
            />
          </div>
          {!error && typedSalary !== null && typedSalary > 0 && budgetExceedsSalary(settings.monthlyBudget, typedSalary) && (
            <p className="footnote danger">
              This is less than your monthly budget ({formatMoney(settings.monthlyBudget!)}). Lower the budget first.
            </p>
          )}
          {typedSalary !== null && typedSalary > 0 && typedSalary !== settings.salary && (
            <p className="footnote secondary">Not saved yet. Click Save salary split below to use it.</p>
          )}
        </div>
        <div className="section-card">
          {BUCKET_IDS.map((id) => (
            <label key={id} className="row">
              <BucketIcon bucket={id} size={29} />
              <span className="flex">{BUCKETS[id].label}</span>
              <input
                className="percent-input num"
                inputMode="numeric"
                value={percentInputs[id]}
                onChange={(e) => {
                  setPercentInputs((p) => ({ ...p, [id]: e.target.value.replace(/[^0-9]/g, '').slice(0, 3) }));
                  setError(null);
                }}
                aria-label={`${BUCKETS[id].label} percent`}
              />
              <span className="secondary">%</span>
            </label>
          ))}
        </div>
        <p className={`footnote ${total === 100 ? 'secondary' : 'danger'}`}>
          {total === 100 ? 'Adds up to 100%.' : `Adds up to ${total}%. It must be exactly 100%.`}
        </p>
        {error && <p className="field-error">{error}</p>}
        <div className="form-actions row-actions-wide">
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving…' : 'Save salary split'}
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => setPercentInputs(toInputs(DEFAULT_PERCENTS))}>
            Reset to 55 / 5 / 10 / 15 / 15
          </button>
        </div>
      </form>
    </section>
  );
}

function toInputs(percents: Percents): Record<BucketId, string> {
  return Object.fromEntries(BUCKET_IDS.map((id) => [id, String(percents[id])])) as Record<BucketId, string>;
}

/** Each bucket's share of the salary and, for the spending buckets, how much of it is used this month. */
function SplitTable({
  split,
  hasBudget,
  onSaved,
}: {
  split: NonNullable<Overview['split']>;
  hasBudget: boolean;
  onSaved: (message: string) => void;
}) {
  const { saving, error, save } = useSave(onSaved);
  // Where a bucket's spending comes from, shown under each bar.
  const sourceOf = (bucket: BucketId) => {
    const categories = CATEGORY_IDS.filter((c) => CATEGORIES[c].bucket === bucket).map((c) => CATEGORIES[c].label);
    if (categories.length > 0) return `${categories.join(', ')}, plus anything else paid from ${BUCKETS[bucket].label}`;
    return `${BUCKETS[bucket].description}. Counts expenses marked "Paid from ${BUCKETS[bucket].label}".`;
  };

  return (
    <section className="stack-lg" aria-labelledby="split-heading">
      <h2 id="split-heading" className="section-header">
        {formatMonth(month)} · {formatMoney(split.salary)} salary
      </h2>
      <div className="section-card">
        {BUCKET_IDS.map((id) => {
          const allocated = split.allocated[id];
          const spent = split.spent[id];
          const left = allocated - spent;
          return (
            <div key={id} className="row">
              <BucketIcon bucket={id} />
              <div className="flex stack">
                <div className="row-baseline">
                  <span className="flex">
                    {BUCKETS[id].label} <span className="secondary footnote">{split.percents[id]}%</span>
                  </span>
                  <span className="num">{formatMoney(allocated)}</span>
                </div>
                <ProgressBar value={allocated > 0 ? spent / allocated : spent > 0 ? 2 : 0} color={BUCKETS[id].color} height={4} />
                <span className={`footnote num ${left < 0 ? 'danger' : 'secondary'}`}>
                  {formatMoney(spent)} spent · {left < 0 ? `${formatMoney(-left)} over` : `${formatMoney(left)} left`}
                </span>
                <span className="footnote secondary">{sourceOf(id)}</span>
                {id === 'emi' && split.emiCommitted > 0 && (
                  <span className={`footnote num ${split.emiCommitted > allocated ? 'danger' : 'secondary'}`}>
                    Your EMI plans need {formatMoney(split.emiCommitted)} a month
                    {split.emiCommitted > allocated
                      ? `, ${formatMoney(split.emiCommitted - allocated)} more than this bucket.`
                      : '.'}{' '}
                    <Link to="/emis" className="tint">
                      See EMIs
                    </Link>
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <div className="card row-card">
        <Icon path={mdiCheckCircle} />
        <div className="flex stack">
          <span>
            Essentials + Guilt-free + EMI = <strong className="num">{formatMoney(split.suggestedBudget)}</strong>
          </span>
          <span className="footnote secondary">Use it as your monthly spending budget{hasBudget ? ' instead' : ''}.</span>
        </div>
        <button
          type="button"
          className="btn btn-secondary btn-inline"
          disabled={saving}
          onClick={() => save({ monthlyBudget: split.suggestedBudget }, 'Budget set from your salary split.')}>
          Use as budget
        </button>
      </div>
      {error && <p className="field-error">{error}</p>}
    </section>
  );
}
