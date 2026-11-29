import {CallFlag, CallSummary} from '../api/types';
import {IconName} from '../components/Icon';
import {strings} from '../strings';
import {Palette} from '../theme/tokens';
import {formatDay, maskNumber} from './format';

export type CardAction =
  'call_back' | 'put_through_next' | 'block' | 'report' | 'genuine';

export type CallPresentation = {
  title: string;
  icon: IconName;
  outcome: string;
  tone: keyof Palette;
  /** scam: danger wash and border. suspicious: attention border only. */
  frame: 'plain' | 'scam' | 'suspicious';
  actions: CardAction[];
  chips: string[];
};

const chipOrder: CallFlag[] = [
  'degraded',
  'unreachable',
  'audio_not_kept',
  'guarded',
  'language_unsupported',
];

/**
 * How one call is drawn (P-20). Outcome is always icon plus words, and red
 * is used only for a call ended as a scam: a declined sales call is muted.
 */
export function presentCall(call: CallSummary): CallPresentation {
  const flagged = !!call.scamTier;
  const title =
    call.callerName ??
    (call.callerNumber && !flagged
      ? maskNumber(call.callerNumber)
      : strings.calls.unknownNumber);
  const chips = chipOrder
    .filter(f => call.flags.includes(f))
    .map(f => strings.calls.flag[f]);
  const o = strings.calls.outcome;

  if (call.scamVariant === 'impersonation') {
    return {
      title,
      icon: 'alert',
      outcome: o.impersonation,
      tone: 'attention',
      frame: 'suspicious',
      actions: [],
      chips,
    };
  }
  if (call.scamVariant === 'institution') {
    return {
      title,
      icon: 'alert',
      outcome: o.institution,
      tone: 'attention',
      frame: 'suspicious',
      actions: [],
      chips,
    };
  }
  if (call.scamTier === 'likely' || call.outcome === 'scam') {
    return {
      title,
      icon: 'shield-alert',
      outcome: o.scam,
      tone: 'danger',
      frame: 'scam',
      actions: ['report', 'genuine'],
      chips,
    };
  }
  if (call.scamTier === 'suspicious') {
    return {
      title,
      icon: 'alert',
      outcome: o.suspicious,
      tone: 'attention',
      frame: 'suspicious',
      actions: [],
      chips,
    };
  }
  switch (call.outcome) {
    case 'put_through':
      return {
        title,
        icon: 'arrow-up-right',
        outcome: o.put_through,
        tone: 'ok',
        frame: 'plain',
        actions: [],
        chips,
      };
    case 'declined':
      return {
        title,
        icon: 'x',
        outcome: call.category
          ? `${o.declined} — ${strings.calls.category[call.category]}`
          : o.declined,
        tone: 'inkMuted',
        frame: 'plain',
        actions: ['block', 'put_through_next'],
        chips,
      };
    case 'callback':
      return {
        title,
        icon: 'clock',
        outcome: o.callback,
        tone: 'inkMuted',
        frame: 'plain',
        actions: ['call_back', 'put_through_next'],
        chips,
      };
    default:
      return {
        title,
        icon: 'mail',
        outcome: o.message,
        tone: 'inkMuted',
        frame: 'plain',
        actions: call.callerNumber ? ['call_back', 'put_through_next'] : [],
        chips,
      };
  }
}

export type CallRow =
  | {kind: 'call'; call: CallSummary}
  | {kind: 'salesGroup'; id: string; calls: CallSummary[]}
  | {kind: 'emptyToday'; id: string};

export type CallSection = {title: string; data: CallRow[]};

const isSalesDecline = (c: CallSummary) =>
  c.outcome === 'declined' && c.category === 'sales' && !c.scamTier;

/**
 * Groups calls by day, newest first. Two or more declined sales calls in a
 * day collapse into one row (US-SCR-9). When there is history but nothing
 * today, a quiet "Today" section is added (P-21).
 */
export function sectionCalls(
  calls: CallSummary[],
  now: Date = new Date(),
  addEmptyToday = true,
): CallSection[] {
  const sorted = [...calls].sort((a, b) => b.at.localeCompare(a.at));
  const sections: CallSection[] = [];
  for (const call of sorted) {
    const title = formatDay(call.at, now);
    let section = sections.find(s => s.title === title);
    if (!section) {
      section = {title, data: []};
      sections.push(section);
    }
    section.data.push({kind: 'call', call});
  }
  for (const section of sections) {
    const sales = section.data.filter(
      (r): r is {kind: 'call'; call: CallSummary} =>
        r.kind === 'call' && isSalesDecline(r.call),
    );
    if (sales.length >= 2) {
      const first = section.data.indexOf(sales[0]);
      const group: CallRow = {
        kind: 'salesGroup',
        id: `sales-${section.title}`,
        calls: sales.map(r => r.call),
      };
      section.data = section.data.filter(r => !sales.includes(r as never));
      section.data.splice(first, 0, group);
    }
  }
  if (addEmptyToday && sections.length > 0 && sections[0].title !== 'Today') {
    sections.unshift({
      title: 'Today',
      data: [{kind: 'emptyToday', id: 'empty-today'}],
    });
  }
  return sections;
}

/** Search over caller names and gists (US-MSG-9). */
export function filterCalls(
  calls: CallSummary[],
  query: string,
): CallSummary[] {
  const q = query.trim().toLowerCase();
  if (!q) {
    return calls;
  }
  return calls.filter(c =>
    [c.callerName, c.gist, c.callerNumber]
      .filter(Boolean)
      .some(v => (v as string).toLowerCase().includes(q)),
  );
}
