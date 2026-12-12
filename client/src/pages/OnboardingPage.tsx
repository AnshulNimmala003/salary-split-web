import { BUCKET_IDS, BUCKETS, DEFAULT_PERCENTS } from '@salary-split/shared/buckets';
import { cleanMoneyInput, parseMoney } from '@salary-split/shared/money';
import { NAME_MAX } from '@salary-split/shared/settings';
import { useState, type FormEvent } from 'react';

import { ApiError } from '../api';
import { ErrorMessage } from '../components/Feedback';
import { useSettings } from '../settings';

/** First run: the user's name and monthly salary, then the app opens on Home. */
export function OnboardingPage() {
  const { update } = useSettings();
  const [name, setName] = useState('');
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const salary = parseMoney(input);
  const valid = salary !== null && salary > 0;

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    try {
      await update({ name, salary });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save. Please try again.');
    }
  };

  return (
    <main className="page narrow onboarding">
      <h1 className="large-title">Salary Split</h1>
      <p className="secondary">Enter your monthly take-home salary and we&apos;ll split it into five buckets:</p>
      <ul className="stack">
        {BUCKET_IDS.map((id) => (
          <li key={id} className="percent-row">
            <span className="dot" style={{ background: BUCKETS[id].color }} />
            <span className="flex">{BUCKETS[id].label}</span>
            <strong>{DEFAULT_PERCENTS[id]}%</strong>
          </li>
        ))}
      </ul>
      <form className="form" onSubmit={onSubmit} noValidate>
        <div className="form-field">
          <label htmlFor="onboarding-name">Your name</label>
          <input
            id="onboarding-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Anshul"
            maxLength={NAME_MAX}
            autoComplete="given-name"
            autoFocus
          />
        </div>
        <div className="form-field">
          <label htmlFor="onboarding-salary">Monthly salary</label>
          <div className="money-input">
            <span className="secondary">₹</span>
            <input
              id="onboarding-salary"
              inputMode="decimal"
              value={input}
              onChange={(e) => setInput(cleanMoneyInput(e.target.value))}
              placeholder="e.g. 50000"
            />
          </div>
        </div>
        {error && <ErrorMessage message={error} />}
        <button type="submit" className="btn btn-primary" disabled={!valid}>
          Continue
        </button>
        <p className="footnote secondary">You can change your name, salary and the percentages later in Settings.</p>
      </form>
    </main>
  );
}
