import {
  contrastRatio,
  formatDay,
  formatDayTime,
  formatNumber,
  maskNumber,
  formatDayMonth,
  formatDuration,
  formatTime,
} from '../src/lib/format';

const at = (h: number, m: number) => new Date(2026, 2, 3, h, m).toISOString();

describe('format', () => {
  it('formats times in 12-hour lower-case form', () => {
    expect(formatTime(at(13, 0))).toBe('1:00 pm');
    expect(formatTime(at(9, 12))).toBe('9:12 am');
    expect(formatTime(at(0, 5))).toBe('12:05 am');
    expect(formatTime(at(12, 30))).toBe('12:30 pm');
  });

  it('formats a day and month', () => {
    expect(formatDayMonth(at(12, 0))).toBe('3 March');
  });

  it('formats durations', () => {
    expect(formatDuration(27)).toBe('0:27');
    expect(formatDuration(72)).toBe('1:12');
    expect(formatDuration(-4)).toBe('0:00');
  });

  it('computes contrast ratios', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 0);
    expect(contrastRatio('#FFFFFF', '#FFFFFF')).toBe(1);
  });

  it('names days relative to now', () => {
    const now = new Date(2026, 2, 10, 15, 0);
    expect(formatDay(new Date(2026, 2, 10, 9, 0).toISOString(), now)).toBe(
      'Today',
    );
    expect(formatDay(new Date(2026, 2, 9, 23, 0).toISOString(), now)).toBe(
      'Yesterday',
    );
    expect(formatDay(new Date(2026, 2, 6, 9, 0).toISOString(), now)).toBe(
      'Friday',
    );
    expect(formatDay(new Date(2026, 1, 12, 9, 0).toISOString(), now)).toBe(
      '12 February',
    );
    expect(formatDayTime(new Date(2026, 2, 10, 19, 0).toISOString(), now)).toBe(
      'Today, 7:00 pm',
    );
  });

  it('formats and masks Indian mobile numbers', () => {
    expect(formatNumber('+919876543210')).toBe('+91 98765 43210');
    expect(maskNumber('+919812344471')).toBe('+91 98••• 4471');
    expect(formatNumber('+14155550123')).toBe('+14155550123');
  });
});
