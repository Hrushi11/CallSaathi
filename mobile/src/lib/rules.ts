import {Rule, RuleSection, Source} from '../api/types';
import {strings} from '../strings';
import {formatDayMonthShort, formatTime} from './format';

export const ruleSectionOrder: RuleSection[] = [
  'hours',
  'who',
  'decline',
  'say',
  'book',
];

function sameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/** "said on 12 Mar · weekdays", "said at 9:04 am", "from your calendar". */
export function sourceLine(
  rule: {source: Source; sourceAt: string; detail?: string},
  now: Date = new Date(),
): string {
  const s = strings.rules.source;
  let line: string;
  switch (rule.source) {
    case 'said':
      line = sameDay(new Date(rule.sourceAt), now)
        ? s.saidAt(formatTime(rule.sourceAt))
        : s.saidOn(formatDayMonthShort(rule.sourceAt));
      break;
    case 'calendar':
      line = s.calendar;
      break;
    case 'noticed':
      line = s.noticed;
      break;
    case 'call':
      line = s.call;
      break;
    case 'correction':
      line = s.correction;
      break;
  }
  return rule.detail ? `${line} · ${rule.detail}` : line;
}

/** "Expires at midnight", "Expires 14 Mar", "Closes 31 Mar · 3 days left". */
export function expiryLine(rule: Rule, now: Date = new Date()): string | null {
  if (!rule.expiresAt || rule.state === 'expired') {
    return null;
  }
  const end = new Date(rule.expiresAt);
  if (rule.expiryKind === 'closes') {
    const startOfToday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
    ).getTime();
    const startOfEnd = new Date(
      end.getFullYear(),
      end.getMonth(),
      end.getDate(),
    ).getTime();
    const days = Math.round((startOfEnd - startOfToday) / 86400000);
    return strings.rules.closesOn(formatDayMonthShort(rule.expiresAt), days);
  }
  const midnight = new Date(now);
  midnight.setHours(24, 0, 0, 0);
  if (end.getTime() <= midnight.getTime()) {
    return strings.rules.expiresMidnight;
  }
  return strings.rules.expiresOn(formatDayMonthShort(rule.expiresAt));
}

export type RuleGroups = {
  sections: {section: RuleSection; rules: Rule[]}[];
  expired: Rule[];
};

/** Live rules by section in the fixed order; expired ones kept apart. */
export function groupRules(rules: Rule[]): RuleGroups {
  const live = rules.filter(r => r.state !== 'expired');
  return {
    sections: ruleSectionOrder
      .map(section => ({
        section,
        rules: live.filter(r => r.section === section),
      }))
      .filter(s => s.rules.length > 0),
    expired: rules.filter(r => r.state === 'expired'),
  };
}
