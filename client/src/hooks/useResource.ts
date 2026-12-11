import { useCallback, useEffect, useRef, useState } from 'react';

import { ApiError } from '../api';

type State<T> = { data: T | undefined; error: string | null; loading: boolean };

/**
 * Loads data with `load` whenever `key` changes, and again on `reload()`.
 * Answers that arrive after a newer request started are ignored, so fast typing in the search box
 * can't show results for an older search.
 */
export function useResource<T>(load: () => Promise<T>, key: string) {
  const [state, setState] = useState<State<T>>({ data: undefined, error: null, loading: true });
  const latest = useRef(0);
  const loadRef = useRef(load);
  loadRef.current = load;

  const run = useCallback(() => {
    const request = ++latest.current;
    setState((s) => ({ ...s, loading: true }));
    loadRef.current().then(
      (data) => request === latest.current && setState({ data, error: null, loading: false }),
      (e) =>
        request === latest.current &&
        setState((s) => ({ ...s, loading: false, error: e instanceof ApiError ? e.message : 'Something went wrong.' })),
    );
  }, []);

  useEffect(run, [run, key]);

  return { ...state, reload: run };
}
