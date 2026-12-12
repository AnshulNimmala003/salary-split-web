import { BUCKET_IDS, BUCKETS, DEFAULT_PERCENTS, type BucketId, type Percents } from '@salary-split/shared/buckets';
import { cleanMoneyInput, formatMoney, parseMoney, toInputString } from '@salary-split/shared/money';
import { NAME_MAX } from '@salary-split/shared/settings';
import { isValidPercents, splitSalary, totalPercent } from '@salary-split/shared/split';
import { useState, type FormEvent } from 'react';

import { ApiError, api, type Settings } from '../api';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ErrorMessage } from '../components/Feedback';
import { useSettings } from '../settings';

function toPercentInputs(percents: Percents): Record<BucketId, string> {
  return Object.fromEntries(BUCKET_IDS.map((id) => [id, String(percents[id])])) as Record<BucketId, string>;
}

/** Settings: name, monthly salary and the split percentages. */
export function SettingsPage() {
  const { settings, reload } = useSettings();
  const [confirmingReset, setConfirmingReset] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  if (!settings) return null;

  return (
    <main className="page wide settings-page">
      <h1 className="large-title">Settings</h1>
      <div className="columns">
        <div className="column">
          <NameCard settings={settings} />
          <SalaryCard settings={settings} />
        </div>
        <div className="column">
          <PercentsCard settings={settings} />
        </div>
      </div>
      <section className="card data-card" aria-labelledby="data-heading">
        <h2 id="data-heading" className="title2">
          Your data
        </h2>
        <p className="secondary">
          Everything is stored on this device. Clearing it deletes your name, salary, budget, EMIs and every
          expense.
        </p>
        {resetError && <ErrorMessage message={resetError} />}
        <button type="button" className="btn btn-danger" onClick={() => setConfirmingReset(true)}>
          Clear all data
        </button>
      </section>
      <ConfirmDialog
        open={confirmingReset}
        title="Clear all data?"
        message="This deletes your name, salary, budget, EMIs and every expense. It can't be undone."
        confirmLabel="Clear"
        onConfirm={async () => {
          setConfirmingReset(false);
          try {
            await api.clearAll();
            reload();
          } catch (e) {
            setResetError(e instanceof ApiError ? e.message : 'Could not clear your data.');
          }
        }}
        onCancel={() => setConfirmingReset(false)}
      />
    </main>
  );
}

/** Saves one setting and shows "Saved" until it changes again. */
function useSave() {
  const { update } = useSettings();
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const save = async (changes: Partial<Settings>, field: keyof Settings) => {
    setSaving(true);
    setError(null);
    try {
      await update(changes);
      setSaved(true);
    } catch (e) {
      setError(e instanceof ApiError ? (e.fields[field] ?? e.message) : 'Could not save. Please try again.');
    }
    setSaving(false);
  };
  return { saved, error, saving, save, changed: () => (setSaved(false), setError(null)) };
}

function NameCard({ settings }: { settings: Settings }) {
  const [name, setName] = useState(settings.name);
  const s = useSave();
  const changed = name.trim() !== settings.name;
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (changed) s.save({ name }, 'name');
  };
  return (
    <form className="card" onSubmit={onSubmit} noValidate aria-labelledby="name-heading">
      <h2 id="name-heading" className="title2">
        Your name
      </h2>
      <div className="form-field">
        <label htmlFor="name">Shown in the greeting on Home</label>
        <input
          id="name"
          value={name}
          maxLength={NAME_MAX}
          autoComplete="given-name"
          placeholder="e.g. Anshul"
          onChange={(e) => {
            setName(e.target.value);
            s.changed();
          }}
        />
        {s.error && <p className="field-error">{s.error}</p>}
      </div>
      <button type="submit" className="btn btn-primary" disabled={!changed || s.saving}>
        {s.saved && !changed ? 'Saved' : 'Save name'}
      </button>
    </form>
  );
}

function SalaryCard({ settings }: { settings: Settings }) {
  const [input, setInput] = useState(settings.salary !== null ? toInputString(settings.salary) : '');
  const s = useSave();
  const parsed = parseMoney(input);
  const valid = parsed !== null && parsed > 0;
  const changed = valid && parsed !== settings.salary;
  const invalid = input.trim() !== '' && !valid;
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (changed) s.save({ salary: parsed }, 'salary');
  };
  return (
    <form className="card" onSubmit={onSubmit} noValidate aria-labelledby="salary-heading">
      <h2 id="salary-heading" className="title2">
        Monthly salary
      </h2>
      <div className="form-field">
        <label htmlFor="salary">Take-home pay each month</label>
        <div className="money-input" data-invalid={invalid || !!s.error}>
          <span className="secondary">₹</span>
          <input
            id="salary"
            inputMode="decimal"
            value={input}
            onChange={(e) => {
              setInput(cleanMoneyInput(e.target.value));
              s.changed();
            }}
            aria-invalid={invalid}
          />
        </div>
        {(invalid || s.error) && <p className="field-error">{s.error ?? 'Enter a salary more than zero.'}</p>}
      </div>
      <button type="submit" className="btn btn-primary" disabled={!changed || s.saving}>
        {s.saved && !changed ? 'Saved' : 'Save salary'}
      </button>
    </form>
  );
}

function PercentsCard({ settings }: { settings: Settings }) {
  const [inputs, setInputs] = useState(() => toPercentInputs(settings.percents));
  const s = useSave();
  const draft = Object.fromEntries(BUCKET_IDS.map((id) => [id, inputs[id] === '' ? 0 : Number(inputs[id])])) as Percents;
  const total = totalPercent(draft);
  const valid = isValidPercents(draft);
  const changed = BUCKET_IDS.some((id) => draft[id] !== settings.percents[id]);
  // While the total isn't 100% show each bucket's plain share, so no bucket soaks up the difference.
  const preview = valid
    ? splitSalary(settings.salary ?? 0, draft)
    : (Object.fromEntries(BUCKET_IDS.map((id) => [id, Math.floor(((settings.salary ?? 0) * draft[id]) / 100)])) as Percents);

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (valid && changed) s.save({ percents: draft }, 'percents');
  };

  return (
    <form className="card" onSubmit={onSubmit} noValidate aria-labelledby="percents-heading">
      <h2 id="percents-heading" className="title2">
        Split percentages
      </h2>
      <p className="secondary">How your salary is divided. They must add up to 100%.</p>
      <ul className="stack-lg">
        {BUCKET_IDS.map((id) => (
          <li key={id} className="percent-row">
            <span className="dot" style={{ background: BUCKETS[id].color }} />
            <label htmlFor={`percent-${id}`} className="flex stack">
              <span>{BUCKETS[id].label}</span>
              <span className="footnote secondary num">{formatMoney(preview[id])}</span>
            </label>
            <input
              id={`percent-${id}`}
              className="percent-input num"
              inputMode="numeric"
              value={inputs[id]}
              onChange={(e) => {
                setInputs((p) => ({ ...p, [id]: e.target.value.replace(/[^0-9]/g, '').slice(0, 3) }));
                s.changed();
              }}
            />
            <span>%</span>
          </li>
        ))}
      </ul>
      <p style={{ fontWeight: 700 }} className={`${total === 100 ? 'success' : 'danger'}`} aria-live="polite">
        Total: {total}%{total !== 100 && ` (${total < 100 ? `${100 - total}% left` : `${total - 100}% too much`})`}
      </p>
      {s.error && <p className="field-error">{s.error}</p>}
      <div className="form-actions">
        <button type="submit" className="btn btn-primary" disabled={!valid || !changed || s.saving}>
          {s.saved && !changed ? 'Saved' : 'Save percentages'}
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => {
            setInputs(toPercentInputs(DEFAULT_PERCENTS));
            s.save({ percents: DEFAULT_PERCENTS }, 'percents');
          }}>
          Reset to 55 / 5 / 10 / 15 / 15
        </button>
      </div>
    </form>
  );
}
