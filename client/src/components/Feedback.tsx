import { mdiAlertCircle, mdiCheckCircle } from '@mdi/js';
import { useEffect, type ReactNode } from 'react';

import { Icon } from './Icon';

/** A short confirmation ("Expense added") that fades away on its own. */
export function Toast({ message, onDone }: { message: string; onDone: () => void }) {
  useEffect(() => {
    const timer = setTimeout(onDone, 3000);
    return () => clearTimeout(timer);
  }, [message, onDone]);

  return (
    <div className="toast" role="status">
      <Icon path={mdiCheckCircle} />
      {message}
    </div>
  );
}

/** A failed load, with a way to try again. */
export function ErrorMessage({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="alert alert-danger" role="alert">
      <Icon path={mdiAlertCircle} />
      <span className="flex">{message}</span>
      {onRetry && (
        <button type="button" className="text-btn" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}

/** What to show instead of an empty list. */
export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <strong className="headline">{title}</strong>
      {children}
    </div>
  );
}
