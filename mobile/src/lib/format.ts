/** Time and date formatting used across the app: "1:00 pm", "3 March". */

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** "1:00 pm", "11:04 am". Local time. */
export function formatTime(iso: string): string {
  const d = new Date(iso);
  const h = d.getHours();
  const m = d.getMinutes();
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  const suffix = h < 12 ? 'am' : 'pm';
  return `${hour12}:${m < 10 ? '0' : ''}${m} ${suffix}`;
}

/** "3 March". Local date. */
export function formatDayMonth(iso: string): string {
  const d = new Date(iso);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

/** "12 Mar". Local date, short month, for source lines. */
export function formatDayMonthShort(iso: string): string {
  const d = new Date(iso);
  return `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`;
}

/** "0:27", "1:12". */
export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const sec = s % 60;
  return `${Math.floor(s / 60)}:${sec < 10 ? '0' : ''}${sec}`;
}

const WEEKDAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

function startOfDay(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/** "Today", "Yesterday", a weekday within the last week, else "12 March". */
export function formatDay(iso: string, now: Date = new Date()): string {
  const d = new Date(iso);
  const days = Math.round((startOfDay(now) - startOfDay(d)) / 86400000);
  if (days === 0) {
    return 'Today';
  }
  if (days === 1) {
    return 'Yesterday';
  }
  if (days === -1) {
    return 'Tomorrow';
  }
  if (days > 1 && days < 7) {
    return WEEKDAYS[d.getDay()];
  }
  return formatDayMonth(iso);
}

/** "Today, 7:00 pm", "Tuesday, 2:30 pm". */
export function formatDayTime(iso: string, now: Date = new Date()): string {
  return `${formatDay(iso, now)}, ${formatTime(iso)}`;
}

/** Indian mobile numbers as "+91 98765 43210"; anything else unchanged. */
export function formatNumber(e164: string): string {
  const m = /^\+91(\d{5})(\d{5})$/.exec(e164);
  return m ? `+91 ${m[1]} ${m[2]}` : e164;
}

/** Masked for lists: "+91 98••• 4471" (DESIGN_SPEC US-LNG-4). */
export function maskNumber(e164: string): string {
  const m = /^\+91(\d{2})\d{4}(\d{4})$/.exec(e164);
  return m ? `+91 ${m[1]}••• ${m[2]}` : e164;
}

/** An Indian number as it is dialled inside India: +912048565367 → 02048565367. */
export function nationalNumber(e164: string): string {
  return /^\+91\d{10}$/.test(e164) ? `0${e164.slice(3)}` : e164;
}

/** Whole minutes from `iso` until now; never negative. */
export function minutesSince(iso: string, now: Date = new Date()): number {
  return Math.max(
    0,
    Math.round((now.getTime() - new Date(iso).getTime()) / 60000),
  );
}

/** WCAG relative-luminance contrast ratio between two #RRGGBB colours. */
export function contrastRatio(a: string, b: string): number {
  const lum = (hex: string) => {
    const ch = [1, 3, 5].map(i => {
      const v = parseInt(hex.slice(i, i + 2), 16);
      const c = v / 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
