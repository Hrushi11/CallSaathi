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

/** Every handled call ends in exactly one of these (SCR-5). */
export type Outcome =
  'put_through' | 'message' | 'callback' | 'declined' | 'scam';

export type CallFlag =
  /** Handled by the recorded greeting because the service was down. */
  | 'degraded'
  /** The user's phone was off or out of coverage. */
  | 'unreachable'
  /** The caller objected to recording. */
  | 'audio_not_kept'
  /** Guarded put-through: the agent stayed on the line and cut in. */
  | 'guarded'
  /** The caller spoke a language the agent does not support yet. */
  | 'language_unsupported';

/** A local asset id (mock) or a signed URL (app-api). */
export type AudioRef = number | string;

export type CallSummary = {
  id: string;
  at: string;
  /** Contact name when the number is saved. */
  callerName?: string;
  /** E.164. Absent when the network withheld it. */
  callerNumber?: string;
  outcome: Outcome;
  /** Set when the scam detector flagged the call. */
  scamTier?: 'likely' | 'suspicious';
  /** Special cases drawn differently from an ordinary flag (P-23). */
  scamVariant?: 'impersonation' | 'institution';
  category?: 'sales';
  /** One line, in the user's language. Never invents detail (MSG-8). */
  gist?: string;
  durationSec: number;
  audio?: AudioRef;
  /** The caller's language, when it is not the user's. */
  language?: {own: string; english: string};
  flags: CallFlag[];
};

export type TranscriptSegment = {text: string; uncertain?: boolean};
export type TranscriptTurn = {
  speaker: 'agent' | 'caller';
  segments: TranscriptSegment[];
};

export type CallDetail = CallSummary & {
  /** How the caller is labelled in the transcript. */
  callerLabel: string;
  /** English name of the user's own language, for the summary tab. */
  userLanguage: string;
  message?: {
    who?: string;
    body?: string;
    /** ISO time or deadline the caller mentioned. */
    when?: string;
    /** A different number to ring back, E.164. */
    callbackNumber?: string;
    callbackSameNumber?: boolean;
  };
  /** In the user's language. */
  transcript?: TranscriptTurn[];
  /** The caller's own words, when the call was in another language. */
  originalTranscript?: TranscriptTurn[];
  scam?: {
    claimed: string;
    askedFor: string;
    blockedUntil?: string;
    /** The saved contact the caller claimed to be (SCM-10). */
    savedContact?: {name: string; number: string};
  };
};

/** A rule created by a tap. `sentence` is the rule in plain words. */
export type RuleReceipt = {ruleId: string; sentence: string};

export interface ApiClient {
  getHome(): Promise<HomeData>;
  markDigestPlayed(id: string): Promise<void>;
  /** Newest first, within the retention window. */
  getCalls(): Promise<CallSummary[]>;
  getCall(id: string): Promise<CallDetail>;
  /** "What should I have done?" The correction becomes a rule (SCR-10). */
  submitCorrection(callId: string, outcome: Outcome): Promise<RuleReceipt>;
  /** "This was real": allow a flagged number (SCM-9). */
  markGenuine(callId: string): Promise<RuleReceipt>;
  blockCaller(callId: string): Promise<RuleReceipt>;
  unblockCaller(callId: string): Promise<void>;
  undoRule(ruleId: string): Promise<void>;
  deleteCall(callId: string): Promise<void>;
  restoreCall(callId: string): Promise<void>;
}
