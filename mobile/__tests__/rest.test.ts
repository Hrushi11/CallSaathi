import {createMockClient} from '../src/api/mock';
import {createRestClient, restConfigFromEnv} from '../src/api/rest';

type Call = {
  url: string;
  method: string;
  headers: Record<string, string>;
  body?: string;
};

/** A fetch that records what it was asked and answers from a table. */
function fakeFetch(routes: Record<string, {status?: number; json?: unknown}>) {
  const calls: Call[] = [];
  const impl = (async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    calls.push({
      url,
      method,
      headers: (init?.headers ?? {}) as Record<string, string>,
      body: init?.body as string | undefined,
    });
    const route = routes[`${method} ${url}`] ?? {status: 404};
    const status = route.status ?? 200;
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => route.json,
    } as Response;
  }) as unknown as typeof fetch;
  return {impl, calls};
}

const base = 'http://192.168.1.3:3000';
const client = (routes: Parameters<typeof fakeFetch>[0]) => {
  const f = fakeFetch(routes);
  return {
    api: createRestClient({
      baseUrl: base + '/',
      token: 'app-secret',
      fallback: createMockClient('firstRun', 0),
      fetchImpl: f.impl,
    }),
    calls: f.calls,
  };
};

describe('REST client', () => {
  it('sends the app token and reads calls from the server', async () => {
    const {api, calls} = client({
      [`GET ${base}/v1/calls`]: {
        json: [
          {
            id: 'c1',
            at: '2026-11-29T10:00:00Z',
            outcome: 'message',
            durationSec: 31,
            flags: [],
          },
        ],
      },
    });
    const list = await api.getCalls();
    expect(list).toHaveLength(1);
    expect(list[0].outcome).toBe('message');
    expect(calls[0].url).toBe(`${base}/v1/calls`);
    expect(calls[0].headers.Authorization).toBe('Bearer app-secret');
  });

  it('remembers which digest was played for this run of the app', async () => {
    const digest = {
      id: 'today-c1',
      at: '2026-11-29T10:00:00Z',
      lines: ['One call.'],
      durationSec: 3,
      played: false,
    };
    const {api} = client({
      [`GET ${base}/v1/home`]: {
        json: {
          status: {kind: 'answering'},
          offline: false,
          digests: [digest],
          priorityNames: ['Amma'],
        },
      },
    });
    expect((await api.getHome()).digests[0].played).toBe(false);
    await api.markDigestPlayed('today-c1');
    const home = await api.getHome();
    expect(home.digests[0].played).toBe(true);
    expect(home.priorityNames).toEqual(['Amma']);
  });

  it('turns a correction into a rule and can undo it', async () => {
    const {api, calls} = client({
      [`POST ${base}/v1/calls/c1/correction`]: {
        json: {
          ruleId: 'r9',
          sentence: 'Rahul will ring your phone from now on',
        },
      },
      [`DELETE ${base}/v1/rules/r9`]: {status: 204},
    });
    const receipt = await api.submitCorrection('c1', 'put_through');
    expect(receipt).toEqual({
      ruleId: 'r9',
      sentence: 'Rahul will ring your phone from now on',
    });
    expect(JSON.parse(calls[0].body ?? '{}')).toEqual({outcome: 'put_through'});
    expect(calls[0].headers['Content-Type']).toBe('application/json');
    await expect(api.undoRule('r9')).resolves.toBeUndefined();
    expect(calls[1].method).toBe('DELETE');
  });

  it('pauses a rule with PATCH and escapes ids in the path', async () => {
    const {api, calls} = client({
      [`PATCH ${base}/v1/rules/block%3Ab1`]: {status: 204},
    });
    await api.setRuleActive('block:b1', false);
    expect(JSON.parse(calls[0].body ?? '{}')).toEqual({active: false});
  });

  it('rejects when the server says no, so the screen can show its error state', async () => {
    const {api} = client({[`GET ${base}/v1/calls`]: {status: 401}});
    await expect(api.getCalls()).rejects.toThrow('401');
    await expect(api.getRules()).rejects.toThrow('404');
  });

  it('cannot bring back what the server deleted for good', async () => {
    const {api} = client({});
    await expect(api.restoreCall('c1')).rejects.toThrow();
    await expect(api.restoreRule('r1')).rejects.toThrow();
  });

  it('leaves what the backend does not have yet to the fallback', async () => {
    const {api, calls} = client({});
    expect((await api.getTasks()).tasks).toEqual([]);
    expect((await api.getPeople()).priority).toEqual([]);
    expect(calls).toHaveLength(0);
  });
});

describe('restConfigFromEnv', () => {
  it('is null unless both settings are present', () => {
    expect(restConfigFromEnv({})).toBeNull();
    expect(restConfigFromEnv({baseUrl: base, token: ''})).toBeNull();
    expect(restConfigFromEnv({baseUrl: '', token: 't'})).toBeNull();
    expect(restConfigFromEnv({baseUrl: base, token: 't'})).toEqual({
      baseUrl: base,
      token: 't',
    });
  });
});
