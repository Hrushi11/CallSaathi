import {maskNumber} from '../lib/format';
import {demoCalls, manyCalls} from './mockCalls';
import {
  ApiClient,
  CallDetail,
  Digest,
  HomeData,
  Outcome,
  RuleReceipt,
} from './types';

/**
 * One fixture per state in DESIGN_SPEC P-14 to P-17 (Home) and P-20, P-21
 * (Calls: `manyCalls` shows search, `quietToday` has history but nothing today).
 */
export const scenarios = [
  'healthy',
  'firstRun',
  'brokenForwarding',
  'paymentLapsed',
  'offline',
  'outage',
  'loadError',
  'manyCalls',
  'quietToday',
] as const;
export type Scenario = (typeof scenarios)[number];

function todayAt(hour: number, minute: number): string {
  const d = new Date();
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

function digests(): Digest[] {
  return [
    {
      id: 'd3',
      at: todayAt(13, 0),
      lines: [
        'Three calls.',
        'Rahul wants to meet at 7 pm.',
        'Two sales calls declined.',
      ],
      durationSec: 27,
      played: false,
    },
    {
      id: 'd2',
      at: todayAt(11, 0),
      lines: ['One call.', 'Dr Mehta’s clinic confirmed Tuesday at 11.'],
      durationSec: 14,
      played: true,
    },
    {
      id: 'd1',
      at: todayAt(9, 0),
      lines: ['Two calls.', 'Priya asked you to ring back before noon.'],
      durationSec: 16,
      played: true,
    },
  ];
}

function homeFor(scenario: Scenario): HomeData {
  switch (scenario) {
    case 'healthy':
    case 'manyCalls':
      return {status: {kind: 'answering'}, offline: false, digests: digests()};
    case 'firstRun':
    case 'quietToday':
      return {status: {kind: 'answering'}, offline: false, digests: []};
    case 'brokenForwarding':
      return {
        status: {kind: 'forwarding_broken', since: todayAt(9, 12)},
        offline: false,
        digests: digests().slice(0, 1),
      };
    case 'paymentLapsed': {
      const ended = new Date(new Date().getFullYear(), 2, 3, 12).toISOString();
      return {
        status: {kind: 'payment_lapsed', endedOn: ended},
        offline: false,
        digests: digests().slice(0, 1),
      };
    }
    case 'offline':
      return {status: {kind: 'answering'}, offline: true, digests: digests()};
    case 'outage':
      return {
        status: {kind: 'outage'},
        offline: false,
        digests: digests().slice(0, 1),
        lastUpdatedAt: todayAt(11, 4),
      };
    case 'loadError':
      throw new Error('mock: load failed');
  }
}

function callsFor(scenario: Scenario): CallDetail[] {
  switch (scenario) {
    case 'firstRun':
      return [];
    case 'manyCalls':
      return manyCalls();
    case 'quietToday': {
      const startOfToday = new Date();
      startOfToday.setHours(0, 0, 0, 0);
      return demoCalls().filter(c => new Date(c.at) < startOfToday);
    }
    case 'loadError':
      throw new Error('mock: load failed');
    default:
      return demoCalls();
  }
}

function nameFor(call: CallDetail): string {
  if (call.callerName) {
    return call.callerName.split(' ')[0];
  }
  return call.callerNumber ? maskNumber(call.callerNumber) : 'this number';
}

function sentenceFor(outcome: Outcome, call: CallDetail): string {
  const who = nameFor(call);
  switch (outcome) {
    case 'put_through':
      return `${who} will ring your phone from now on`;
    case 'message':
      return `I’ll take a message from ${who} from now on`;
    case 'callback':
      return `I’ll offer ${who} a callback time from now on`;
    case 'declined':
      return `I’ll decline ${who} from now on`;
    case 'scam':
      return `I’ll end calls from ${who}`;
  }
}

/**
 * In-memory client for UI-first development and tests.
 * `delayMs` defaults to 300 so the skeleton never flashes (state catalogue).
 */
export function createMockClient(
  scenario: Scenario = 'healthy',
  delayMs = 300,
): ApiClient {
  const played = new Set<string>();
  const deleted = new Set<string>();
  let nextRule = 1;
  const wait = () =>
    delayMs > 0
      ? new Promise<void>(resolve => setTimeout(resolve, delayMs))
      : Promise.resolve();
  const find = (id: string): CallDetail => {
    const call = callsFor(scenario).find(c => c.id === id);
    if (!call || deleted.has(id)) {
      throw new Error(`mock: no call ${id}`);
    }
    return call;
  };
  const receipt = (sentence: string): RuleReceipt => ({
    ruleId: `r${nextRule++}`,
    sentence,
  });
  return {
    async getHome() {
      await wait();
      const home = homeFor(scenario);
      return {
        ...home,
        digests: home.digests.map(d =>
          played.has(d.id) ? {...d, played: true} : d,
        ),
      };
    },
    async markDigestPlayed(id) {
      played.add(id);
    },
    async getCalls() {
      await wait();
      return callsFor(scenario)
        .filter(c => !deleted.has(c.id))
        .sort((a, b) => b.at.localeCompare(a.at));
    },
    async getCall(id) {
      await wait();
      return find(id);
    },
    async submitCorrection(callId, outcome) {
      return receipt(sentenceFor(outcome, find(callId)));
    },
    async markGenuine(callId) {
      return receipt(`I’ll allow ${nameFor(find(callId))} from now on`);
    },
    async blockCaller(callId) {
      return receipt(`I’ll decline calls from ${nameFor(find(callId))}`);
    },
    async unblockCaller() {},
    async undoRule() {},
    async deleteCall(callId) {
      deleted.add(callId);
    },
    async restoreCall(callId) {
      deleted.delete(callId);
    },
  };
}
