import {maskNumber} from '../lib/format';
import {demoCalls, manyCalls} from './mockCalls';
import {
  demoBlocked,
  demoFacts,
  demoPeople,
  demoReminders,
  demoRules,
  demoSuggestions,
} from './mockRules';
import {
  ApiClient,
  CallDetail,
  Digest,
  HomeData,
  Outcome,
  Rule,
  RuleReceipt,
  RuleSection,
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
  const empty = scenario === 'firstRun';
  const failing = scenario === 'loadError';
  // Mutable copies, so a change made on one screen shows on the others.
  let rules = empty ? [] : demoRules();
  const removedRules = new Map<string, Rule>();
  const people = demoPeople();
  if (empty) {
    people.priority = [];
    people.groups = [];
    people.blockedCount = 0;
    people.scope = 'none';
  }
  const removedPeople = new Map<string, (typeof people.priority)[number]>();
  let blocked = empty ? [] : demoBlocked();
  const removedBlocks = new Map<string, (typeof blocked)[number]>();
  let facts = empty ? [] : demoFacts();
  const removedFacts = new Map<string, (typeof facts)[number]>();
  let suggestions = empty ? [] : demoSuggestions();
  let reminders = demoReminders();
  let nextRule = 1;
  const wait = async () => {
    if (delayMs > 0) {
      await new Promise<void>(resolve => setTimeout(resolve, delayMs));
    }
    if (failing) {
      throw new Error('mock: load failed');
    }
  };
  const find = (id: string): CallDetail => {
    const call = callsFor(scenario).find(c => c.id === id);
    if (!call || deleted.has(id)) {
      throw new Error(`mock: no call ${id}`);
    }
    return call;
  };
  const addRule = (section: RuleSection, sentence: string): RuleReceipt => {
    const ruleId = `r${nextRule++}`;
    rules = [
      {
        id: ruleId,
        section,
        sentence,
        source: 'correction',
        sourceAt: new Date().toISOString(),
        state: 'active',
      },
      ...rules,
    ];
    return {ruleId, sentence};
  };
  const sectionFor = (outcome: Outcome): RuleSection =>
    outcome === 'declined' || outcome === 'scam' ? 'decline' : 'who';
  return {
    async getHome() {
      await wait();
      const home = homeFor(scenario);
      return {
        ...home,
        suggestedReminders:
          scenario === 'healthy' && home.digests.length > 0 ? reminders : [],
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
      return addRule(sectionFor(outcome), sentenceFor(outcome, find(callId)));
    },
    async markGenuine(callId) {
      return addRule('who', `I’ll allow ${nameFor(find(callId))} from now on`);
    },
    async blockCaller(callId) {
      return addRule(
        'decline',
        `I’ll decline calls from ${nameFor(find(callId))}`,
      );
    },
    async unblockCaller() {},
    async undoRule(ruleId) {
      rules = rules.filter(r => r.id !== ruleId);
    },
    async deleteCall(callId) {
      deleted.add(callId);
    },
    async restoreCall(callId) {
      deleted.delete(callId);
    },

    async getRules() {
      await wait();
      return rules;
    },
    async setRuleActive(ruleId, active) {
      rules = rules.map(r =>
        r.id === ruleId ? {...r, state: active ? 'active' : 'paused'} : r,
      );
    },
    async deleteRule(ruleId) {
      const rule = rules.find(r => r.id === ruleId);
      if (rule) {
        removedRules.set(ruleId, rule);
        rules = rules.filter(r => r.id !== ruleId);
      }
    },
    async restoreRule(ruleId) {
      const rule = removedRules.get(ruleId);
      if (rule) {
        removedRules.delete(ruleId);
        rules = [rule, ...rules];
      }
    },

    async getPeople() {
      await wait();
      return {...people, priority: [...people.priority]};
    },
    async removePriority(personId) {
      const person = people.priority.find(p => p.id === personId);
      if (person) {
        removedPeople.set(personId, person);
        people.priority = people.priority.filter(p => p.id !== personId);
      }
    },
    async restorePriority(personId) {
      const person = removedPeople.get(personId);
      if (person) {
        removedPeople.delete(personId);
        people.priority = [...people.priority, person];
      }
    },
    async setPersonGroup(personId, group) {
      people.priority = people.priority.map(p =>
        p.id === personId ? {...p, group} : p,
      );
    },
    async blockPerson(personId) {
      people.priority = people.priority.filter(p => p.id !== personId);
      people.blockedCount += 1;
    },

    async getBlocked() {
      await wait();
      return blocked;
    },
    async unblockNumber(blockId) {
      const block = blocked.find(b => b.id === blockId);
      if (block) {
        removedBlocks.set(blockId, block);
        blocked = blocked.filter(b => b.id !== blockId);
        people.blockedCount = blocked.length;
      }
    },
    async reblockNumber(blockId) {
      const block = removedBlocks.get(blockId);
      if (block) {
        removedBlocks.delete(blockId);
        blocked = [block, ...blocked];
        people.blockedCount = blocked.length;
      }
    },

    async getKnowledge() {
      await wait();
      return {facts, suggestions};
    },
    async deleteFact(factId) {
      const fact = facts.find(f => f.id === factId);
      if (fact) {
        removedFacts.set(factId, fact);
        facts = facts.filter(f => f.id !== factId);
      }
    },
    async restoreFact(factId) {
      const fact = removedFacts.get(factId);
      if (fact) {
        removedFacts.delete(factId);
        facts = [...facts, fact];
      }
    },
    async answerSuggestion(id, accept) {
      suggestions = suggestions.filter(x => x.id !== id);
      if (!accept) {
        return null;
      }
      const receipt = addRule('decline', 'No insurance calls');
      rules = rules.map(r =>
        r.id === receipt.ruleId ? {...r, source: 'noticed'} : r,
      );
      return receipt;
    },
    async answerReminder(id) {
      reminders = reminders.filter(r => r.id !== id);
    },
  };
}
