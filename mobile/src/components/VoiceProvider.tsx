import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from 'react';
import {useApi} from '../api/ApiProvider';
import {VoiceIntent, VoiceSession} from '../api/types';
import {VoiceOverlay} from './VoiceOverlay';

type Voice = {
  /** Opens the overlay and starts a session with the agent. */
  talk: (intent: VoiceIntent) => void;
  /** Changes each time a session ends, so screens can re-read their data. */
  epoch: number;
};

const VoiceContext = createContext<Voice>({talk: () => {}, epoch: 0});

export function useVoice(): Voice {
  return useContext(VoiceContext);
}

/** Hosts the one voice overlay; any screen can open it with `useVoice().talk`. */
export function VoiceProvider({children}: {children: React.ReactNode}) {
  const api = useApi();
  const [session, setSession] = useState<VoiceSession | null>(null);
  const [epoch, setEpoch] = useState(0);

  const talk = useCallback(
    (intent: VoiceIntent) => setSession(api.openVoiceSession(intent)),
    [api],
  );
  const close = useCallback(() => {
    setSession(current => {
      current?.close();
      return null;
    });
    setEpoch(e => e + 1);
  }, []);

  const value = useMemo(() => ({talk, epoch}), [talk, epoch]);
  return (
    <VoiceContext.Provider value={value}>
      {children}
      <VoiceOverlay session={session} onClose={close} />
    </VoiceContext.Provider>
  );
}
