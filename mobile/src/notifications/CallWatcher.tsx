import {useEffect} from 'react';
import {useApi} from '../api/ApiProvider';
import {maskNumber} from '../lib/format';
import {callHandled} from './content';
import {setupNotifications, showNotification} from './system';

type Props = {
  /** How often to ask the server for calls. */
  everyMs?: number;
  notify?: typeof showNotification;
};

/**
 * On real data, tells the user when the agent has handled a call. Nothing
 * pushes to the phone in the prototype, so the app asks the server every
 * few seconds while it is open and raises a local notification for each
 * call it has not seen. Calls already there when the app opens are not
 * announced.
 */
export function CallWatcher({
  everyMs = 15000,
  notify = showNotification,
}: Props) {
  const api = useApi();
  useEffect(() => {
    if (!api.live) {
      return;
    }
    let seen: Set<string> | null = null;
    let stopped = false;
    const look = async () => {
      try {
        const calls = await api.getCalls();
        if (stopped) {
          return;
        }
        if (!seen) {
          seen = new Set(calls.map(c => c.id));
          return;
        }
        const known = seen;
        const fresh = calls.filter(c => !known.has(c.id));
        fresh.forEach(c => known.add(c.id));
        // Oldest first, so the newest call is the notification on top.
        for (const c of fresh.reverse()) {
          await notify(
            callHandled({
              id: c.id,
              who:
                c.callerName ??
                (c.callerNumber ? maskNumber(c.callerNumber) : undefined),
              outcome: c.outcome,
              gist: c.gist,
            }),
          );
        }
      } catch {
        // The server is unreachable: look again next time.
      }
    };
    setupNotifications().catch(() => {});
    look().catch(() => {});
    const timer = setInterval(() => {
      look().catch(() => {});
    }, everyMs);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [api, everyMs, notify]);
  return null;
}
