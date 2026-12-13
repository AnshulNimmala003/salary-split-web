import { mdiCalendarRange, mdiCheck, mdiChevronDown } from '@mdi/js';
import { today } from '@salary-split/shared/dates';
import { describeRange, presetRange, RANGE_PRESETS, type DateRange } from '@salary-split/shared/ranges';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';

import { Icon } from './Icon';

/**
 * The date range for the whole Home page: a button showing the current range, opening a menu of presets
 * (This month, Last 3 months…) and custom From/To dates.
 */
export function DateRangePicker({ value, onChange }: { value: DateRange; onChange: (range: DateRange) => void }) {
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState(value.from);
  const [to, setTo] = useState(value.to);
  const root = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const error = from && to && from > to ? 'The end date must be on or after the start date.' : null;

  // Close on a click outside or Escape; start the custom fields from the current range each time it opens.
  useEffect(() => {
    if (!open) return;
    setFrom(value.from);
    setTo(value.to);
    const onPointer = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, value.from, value.to]);

  const pick = (range: DateRange) => {
    onChange(range);
    setOpen(false);
  };

  const applyCustom = (e: FormEvent) => {
    e.preventDefault();
    if (error) return;
    pick({ preset: 'custom', from, to });
  };

  return (
    <div className="range-picker" ref={root}>
      <button
        type="button"
        className="range-button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((o) => !o)}>
        <Icon path={mdiCalendarRange} size={18} />
        <span>{describeRange(value)}</span>
        <Icon path={mdiChevronDown} size={18} />
      </button>

      {open && (
        <div className="range-menu" id={menuId} role="dialog" aria-label="Date range">
          <ul className="range-presets">
            {RANGE_PRESETS.filter((p) => p.id !== 'custom').map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  className={value.preset === p.id ? 'selected' : ''}
                  aria-pressed={value.preset === p.id}
                  onClick={() => pick(presetRange(p.id, today()))}>
                  <span>{p.label}</span>
                  {value.preset === p.id && <Icon path={mdiCheck} size={18} />}
                </button>
              </li>
            ))}
          </ul>
          <form className="range-custom" onSubmit={applyCustom} noValidate>
            <span className="footnote secondary">Custom dates</span>
            <div className="date-range">
              <label className="control">
                <span className="footnote secondary">From</span>
                <input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} />
              </label>
              <label className="control">
                <span className="footnote secondary">To</span>
                <input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />
              </label>
            </div>
            {error && (
              <p className="field-error" role="alert">
                {error}
              </p>
            )}
            <button type="submit" className="btn btn-primary" disabled={!!error || (!from && !to)}>
              Apply dates
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
