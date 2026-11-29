import {formatTime} from '../lib/format';
import {reachLine} from '../lib/quiet';

/**
 * The four alert levels (UX_SPEC "The alert hierarchy"). Level 4, a log
 * entry, is never a notification, so it has no channel here.
 */
export type Channel = 'scam' | 'urgent' | 'digest' | 'status';

export type NotificationAction = {key: string; label: string};

export type NotificationContent = {
  channel: Channel;
  /** Notifications with the same id replace each other, never stack. */
  id: string;
  title: string;
  body: string;
  /** Lines shown when the notification is expanded. */
  expanded?: string[];
  /** Every action shows its words, never a bare icon (P-59). */
  actions: NotificationAction[];
  /** Cannot be swiped away (Do Not Disturb status). */
  ongoing?: boolean;
};

export const channels: Record<
  Channel,
  {
    name: string;
    importance: 'max' | 'high' | 'default' | 'low';
    bypassDnd: boolean;
  }
> = {
  // The only channel that bypasses silent and Do Not Disturb, and the only
  // one the app never offers to mute.
  scam: {name: 'Scam alerts', importance: 'max', bypassDnd: true},
  urgent: {name: 'Urgent', importance: 'high', bypassDnd: false},
  digest: {name: 'Digests', importance: 'default', bypassDnd: false},
  status: {name: 'Status', importance: 'low', bypassDnd: false},
};

/** Level 1. `protectedName` is set when the alert is about a linked parent. */
export function scamAlert(input: {
  id: string;
  claim: string;
  ask: string;
  protectedName?: string;
}): NotificationContent {
  const {protectedName: name} = input;
  return {
    channel: 'scam',
    id: `scam-${input.id}`,
    title: 'Scam call stopped',
    body: name
      ? `A caller said they were ${input.claim} and asked ${name} for ${input.ask}.`
      : `A caller said they were ${input.claim} and asked for ${input.ask}.`,
    actions: [
      ...(name ? [{key: 'call', label: `Call ${name}`}] : []),
      {key: 'hear', label: 'Hear it'},
    ],
  };
}

export type Nudge =
  | {kind: 'urgent_message'; id: string; who: string; reason: string}
  | {kind: 'missed_priority'; id: string; who: string; again?: boolean}
  | {kind: 'delivery'; id: string; reason: string}
  | {kind: 'deadline'; id: string; who: string; gist: string}
  | {kind: 'booking'; id: string; who: string; when: string; why: string};

/** Level 2: the things that cannot wait for a digest (SUM-4). */
export function urgentNudge(n: Nudge): NotificationContent {
  const base = {channel: 'urgent' as const, id: `nudge-${n.id}`};
  switch (n.kind) {
    case 'urgent_message':
      return {
        ...base,
        title: `${n.who} says it’s urgent`,
        body: n.reason,
        actions: [
          {key: 'connect', label: 'Connect'},
          {key: 'message', label: 'Message'},
        ],
      };
    case 'missed_priority':
      return {
        ...base,
        title: n.again ? `${n.who} called again` : `You missed ${n.who}`,
        body: 'I took a message.',
        actions: [
          {key: 'call_back', label: 'Call back'},
          {key: 'hear', label: 'Hear it'},
        ],
      };
    case 'delivery':
      return {
        ...base,
        title: 'Delivery at your door',
        body: n.reason,
        actions: [
          {key: 'connect', label: 'Connect'},
          {key: 'message', label: 'Message'},
        ],
      };
    case 'deadline':
      return {
        ...base,
        title: `${n.who} needs an answer soon`,
        body: n.gist,
        actions: [
          {key: 'call_back', label: 'Call back'},
          {key: 'reply', label: 'Reply'},
        ],
      };
    case 'booking':
      return {
        ...base,
        title: `${n.who} wants ${n.when}`,
        body: n.why,
        actions: [
          {key: 'approve', label: 'Approve'},
          {key: 'decline', label: 'Decline'},
        ],
      };
  }
}

/** Several nudges inside the rate limit collapse into one (SUM-5). */
export function groupedNudge(lines: string[]): NotificationContent {
  return {
    channel: 'urgent',
    id: 'nudge-group',
    title: `${lines.length} things happened`,
    body: lines[0] ?? '',
    expanded: lines,
    actions: [],
  };
}

/** Level 3. One id for all digests: a new one replaces the last (P-59). */
export function digestNotification(input: {
  at: string;
  lines: string[];
}): NotificationContent {
  return {
    channel: 'digest',
    id: 'digest',
    title: formatTime(input.at),
    body: input.lines.slice(0, 2).join(' '),
    expanded: input.lines,
    actions: [{key: 'play', label: 'Play'}],
  };
}

/** The persistent notification while Do Not Disturb is on (DND-10). */
export function quietOngoing(input: {
  until: string;
  priorityNames: string[];
}): NotificationContent {
  return {
    channel: 'status',
    id: 'quiet',
    title: `Quiet until ${formatTime(input.until)}`,
    body: reachLine(input.priorityNames).replace(
      'can reach',
      'can still reach',
    ),
    actions: [{key: 'end', label: 'End now'}],
    ongoing: true,
  };
}

/** A reminder that has come due (P-39). */
export function reminderDue(input: {
  id: string;
  text: string;
  detail: string;
}): NotificationContent {
  return {
    channel: 'urgent',
    id: `reminder-${input.id}`,
    title: input.text,
    body: input.detail,
    actions: [
      {key: 'later', label: 'Later'},
      {key: 'done', label: 'Done'},
    ],
  };
}

/**
 * A call the agent has just handled, on real data. A stopped scam is
 * level 1; everything else is one quiet line that the next replaces.
 */
export function callHandled(call: {
  id: string;
  who?: string;
  outcome: 'put_through' | 'message' | 'callback' | 'declined' | 'scam';
  gist?: string;
}): NotificationContent {
  if (call.outcome === 'scam') {
    return {
      channel: 'scam',
      id: `scam-${call.id}`,
      title: 'Scam call stopped',
      body: call.gist ?? 'I ended the call and blocked the number.',
      actions: [{key: 'hear', label: 'Hear it'}],
    };
  }
  const who = call.who ?? 'A caller';
  const title = {
    put_through: `${who} was put through`,
    message: `${who} left a message`,
    callback: `${who} will call again`,
    declined: call.who
      ? `I declined a call from ${call.who}`
      : 'I declined a call',
  }[call.outcome];
  return {
    channel: 'digest',
    id: `call-${call.id}`,
    title,
    body: call.gist ?? '',
    actions: [],
  };
}

/** One of each, for the development menu. */
export function sampleNotifications(
  now: Date = new Date(),
): NotificationContent[] {
  const until = new Date(now.getTime() + 2 * 3600000).toISOString();
  return [
    scamAlert({
      id: 'demo',
      claim: 'from the police',
      ask: 'money',
      protectedName: 'Amma',
    }),
    urgentNudge({
      kind: 'urgent_message',
      id: 'demo',
      who: 'Vikram',
      reason: 'Your uncle is in hospital.',
    }),
    digestNotification({
      at: now.toISOString(),
      lines: [
        'Three calls.',
        'Rahul wants to meet at 7 pm.',
        'Two sales calls declined.',
      ],
    }),
    quietOngoing({until, priorityNames: ['Amma', 'Priya']}),
  ];
}
