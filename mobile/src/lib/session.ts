import {createContext, useContext} from 'react';

type Session = {
  /** The account was deleted: leave the signed-in app and return to setup. */
  onAccountDeleted: () => void;
};

export const SessionContext = createContext<Session>({
  onAccountDeleted: () => {},
});

export function useSession(): Session {
  return useContext(SessionContext);
}
