import {useCallback, useEffect, useState} from 'react';
import {useApi} from '../../api/ApiProvider';
import {HomeData} from '../../api/types';

export type HomeState =
  | {phase: 'loading'}
  | {phase: 'error'}
  | {phase: 'ready'; data: HomeData};

export function useHome() {
  const api = useApi();
  const [state, setState] = useState<HomeState>({phase: 'loading'});

  const load = useCallback(() => {
    let cancelled = false;
    setState({phase: 'loading'});
    api
      .getHome()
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
  }, [api]);

  useEffect(() => load(), [load]);

  const play = useCallback(
    (id: string) => {
      // Audio playback is not wired yet; playing marks the digest as heard.
      setState(prev =>
        prev.phase === 'ready'
          ? {
              phase: 'ready',
              data: {
                ...prev.data,
                digests: prev.data.digests.map(d =>
                  d.id === id ? {...d, played: true} : d,
                ),
              },
            }
          : prev,
      );
      api.markDigestPlayed(id).catch(() => {});
    },
    [api],
  );

  return {state, reload: load, play};
}
