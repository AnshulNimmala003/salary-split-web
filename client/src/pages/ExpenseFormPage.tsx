import { mdiAlert } from '@mdi/js';
import { BUCKET_IDS, BUCKETS } from '@salary-split/shared/buckets';
import { CATEGORIES, CATEGORY_IDS, isCategoryId } from '@salary-split/shared/categories';
import { formatDate, today } from '@salary-split/shared/dates';
import {
  defaultBucket,
  DESCRIPTION_MAX,
  findDuplicate,
  TITLE_MAX,
  validateExpense,
  type Expense,
  type ExpenseInput,
  type FieldErrors,
} from '@salary-split/shared/expenses';
import { cleanMoneyInput, formatMoney, parseMoney, toInputString } from '@salary-split/shared/money';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';

import { api, ApiError } from '../api';
import { EmptyState, ErrorMessage } from '../components/Feedback';
import { BucketIcon, CategoryIcon, Icon } from '../components/Icon';
import { useResource } from '../hooks/useResource';

/** bucket is '' while it should follow the category; set once the user picks one themselves. */
type Fields = { title: string; amount: string; category: string; bucket: string; date: string; description: string };

function fieldsFrom(expense?: Expense): Fields {
  return expense
    ? {
        title: expense.title,
        amount: toInputString(expense.amount),
        category: expense.category,
        bucket: expense.bucket === defaultBucket(expense.category) ? '' : expense.bucket,
        date: expense.date,
        description: expense.description ?? '',
      }
    : { title: '', amount: '', category: '', bucket: '', date: today(), description: '' };
}

/** Turns what was typed into an expense, or a message per field that needs fixing. */
function check(fields: Fields): { input?: ExpenseInput; errors: FieldErrors } {
  const amountText = fields.amount.trim();
  const amount = parseMoney(amountText);
  const result = validateExpense({ ...fields, amount: amount ?? Number.NaN }, today()); // '' bucket = category's
  const errors: FieldErrors = result.ok ? {} : { ...result.errors };
  // A clearer message than "Enter an amount" when something was typed but isn't a number.
  if (amountText.startsWith('-')) errors.amount = 'The amount must be greater than zero.';
  else if (amountText !== '' && amount === null) errors.amount = 'Enter a number with up to two decimals, like 250 or 99.50.';
  return result.ok && Object.keys(errors).length === 0 ? { input: result.value, errors } : { errors };
}

/** Add a new expense (/expenses/new) or edit one (/expenses/:id/edit). */
export function ExpenseFormPage() {
  const { id } = useParams();
  const editId = id ? Number(id) : undefined;
  const existing = useResource(() => (editId ? api.getExpense(editId) : Promise.resolve(undefined)), String(editId));
  // e.g. /expenses/abc/edit: never fall through to an empty "new expense" form.
  const badId = id !== undefined && !(Number.isSafeInteger(editId) && editId! > 0);

  if (badId || (editId && existing.error)) {
    return (
      <main className="page narrow">
        <EmptyState title="Expense not found">
          <p className="secondary">{badId ? "That link doesn't point to an expense." : existing.error}</p>
          <Link to="/" className="tint">
            Back to expenses
          </Link>
        </EmptyState>
      </main>
    );
  }
  if (editId && !existing.data) return <main className="page narrow secondary">Loading…</main>;

  // Keyed so the form starts fresh with the loaded expense's values.
  return <ExpenseForm key={editId ?? 'new'} expense={existing.data} />;
}

function ExpenseForm({ expense }: { expense?: Expense }) {
  const navigate = useNavigate();
  const [fields, setFields] = useState<Fields>(() => fieldsFrom(expense));
  const [errors, setErrors] = useState<FieldErrors>({});
  /** Errors show once the user has tried to save; after that they update as they type. */
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [duplicate, setDuplicate] = useState<Expense | null>(null);

  // Back to where the user came from; to the list if they opened this page directly.
  const goBack = () => ((window.history.state?.idx ?? 0) > 0 ? navigate(-1) : navigate('/'));

  // The bucket shown as selected: the user's choice, otherwise the category's.
  const shownBucket = fields.bucket || (isCategoryId(fields.category) ? defaultBucket(fields.category) : '');

  const update = (key: keyof Fields, value: string) => {
    const next = { ...fields, [key]: value };
    setFields(next);
    setDuplicate(null);
    if (submitted) setErrors(check(next).errors);
  };

  const save = async (input: ExpenseInput) => {
    setSaving(true);
    setSaveError(null);
    try {
      if (expense) await api.updateExpense(expense.id, input);
      else await api.createExpense(input);
      navigate('/', { state: { notice: expense ? 'Expense updated.' : 'Expense added.' } });
    } catch (e) {
      if (e instanceof ApiError && Object.keys(e.fields).length > 0) setErrors(e.fields);
      setSaveError(e instanceof ApiError ? e.message : 'Could not save the expense. Please try again.');
      setSaving(false);
    }
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    const { input, errors } = check(fields);
    setErrors(errors);
    if (!input) {
      // Take the user to the first field that needs fixing.
      const first = (['title', 'amount', 'category', 'date', 'description'] as const).find((key) => errors[key]);
      const target = first === 'category' ? 'input[name="category"]' : `#${first}`;
      document.querySelector<HTMLElement>(target)?.focus();
      return;
    }

    // Same title, amount, category and date as an existing expense? Ask before saving it twice.
    if (!duplicate) {
      setSaving(true); // Blocks a second click while checking, so one click can't save twice.
      try {
        const sameDay = await api.listExpenses({ search: input.title, from: input.date, to: input.date });
        const match = findDuplicate(sameDay.expenses, input, expense?.id);
        if (match) {
          setDuplicate(match);
          setSaving(false);
          return;
        }
      } catch {
        // If the check fails, saving still goes ahead; the server reports any real problem.
      }
    }
    await save(input);
  };

  const error = (key: keyof Fields) =>
    errors[key] && (
      <p className="field-error" id={`${key}-error`}>
        {errors[key]}
      </p>
    );
  const describedBy = (key: keyof Fields) => (errors[key] ? `${key}-error` : undefined);
  const parsedAmount = parseMoney(fields.amount);

  return (
    <main className="page narrow">
      <h1 className="large-title">{expense ? 'Edit expense' : 'New expense'}</h1>

      <form className="form" onSubmit={onSubmit} noValidate>
        <div className="form-field">
          <label htmlFor="title">Title</label>
          <input
            id="title"
            value={fields.title}
            onChange={(e) => update('title', e.target.value)}
            placeholder="e.g. Lunch"
            maxLength={TITLE_MAX}
            autoFocus={!expense}
            aria-invalid={!!errors.title}
            aria-describedby={describedBy('title')}
          />
          {error('title')}
        </div>

        <div className="form-field">
          <label htmlFor="amount">Amount</label>
          <div className="money-input" data-invalid={!!errors.amount}>
            <span className="secondary">₹</span>
            <input
              id="amount"
              inputMode="decimal"
              value={fields.amount}
              onChange={(e) => update('amount', cleanMoneyInput(e.target.value))}
              placeholder="0.00"
              aria-invalid={!!errors.amount}
              aria-describedby={describedBy('amount')}
            />
          </div>
          {error('amount') ||
            (parsedAmount !== null && parsedAmount > 0 && <p className="footnote secondary">{formatMoney(parsedAmount)}</p>)}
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

        <fieldset className="form-field" aria-describedby="bucket-help">
          <legend>Paid from</legend>
          <div className="category-grid">
            {BUCKET_IDS.map((id) => (
              <label key={id} className={`category-option ${shownBucket === id ? 'selected' : ''}`}>
                <input
                  type="radio"
                  name="bucket"
                  value={id}
                  checked={shownBucket === id}
                  onChange={() => update('bucket', id)}
                />
                <BucketIcon bucket={id} size={26} />
                <span>{BUCKETS[id].label}</span>
              </label>
            ))}
          </div>
          <p id="bucket-help" className="footnote secondary">
            Which part of your salary this comes out of. It follows the category unless you change it, e.g. shoes
            bought on instalments: Shopping, paid from EMI.
          </p>
          {error('bucket')}
        </fieldset>

        <div className="form-field">
          <label htmlFor="date">Date</label>
          <input
            id="date"
            type="date"
            value={fields.date}
            max={today()}
            onChange={(e) => update('date', e.target.value)}
            aria-invalid={!!errors.date}
            aria-describedby={describedBy('date')}
          />
          {error('date')}
        </div>

        <div className="form-field">
          <label htmlFor="description">
            Description <span className="secondary">(optional)</span>
          </label>
          <textarea
            id="description"
            rows={3}
            value={fields.description}
            onChange={(e) => update('description', e.target.value)}
            maxLength={DESCRIPTION_MAX}
            placeholder="Any details worth remembering"
            aria-describedby={describedBy('description')}
          />
          <p className="footnote secondary right">
            {fields.description.length}/{DESCRIPTION_MAX}
          </p>
          {error('description')}
        </div>

        {duplicate && (
          <div className="alert alert-warning" role="alert">
            <Icon path={mdiAlert} />
            <div className="flex stack">
              <span>
                You already have “{duplicate.title}” for {formatMoney(duplicate.amount)} on {formatDate(duplicate.date)}.
              </span>
              <span className="footnote">Is this a second, separate expense?</span>
            </div>
          </div>
        )}
        {saveError && <ErrorMessage message={saveError} />}

        <div className="form-actions">
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving…' : duplicate ? 'Yes, save it anyway' : expense ? 'Save changes' : 'Add expense'}
          </button>
          <button type="button" className="btn btn-secondary" onClick={goBack} disabled={saving}>
            Cancel
          </button>
        </div>
      </form>
    </main>
  );
}
