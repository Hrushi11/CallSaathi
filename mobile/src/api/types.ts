/**
 * Shapes the app reads from app-api. During UI-first development these are
 * served by the mock client; the REST client replaces it without screen changes.
 */

/** Drives the StateLine. There is no neutral or unknown status (US-REC-1). */
export type ServiceStatus =
  | {kind: 'answering'}
  | {kind: 'forwarding_broken'; since: string}
  | {kind: 'payment_lapsed'; endedOn: string}
  | {kind: 'outage'};

export type Digest = {
  id: string;
  /** ISO time the digest was prepared. */
  at: string;
  /** One sentence per line, in the fixed digest order (SUM-6). */
  lines: string[];
  durationSec: number;
  played: boolean;
};

export type HomeData = {
  status: ServiceStatus;
  /** True when the data below came from cache because the device is offline. */
  offline: boolean;
  /** Today's digests, newest first. Empty when nothing has happened (SUM-1). */
  digests: Digest[];
  /** Set when the digests may be stale, e.g. during an outage. */
  lastUpdatedAt?: string;
};

export interface ApiClient {
  getHome(): Promise<HomeData>;
  markDigestPlayed(id: string): Promise<void>;
}
