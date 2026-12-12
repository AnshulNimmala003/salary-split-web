import { CATEGORIES, CATEGORY_IDS } from '@salary-split/shared/categories';
import { EMI_NAME_MAX, emiStatus, validateEmiPlan, type EmiFieldErrors, type EmiPlanInput } from '@salary-split/shared/emis';
import { cleanMoneyInput, formatMoney, parseMoney, toInputString } from '@salary-split/shared/money';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';

import { api, ApiError, type EmiPlanView } from '../api';
import { EmptyState, ErrorMessage } from '../components/Feedback';
import { CategoryIcon } from '../components/Icon';
import { useResource } from '../hooks/useResource';

type Fields = { name: string; category: string; totalAmount: string; monthlyAmount: string; paidBefore: string };

function fieldsFrom(plan?: EmiPlanView): Fields {
  return plan
    ? {
        name: plan.name,
        category: plan.category,
        totalAmount: toInputString(plan.totalAmount),
        monthlyAmount: toInputString(plan.monthlyAmount),
        paidBefore: String(plan.paidBefore),
      }
    : { name: '', category: '', totalAmount: '', monthlyAmount: '', paidBefore: '0' };
}

/** Turns what was typed into a plan, or a message per field that needs fixing. */
function check(fields: Fields): { input?: EmiPlanInput; errors: EmiFieldErrors } {
  const result = validateEmiPlan({
    name: fields.name,
    category: fields.category,
    totalAmount: parseMoney(fields.totalAmount) ?? Number.NaN,
    monthlyAmount: parseMoney(fields.monthlyAmount) ?? Number.NaN,
    paidBefore: fields.paidBefore === '' ? 0 : Number(fields.paidBefore),
  });
  return result.ok ? { input: result.value, errors: {} } : { errors: result.errors };
}

/** Add an EMI plan (/emis/new) or edit one (/emis/:id/edit). */
export function EmiFormPage() {
  const { id } = useParams();
  const editId = id ? Number(id) : undefined;
  const existing = useResource(() => (editId ? api.getEmi(editId) : Promise.resolve(undefined)), String(editId));
  const badId = id !== undefined && !(Number.isSafeInteger(editId) && editId! > 0);

  if (badId || (editId && existing.error)) {
    return (
      <main className="page narrow">
        <EmptyState title="EMI plan not found">
          <p className="secondary">{badId ? "That link doesn't point to an EMI plan." : existing.error}</p>
          <Link to="/emis" className="tint">
            Back to EMIs
          </Link>
        </EmptyState>
      </main>
    );
  }
  if (editId && !existing.data) return <main className="page narrow secondary">Loading…</main>;
  return <EmiForm key={editId ?? 'new'} plan={existing.data} />;
}

function EmiForm({ plan }: { plan?: EmiPlanView }) {
  const navigate = useNavigate();
  const [fields, setFields] = useState<Fields>(() => fieldsFrom(plan));
  const [errors, setErrors] = useState<EmiFieldErrors>({});
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const update = (key: keyof Fields, value: string) => {
    const next = { ...fields, [key]: value };
    setFields(next);
    if (submitted) setErrors(check(next).errors);
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    const { input, errors } = check(fields);
    setErrors(errors);
    if (!input) {
      const first = (['name', 'category', 'totalAmount', 'monthlyAmount', 'paidBefore'] as const).find((k) => errors[k]);
      document.querySelector<HTMLElement>(first === 'category' ? 'input[name="category"]' : `#${first}`)?.focus();
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      if (plan) await api.updateEmi(plan.id, input);
      else await api.createEmi(input);
      navigate('/emis', { state: { notice: plan ? 'EMI plan updated.' : 'EMI plan added.' } });
    } catch (e) {
      if (e instanceof ApiError && Object.keys(e.fields).length > 0) setErrors(e.fields);
      setSaveError(e instanceof ApiError ? e.message : 'Could not save the plan. Please try again.');
      setSaving(false);
    }
  };

  const error = (key: keyof Fields) =>
    errors[key] && (
      <p className="field-error" id={`${key}-error`}>
        {errors[key]}
      </p>
    );
  const describedBy = (key: keyof Fields) => (errors[key] ? `${key}-error` : undefined);

  // Live preview while typing: total EMIs, how many are left and how much is left to repay.
  const { input } = check(fields);
  const preview = input ? emiStatus(input, plan?.payments) : null;

  return (
    <main className="page narrow">
      <h1 className="large-title">{plan ? 'Edit EMI' : 'New EMI'}</h1>

      <form className="form" onSubmit={onSubmit} noValidate>
        <div className="form-field">
          <label htmlFor="name">What did you buy?</label>
          <input
            id="name"
            value={fields.name}
            onChange={(e) => update('name', e.target.value)}
            placeholder="e.g. Phone"
            maxLength={EMI_NAME_MAX}
            autoFocus={!plan}
            aria-invalid={!!errors.name}
            aria-describedby={describedBy('name')}
          />
          {error('name')}
        </div>

        <fieldset className="form-field" aria-describedby={describedBy('category')}>
          <legend>Category</legend>
          <div className="category-grid">
            {CATEGORY_IDS.map((id) => (
              <label key={id} className={`category-option ${fields.category === id ? 'selected' : ''}`}>
                <input
                  type="radio"
                  name="category"
                  value={id}
                  checked={fields.category === id}
                  onChange={() => update('category', id)}
                />
                <CategoryIcon category={id} size={26} />
                <span>{CATEGORIES[id].label}</span>
              </label>
            ))}
          </div>
          {error('category')}
        </fieldset>

        <div className="form-field">
          <label htmlFor="totalAmount">Total amount</label>
          <div className="money-input" data-invalid={!!errors.totalAmount}>
            <span className="secondary">₹</span>
            <input
              id="totalAmount"
              inputMode="decimal"
              value={fields.totalAmount}
              onChange={(e) => update('totalAmount', cleanMoneyInput(e.target.value))}
              placeholder="60000"
              aria-invalid={!!errors.totalAmount}
              aria-describedby={describedBy('totalAmount') ?? 'totalAmount-help'}
            />
          </div>
          {error('totalAmount') || (
            <p id="totalAmount-help" className="footnote secondary">
              The full amount you'll repay, including any interest.
            </p>
          )}
        </div>

        <div className="form-field">
          <label htmlFor="monthlyAmount">Monthly EMI</label>
          <div className="money-input" data-invalid={!!errors.monthlyAmount}>
            <span className="secondary">₹</span>
            <input
              id="monthlyAmount"
              inputMode="decimal"
              value={fields.monthlyAmount}
              onChange={(e) => update('monthlyAmount', cleanMoneyInput(e.target.value))}
              placeholder="5000"
              aria-invalid={!!errors.monthlyAmount}
              aria-describedby={describedBy('monthlyAmount')}
            />
          </div>
          {error('monthlyAmount')}
        </div>

        <div className="form-field">
          <label htmlFor="paidBefore">EMIs already paid</label>
          <input
            id="paidBefore"
            inputMode="numeric"
            value={fields.paidBefore}
            onChange={(e) => update('paidBefore', e.target.value.replace(/\D/g, '').slice(0, 3))}
            placeholder="0"
            aria-invalid={!!errors.paidBefore}
            aria-describedby={describedBy('paidBefore') ?? 'paidBefore-help'}
          />
          {error('paidBefore') || (
            <p id="paidBefore-help" className="footnote secondary">
              Paid before you started using this app. EMIs you record here are counted automatically.
            </p>
          )}
        </div>

        {preview && (
          <div className="card emi-preview" aria-live="polite">
            <div>
              <span className="footnote secondary">Total EMIs</span>
              <strong className="num">{preview.installments}</strong>
            </div>
            <div>
              <span className="footnote secondary">Remaining</span>
              <strong className="num">{preview.remaining}</strong>
            </div>
            <div>
              <span className="footnote secondary">Left to repay</span>
              <strong className="num">{formatMoney(preview.remainingAmount)}</strong>
            </div>
          </div>
        )}

        {saveError && <ErrorMessage message={saveError} />}

        <div className="form-actions">
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving…' : plan ? 'Save changes' : 'Add EMI'}
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => navigate('/emis')} disabled={saving}>
            Cancel
          </button>
        </div>
      </form>
    </main>
  );
}
