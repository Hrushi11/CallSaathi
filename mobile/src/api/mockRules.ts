import {
  BlockedNumber,
  Fact,
  PeopleData,
  Rule,
  SuggestedReminder,
  Suggestion,
} from './types';

function at(daysAgo: number, hour: number, minute: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

function midnightTonight(): string {
  const d = new Date();
  d.setHours(24, 0, 0, 0);
  return d.toISOString();
}

function inDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(23, 59, 0, 0);
  return d.toISOString();
}

/** The cards drawn in DESIGN_SPEC P-26. */
export function demoRules(): Rule[] {
  return [
    {
      id: 'ru1',
      section: 'hours',
      sentence: 'I’m at work 9 am to 5 pm',
      source: 'said',
      sourceAt: at(16, 9, 0),
      detail: 'weekdays',
      state: 'active',
    },
    {
      id: 'ru2',
      section: 'who',
      sentence: 'Amma always rings',
      source: 'said',
      sourceAt: at(16, 9, 0),
      state: 'active',
    },
    {
      id: 'ru3',
      section: 'who',
      sentence: 'The plumber, today only',
      source: 'said',
      sourceAt: at(0, 9, 4),
      state: 'active',
      expiresAt: midnightTonight(),
    },
    {
      id: 'ru4',
      section: 'decline',
      sentence: 'No loan or credit card calls',
      source: 'said',
      sourceAt: at(16, 9, 0),
      state: 'active',
    },
    {
      id: 'ru8',
      section: 'decline',
      sentence: 'No calls after 9 pm',
      source: 'call',
      sourceAt: at(5, 18, 30),
      state: 'paused',
    },
    {
      id: 'ru5',
      section: 'say',
      sentence: 'Tell Sneha “I’ll ring at lunch”',
      source: 'said',
      sourceAt: at(0, 8, 10),
      state: 'active',
      expiresAt: midnightTonight(),
    },
    {
      id: 'ru9',
      section: 'say',
      sentence: 'Tell family “I’m in meetings till 3”',
      source: 'said',
      sourceAt: at(0, 8, 5),
      state: 'active',
      expiresAt: midnightTonight(),
      overriddenFor: 'Sneha',
    },
    {
      id: 'ru6',
      section: 'book',
      sentence: 'Clients can book 30 minutes, weekdays 3 to 6 pm',
      source: 'said',
      sourceAt: at(14, 10, 0),
      state: 'needs_permission',
      needsPermission: 'calendar',
    },
    {
      id: 'ru7',
      section: 'who',
      sentence: 'I’m looking for a home loan',
      source: 'said',
      sourceAt: at(18, 9, 0),
      state: 'active',
      expiresAt: inDays(3),
      expiryKind: 'closes',
    },
    ...['Tell clients “Back on Monday”', 'The electrician, today only'].map(
      (sentence, i): Rule => ({
        id: `rx${i}`,
        section: i === 0 ? 'say' : 'who',
        sentence,
        source: 'said',
        sourceAt: at(6 + i, 9, 0),
        state: 'expired',
        expiresAt: at(5 + i, 0, 0),
      }),
    ),
  ];
}

export function demoPeople(): PeopleData {
  return {
    scope: 'priority',
    priority: [
      {
        id: 'p1',
        name: 'Amma',
        relationship: 'Mother',
        numberCount: 2,
        group: 'family',
      },
      {
        id: 'p2',
        name: 'Priya Sharma',
        relationship: 'Manager',
        numberCount: 1,
        group: 'work',
      },
      {
        id: 'p3',
        name: 'Vikram Jain',
        relationship: 'Cousin',
        numberCount: 1,
        group: 'family',
        optedOut: true,
      },
    ],
    groups: [
      {key: 'family', count: 4},
      {key: 'friends', count: 9},
      {key: 'work', count: 11},
      {key: 'clients', count: 6},
      {key: 'services', count: 3},
    ],
    blockedCount: 2,
  };
}

export function demoBlocked(): BlockedNumber[] {
  const until = new Date();
  until.setDate(until.getDate() + 29);
  return [
    {
      id: 'b1',
      number: '+919700011122',
      reason: 'scam',
      blockedAt: at(1, 14, 30),
      until: until.toISOString(),
    },
    {
      id: 'b2',
      number: '+919812344471',
      reason: 'user',
      blockedAt: at(3, 10, 0),
    },
  ];
}

export function demoFacts(): Fact[] {
  return [
    {
      id: 'f1',
      section: 'hours',
      text: 'You’re at work 9 am to 5 pm on weekdays',
      source: 'said',
      sourceAt: at(16, 9, 0),
    },
    {
      id: 'f2',
      section: 'routines',
      text: 'You’re at the gym 6 to 7 am',
      source: 'said',
      sourceAt: at(16, 9, 0),
    },
    {
      id: 'f3',
      section: 'routines',
      text: 'You have a team meeting on Mondays at 10',
      source: 'calendar',
      conflictsWithCalendar: true,
    },
    {
      id: 'f4',
      section: 'interests',
      text: 'You’re looking for a home loan this month',
      source: 'said',
      sourceAt: at(18, 9, 0),
    },
    {
      id: 'f5',
      section: 'interests',
      text: 'You decline credit card offers',
      source: 'noticed',
      sourceAt: at(24, 9, 0),
    },
    {
      id: 'f6',
      section: 'expected',
      text: 'Your bank will call about your card',
      source: 'said',
      sourceAt: at(0, 8, 0),
      waitingSince: 'this morning',
    },
  ];
}

export function demoSuggestions(): Suggestion[] {
  return [
    {
      id: 's1',
      observation: 'You’ve declined five insurance calls this week.',
      question: 'Should I decline them for you?',
    },
  ];
}

export function demoReminders(): SuggestedReminder[] {
  const due = new Date();
  due.setHours(17, 0, 0, 0);
  return [
    {
      id: 'sr1',
      from: 'Rahul',
      text: 'Call him back after 5 pm',
      at: due.toISOString(),
    },
  ];
}
