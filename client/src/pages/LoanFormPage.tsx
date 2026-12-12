import { formatMonth, monthOf, today } from '@salary-split/shared/dates';
import {
  lastEmi,
  LOAN_NAME_MAX,
  loanStatus,
  monthlyEmi,
  validateLoan,
  type LoanFieldErrors,
  type LoanInput,
} from '@salary-split/shared/loans';
import { cleanMoneyInput, formatMoney, parseMoney, toInputString } from '@salary-split/shared/money';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';

import { api, ApiError, type LoanView } from '../api';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EmptyState, ErrorMessage } from '../components/Feedback';
import { useResource } from '../hooks/useResource';

type Fields = { name: string; price: string; months: string };

function check(fields: Fields): { input?: LoanInput; errors: LoanFieldErrors } {
  const price = fields.price.trim() === '' ? Number.NaN : (parseMoney(fields.price) ?? Number.NaN);
  const months = fields.months === '' ? Number.NaN : Number(fields.months);
  const result = validateLoan({ name: fields.name, price, months });
  return result.ok ? { input: result.value, errors: {} } : { errors: result.errors };
}

/** Add a product bought on EMI (/emis/new: name, price, tenure) or edit one (/emis/:id/edit). */
export function LoanFormPage() {
  const { id } = useParams();
  const editId = id ? Number(id) : undefined;
  const month = monthOf(today());
  const existing = useResource(() => (editId ? api.getLoan(editId, month) : Promise.resolve(undefined)), String(editId));
  const badId = id !== undefined && !(Number.isSafeInteger(editId) && editId! > 0);

  if (badId || (editId && existing.error)) {
    return (
      <main className="page narrow">
        <EmptyState title="EMI not found">
          <p className="secondary">{badId ? "That link doesn't point to an EMI." : existing.error}</p>
          <Link to="/plan" className="tint">
            Back to Plan
          </Link>
        </EmptyState>
      </main>
    );
  }
  if (editId && !existing.data) return <main className="page narrow secondary">Loading…</main>;
  return <LoanForm key={editId ?? 'new'} loan={existing.data} month={month} />;
}

function LoanForm({ loan, month }: { loan?: LoanView; month: string }) {
  const navigate = useNavigate();
  const [fields, setFields] = useState<Fields>(
    loan ? { name: loan.name, price: toInputString(loan.price), months: String(loan.months) } : { name: '', price: '', months: '' },
  );
  const [submitted, setSubmitted] = useState(false);
  const [serverErrors, setServerErrors] = useState<LoanFieldErrors>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const checked = check(fields);
  const errors: LoanFieldErrors = submitted ? { ...checked.errors, ...serverErrors } : serverErrors;
  const preview = checked.input ? loanStatus({ ...checked.input, startMonth: loan?.startMonth ?? month }, month) : null;
  const set = (key: keyof Fields, value: string) => {
    setFields((f) => ({ ...f, [key]: value }));
    setServerErrors({});
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (!checked.input) {
      const first = (['name', 'price', 'months'] as const).find((k) => checked.errors[k]);
      document.getElementById(`loan-${first}`)?.focus();
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      if (loan) await api.updateLoan(loan.id, checked.input, month);
      else await api.createLoan(checked.input, month);
      navigate('/plan');
    } catch (err) {
      if (err instanceof ApiError) setServerErrors(err.fields);
      setSaveError(err instanceof ApiError ? err.message : 'Could not save the EMI. Please try again.');
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!loan) return;
    setSaving(true);
    try {
      await api.deleteLoan(loan.id);
      navigate('/plan');
    } catch (err) {
      setConfirmingDelete(false);
      setSaveError(err instanceof ApiError ? err.message : 'Could not delete the EMI.');
      setSaving(false);
    }
  };

  const error = (key: keyof Fields) =>
    errors[key] && (
      <p className="field-error" id={`loan-${key}-error`}>
        {errors[key]}
      </p>
    );

  return (
    <main className="page narrow">
      <h1 className="large-title">{loan ? 'Edit EMI' : 'New EMI'}</h1>
      <form className="form" onSubmit={onSubmit} noValidate>
        <div className="form-field">
          <label htmlFor="loan-name">Product name</label>
          <input
            id="loan-name"
            value={fields.name}
            onChange={(e) => set('name', e.target.value)}
            placeholder="e.g. Phone, Laptop"
            maxLength={LOAN_NAME_MAX}
            autoFocus={!loan}
            aria-invalid={!!errors.name}
            aria-describedby={errors.name ? 'loan-name-error' : undefined}
          />
          {error('name')}
        </div>
        <div className="form-field">
          <label htmlFor="loan-price">Product price</label>
          <div className="money-input" data-invalid={!!errors.price}>
            <span className="secondary">₹</span>
            <input
              id="loan-price"
              inputMode="decimal"
              value={fields.price}
              onChange={(e) => set('price', cleanMoneyInput(e.target.value))}
              placeholder="e.g. 60000"
              aria-invalid={!!errors.price}
              aria-describedby={errors.price ? 'loan-price-error' : undefined}
            />
          </div>
          {error('price')}
        </div>
        <div className="form-field">
          <label htmlFor="loan-months">Tenure (months)</label>
          <input
            id="loan-months"
            inputMode="numeric"
            value={fields.months}
            onChange={(e) => set('months', e.target.value.replace(/[^0-9]/g, '').slice(0, 3))}
            placeholder="e.g. 12"
            aria-invalid={!!errors.months}
            aria-describedby={errors.months ? 'loan-months-error' : undefined}
          />
          {error('months')}
        </div>

        {checked.input && preview && (
          <div className="card loan-preview">
            <strong className="title2 num">{formatMoney(monthlyEmi(checked.input))} a month</strong>
            <p className="secondary">
              Blocked in your EMI bucket for {checked.input.months} {checked.input.months === 1 ? 'month' : 'months'}
              {loan ? '' : ', starting this month'}. The last EMI is in {formatMonth(preview.lastMonth)}.
              {lastEmi(checked.input) !== monthlyEmi(checked.input) &&
                ` The final instalment is ${formatMoney(lastEmi(checked.input))}, so the total is exactly ${formatMoney(checked.input.price)}.`}
            </p>
          </div>
        )}

        {saveError && <ErrorMessage message={saveError} />}

        <div className="form-actions">
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving…' : loan ? 'Save changes' : 'Add EMI'}
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => navigate('/plan')} disabled={saving}>
            Cancel
          </button>
          {loan && (
            <button type="button" className="btn btn-danger" onClick={() => setConfirmingDelete(true)} disabled={saving}>
              Delete EMI
            </button>
          )}
        </div>
      </form>

      <ConfirmDialog
        open={confirmingDelete}
        title={`Delete ${loan?.name ?? 'this EMI'}?`}
        message="It will no longer be blocked in your EMI bucket."
        confirmLabel="Delete"
        busy={saving}
        onConfirm={remove}
        onCancel={() => setConfirmingDelete(false)}
      />
    </main>
  );
}
