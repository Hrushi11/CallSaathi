import {useCallback, useEffect, useState} from 'react';

export type Load<T> =
  {phase: 'loading'} | {phase: 'error'} | {phase: 'ready'; data: T};

/** Loads once per `fetcher` identity, with a retry that shows loading again. */
export function useLoad<T>(fetcher: () => Promise<T>) {
  const [state, setState] = useState<Load<T>>({phase: 'loading'});
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetcher()
      .then(data => {
        if (!cancelled) {
          setState({phase: 'ready', data});
        }
      })
      .catch(() => {
        if (!cancelled) {
          setState({phase: 'error'});
        }
      });
    return () => {
      cancelled = true;
    };
  }, [fetcher, attempt]);

  const reload = useCallback(() => {
    setState({phase: 'loading'});
    setAttempt(n => n + 1);
  }, []);

  /** Re-fetch without flashing the skeleton, e.g. after a delete. */
  const refresh = useCallback(() => setAttempt(n => n + 1), []);

  return {state, setState, reload, refresh};
}
