import {strings} from '../strings';
import {formatTime} from './format';

/** The longest a Do Not Disturb session may last (DND-8). */
export const MAX_QUIET_HOURS = 12;

export type QuietChoice = {key: string; label: string; until: Date};

function hoursFrom(now: Date, hours: number): Date {
  return new Date(now.getTime() + hours * 3600000);
}

/**
 * The preset durations. There is no "until I turn it off": every choice has
 * an end. "Until 5 pm" is offered only while 5 pm is still ahead today.
 */
export function quietPresets(now: Date = new Date()): QuietChoice[] {
  const presets: QuietChoice[] = [
    {key: '1h', label: strings.quiet.oneHour, until: hoursFrom(now, 1)},
    {key: '2h', label: strings.quiet.twoHours, until: hoursFrom(now, 2)},
  ];
  const five = new Date(now);
  five.setHours(17, 0, 0, 0);
  if (five.getTime() - now.getTime() > 15 * 60000) {
    presets.push({
      key: 'until5',
      label: strings.quiet.until(formatTime(five.toISOString())),
      until: five,
    });
  }
  return presets;
}

/** Longer durations behind "Choose", capped at the 12-hour maximum. */
export function quietLonger(now: Date = new Date()): QuietChoice[] {
  return [3, 4, 6, 8, MAX_QUIET_HOURS].map(h => ({
    key: `${h}h`,
    label: strings.quiet.hours(h),
    until: hoursFrom(now, h),
  }));
}

/** "Amma and 2 others can reach you". Urgent callers count as one more. */
export function reachLine(priorityNames: string[]): string {
  if (priorityNames.length === 0) {
    return strings.quiet.reachUrgentOnly;
  }
  return strings.quiet.reach(priorityNames[0], priorityNames.length);
}
