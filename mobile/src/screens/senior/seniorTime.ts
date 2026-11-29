import {MAX_QUIET_HOURS} from '../../lib/quiet';
import {formatTime} from '../../lib/format';
import {strings} from '../../strings';

/** "5 o'clock" on the hour, otherwise "5:30 pm". Words, not digits, for seniors. */
export function clockWords(iso: string): string {
  const d = new Date(iso);
  if (d.getMinutes() !== 0) {
    return formatTime(iso);
  }
  const hour = d.getHours() % 12 === 0 ? 12 : d.getHours() % 12;
  return `${hour} o’clock`;
}

export type SeniorQuietChoice = {key: string; label: string; until: Date};

/**
 * The three quiet choices (P-49). Each has an end, and none runs past the
 * 12-hour maximum (DND-8): "until tomorrow morning" ends at 8 am or after
 * 12 hours, whichever comes first.
 */
export function seniorQuietChoices(
  now: Date = new Date(),
): SeniorQuietChoice[] {
  const s = strings.senior;
  const cap = new Date(now.getTime() + MAX_QUIET_HOURS * 3600000);
  const choices: SeniorQuietChoice[] = [
    {key: 'hour', label: s.oneHour, until: new Date(now.getTime() + 3600000)},
  ];
  const evening = new Date(now);
  evening.setHours(18, 0, 0, 0);
  if (evening.getTime() - now.getTime() > 15 * 60000) {
    choices.push({key: 'evening', label: s.thisEvening, until: evening});
  }
  const morning = new Date(now);
  morning.setDate(morning.getDate() + 1);
  morning.setHours(8, 0, 0, 0);
  choices.push({
    key: 'morning',
    label: s.tomorrowMorning,
    until: morning.getTime() > cap.getTime() ? cap : morning,
  });
  return choices;
}

/** "Rohan and Dr Mehta" */
export function nameList(names: string[]): string {
  if (names.length <= 1) {
    return names[0] ?? '';
  }
  return strings.senior.and(
    names.slice(0, -1).join(', '),
    names[names.length - 1],
  );
}
