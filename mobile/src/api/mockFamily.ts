import {FamilyData, Rule, ScamAlert} from './types';

const sample: number = require('../../assets/mock/sample.wav');

function daysAgoAt(days: number, hour: number, minute: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

export function demoAlert(): ScamAlert {
  return {
    id: 'al1',
    name: 'Amma',
    number: '+919876500011',
    at: daysAgoAt(2, 14, 30),
    text: 'A caller told Amma’s assistant they were from the police and asked for money. The call was ended. It is likely a scam.',
    claimed: 'To be a police officer',
    askedFor: 'A money transfer to avoid arrest',
    audio: sample,
    durationSec: 21,
  };
}

export type FamilyScenario =
  | 'none'
  | 'inviting'
  | 'setting_up'
  | 'stalled'
  | 'linked'
  | 'broken'
  | 'ended';

export function demoFamily(kind: FamilyScenario): FamilyData {
  switch (kind) {
    case 'none':
      return {state: 'none'};
    case 'inviting':
      return {state: 'inviting', name: 'Amma', language: 'Hindi'};
    case 'setting_up':
    case 'stalled':
      return {
        state: 'setting_up',
        name: 'Amma',
        number: '+919876500011',
        operator: 'Jio',
        steps: [
          {key: 'language', status: 'done', detail: 'Hindi'},
          {key: 'consent', status: 'done'},
          {key: 'forwarding', status: 'current'},
          {key: 'test', status: 'pending'},
        ],
        stalledMinutes: kind === 'stalled' ? 20 : undefined,
      };
    case 'ended':
      return {state: 'ended', name: 'Amma', endedOn: daysAgoAt(3, 10, 0)};
    default:
      return {
        state: 'linked',
        summary: {
          name: 'Amma',
          number: '+919876500011',
          status:
            kind === 'broken'
              ? {kind: 'not_answering', since: daysAgoAt(2, 9, 0)}
              : {kind: 'protected'},
          screenedThisWeek: kind === 'broken' ? 6 : 14,
          scamsStopped:
            kind === 'broken' ? undefined : {count: 1, lastAt: demoAlert().at},
        },
        week: {
          screened: kind === 'broken' ? 6 : 14,
          scamAt: kind === 'broken' ? undefined : demoAlert().at,
          suspicious: 3,
        },
        allowedOn: daysAgoAt(24, 11, 0),
        members: [
          {name: 'Rohan', addedBy: 'Amma', at: daysAgoAt(24, 11, 0)},
          {name: 'Sunita', addedBy: 'Amma', at: daysAgoAt(20, 18, 0)},
        ],
        maxMembers: 3,
        daily: {
          day: daysAgoAt(1, 20, 0),
          screened: 12,
          putThrough: 4,
          messages: 2,
          salesDeclined: 5,
          suspicious: 1,
          claim: 'Someone said they were from the bank.',
        },
        lastAlert: kind === 'broken' ? undefined : demoAlert(),
      };
  }
}

export function demoFamilyRules(): Rule[] {
  return [
    {
      id: 'fr1',
      section: 'who',
      sentence: 'Rohan always rings',
      source: 'said',
      sourceAt: daysAgoAt(24, 11, 0),
      state: 'active',
    },
    {
      id: 'fr2',
      section: 'who',
      sentence: 'Dr Mehta always rings',
      source: 'said',
      sourceAt: daysAgoAt(10, 9, 0),
      state: 'active',
    },
    {
      id: 'fr3',
      section: 'decline',
      sentence: 'No loan or insurance calls',
      source: 'said',
      sourceAt: daysAgoAt(24, 11, 0),
      state: 'active',
    },
  ];
}
