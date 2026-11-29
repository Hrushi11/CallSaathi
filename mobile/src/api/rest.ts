import {
  ApiClient,
  CallDetail,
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
  fetchImpl?: typeof fetch;
};

/**
 * The two settings from mobile/.env. Expo replaces these `process.env`
 * references with their values when it builds the app, so they must be
 * written out in full exactly like this.
 */
const fromBuild = {
  baseUrl: process.env.EXPO_PUBLIC_API_URL,
  token: process.env.EXPO_PUBLIC_API_TOKEN,
};

/** Returns null when the app should run on mock data. */
export function restConfigFromEnv(
  env: {baseUrl?: string; token?: string} = fromBuild,
): {baseUrl: string; token: string} | null {
  return env.baseUrl && env.token
    ? {baseUrl: env.baseUrl, token: env.token}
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
  fetchImpl = fetch,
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

  return {
    ...fallback,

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
