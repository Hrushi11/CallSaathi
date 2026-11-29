import {
  ApiClient,
  CallDetail,
  ForwardCondition,
  OnboardingApi,
  CallSummary,
  HomeData,
  Outcome,
  Rule,
  RuleReceipt,
} from './types';

export type RestConfig = {
  /** Where the Go server is, e.g. "http://192.168.1.3:3000". */
  baseUrl: string;
  /** APP_API_TOKEN from the backend's .env. */
  token: string;
  /**
   * Serves everything the backend does not have yet: people, tasks,
   * family, settings, the voice overlay, setup. Pass an empty mock so
   * those screens show their empty states, not invented data.
   */
  fallback: ApiClient;
  /** The number calls are forwarded to, in any common form. */
  agentNumber?: string;
  fetchImpl?: typeof fetch;
  /** How long to wait for the user's test call, and how often to look. */
  testCall?: {timeoutMs: number; everyMs: number};
};

/** The three standard codes that switch conditional forwarding on. */
export function forwardingCode(
  condition: ForwardCondition,
  number: string,
): string {
  switch (condition) {
    case 'busy':
      return `**67*${number}#`;
    case 'no_answer':
      return `**61*${number}**15#`;
    case 'unreachable':
      return `**62*${number}#`;
  }
}

/**
 * The two settings from mobile/.env. Expo replaces these `process.env`
 * references with their values when it builds the app, so they must be
 * written out in full exactly like this.
 */
const fromBuild = {
  baseUrl: process.env.EXPO_PUBLIC_API_URL,
  token: process.env.EXPO_PUBLIC_API_TOKEN,
  agentNumber: process.env.EXPO_PUBLIC_AGENT_NUMBER,
};

/** Returns null when the app should run on mock data. */
export function restConfigFromEnv(
  env: {baseUrl?: string; token?: string; agentNumber?: string} = fromBuild,
): {baseUrl: string; token: string; agentNumber?: string} | null {
  return env.baseUrl && env.token
    ? {baseUrl: env.baseUrl, token: env.token, agentNumber: env.agentNumber}
    : null;
}

/**
 * The real client. Home, Calls and Rules come from the Go server; the
 * rest still comes from `fallback` until the backend grows those parts.
 */
export function createRestClient({
  baseUrl,
  token,
  fallback,
  agentNumber,
  fetchImpl = fetch,
  testCall = {timeoutMs: 120000, everyMs: 2000},
}: RestConfig): ApiClient {
  const root = baseUrl.replace(/\/+$/, '');
  // Which digests have been played is remembered for this run of the app.
  const played = new Set<string>();

  async function request<T>(
    method: string,
    path: string,
    body?: unknown,
  ): Promise<T> {
    const res = await fetchImpl(root + path, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body === undefined ? {} : {'Content-Type': 'application/json'}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!res.ok) {
      throw new Error(`${method} ${path} failed with ${res.status}`);
    }
    return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
  }

  const id = encodeURIComponent;

  // Setup on a real phone. The account steps (code, language, consent) are
  // still simulated; forwarding and the test call are real.
  const onboarding: OnboardingApi = {
    ...fallback.onboarding,
    guided: true,
    // The phone's SIMs cannot be read without native code, so no SIM picker.
    getSims: async () => [],
    manualCode: condition =>
      agentNumber
        ? forwardingCode(condition, agentNumber)
        : fallback.onboarding.manualCode(condition),
    // Waits for a call to reach the agent: the user rings their own number
    // from another phone and declines it. Nothing else proves forwarding.
    async placeTestCall() {
      const since = new Date().toISOString();
      const deadline = Date.now() + testCall.timeoutMs;
      for (;;) {
        try {
          const {reached} = await request<{reached: boolean}>(
            'GET',
            `/v1/forwarding/check?since=${id(since)}`,
          );
          if (reached) {
            return 'success';
          }
        } catch {
          // The server may be briefly unreachable; keep waiting.
        }
        if (Date.now() >= deadline) {
          return 'timeout';
        }
        await new Promise(resolve => setTimeout(resolve, testCall.everyMs));
      }
    },
  };

  return {
    ...fallback,
    onboarding,

    async getHome() {
      const home = await request<HomeData>('GET', '/v1/home');
      return {
        ...home,
        digests: home.digests.map(d =>
          played.has(d.id) ? {...d, played: true} : d,
        ),
      };
    },
    async markDigestPlayed(digestId) {
      played.add(digestId);
    },

    getCalls: () => request<CallSummary[]>('GET', '/v1/calls'),
    getCall: callId => request<CallDetail>('GET', `/v1/calls/${id(callId)}`),
    submitCorrection: (callId, outcome: Outcome) =>
      request<RuleReceipt>('POST', `/v1/calls/${id(callId)}/correction`, {
        outcome,
      }),
    markGenuine: callId =>
      request<RuleReceipt>('POST', `/v1/calls/${id(callId)}/genuine`),
    blockCaller: callId =>
      request<RuleReceipt>('POST', `/v1/calls/${id(callId)}/block`),
    unblockCaller: callId =>
      request<void>('POST', `/v1/calls/${id(callId)}/unblock`),
    undoRule: ruleId => request<void>('DELETE', `/v1/rules/${id(ruleId)}`),
    deleteCall: callId => request<void>('DELETE', `/v1/calls/${id(callId)}`),
    // The server deletes for good, so there is nothing to bring back.
    restoreCall: () =>
      Promise.reject(new Error('a deleted call cannot be restored')),

    getRules: () => request<Rule[]>('GET', '/v1/rules'),
    setRuleActive: (ruleId, active) =>
      request<void>('PATCH', `/v1/rules/${id(ruleId)}`, {active}),
    deleteRule: ruleId => request<void>('DELETE', `/v1/rules/${id(ruleId)}`),
    restoreRule: () =>
      Promise.reject(new Error('a deleted rule cannot be restored')),
  };
}
