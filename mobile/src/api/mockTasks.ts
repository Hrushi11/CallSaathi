import {Booking, Reminder, Task} from './types';

function at(daysAhead: number, hour: number, minute: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

function inMinutes(m: number): string {
  return new Date(Date.now() + m * 60000).toISOString();
}

const tries = (n: number, failedAt?: number) =>
  Array.from({length: n}, (_, i) => (i === failedAt ? {failed: true} : {}));

/** The cards drawn in DESIGN_SPEC P-35 and P-38. */
export function demoTasks(): Task[] {
  return [
    {
      id: 't1',
      kind: 'retry',
      who: 'Priya Sharma',
      number: '+919876548832',
      ask: 'Tell her 7 pm works',
      status: 'trying',
      attempts: tries(3),
      maxAttempts: 8,
      nextAt: inMinutes(12),
    },
    {
      id: 't7',
      kind: 'booking',
      who: 'Looks Salon',
      ask: 'Haircut on Saturday after 4 pm',
      status: 'calling',
      attempts: tries(1),
      maxAttempts: 8,
      note: 'menu',
    },
    {
      id: 't8',
      kind: 'booking',
      who: 'City Dental',
      ask: 'A check-up on Friday morning',
      status: 'stopped',
      stopReason: 'no_fit',
      attempts: tries(1),
      maxAttempts: 8,
      offered: ['Saturday 2:00 pm', 'Saturday 6:30 pm', 'Sunday 4:00 pm'],
    },
    {
      id: 't2',
      kind: 'retry',
      who: 'Anil Kumar',
      number: '+919876511223',
      ask: 'Ask him to send the Q2 figures',
      status: 'paused',
      attempts: tries(2),
      maxAttempts: 8,
      pausedUntil: at(1, 8, 0),
    },
    {
      id: 't3',
      kind: 'retry',
      who: 'Sunita Rao',
      number: '+919820011223',
      ask: 'Tell her dinner is at 8',
      status: 'reached',
      attempts: tries(3),
      maxAttempts: 8,
      reply: 'She says 7:30 is better.',
    },
    {
      id: 't4',
      kind: 'retry',
      who: 'Vikram Jain',
      number: '+919811100234',
      ask: 'Tell him the papers are ready',
      status: 'trying',
      attempts: tries(2, 1),
      maxAttempts: 8,
      nextAt: inMinutes(25),
      note: 'wrong_person',
    },
    {
      id: 't5',
      kind: 'retry',
      who: 'Dr Mehta’s clinic',
      number: '+912244556677',
      ask: 'Confirm Tuesday at 11',
      status: 'trying',
      attempts: tries(4),
      maxAttempts: 8,
      nextAt: inMinutes(28),
      note: 'voicemail',
    },
    {
      id: 't6',
      kind: 'retry',
      who: 'Rahul Mehta',
      number: '+919876543210',
      ask: 'Tell him 7 works',
      status: 'stopped',
      stopReason: 'limit',
      attempts: tries(8),
      maxAttempts: 8,
    },
  ];
}

export function demoBookings(): Booking[] {
  return [
    {
      id: 'bk1',
      at: at(2, 16, 0),
      minutes: 30,
      who: 'Anil Kumar',
      number: '+919876511223',
      why: 'Wants to discuss the Q2 contract',
      where: 'Phone call',
      state: 'awaiting',
    },
    {
      id: 'bk2',
      at: at(3, 15, 30),
      minutes: 30,
      who: 'Sunita Rao',
      number: '+919820011223',
      why: 'A review of the proposal',
      where: 'Phone call',
      state: 'moved',
      previousAt: at(3, 17, 0),
    },
    {
      id: 'bk3',
      at: at(1, 15, 0),
      minutes: 30,
      who: 'Vikram Jain',
      number: '+919811100234',
      why: 'Papers to sign',
      where: 'Phone call',
      state: 'approved',
    },
    {
      id: 'bk4',
      at: at(-1, 16, 0),
      minutes: 30,
      who: 'Lakshmi Iyer',
      number: '+919840055123',
      why: 'An introduction',
      where: 'Phone call',
      state: 'expired',
    },
  ];
}

export function demoSavedReminders(): Reminder[] {
  const overdue = new Date(Date.now() - 45 * 60000);
  return [
    {
      id: 'rm1',
      text: 'Send Priya the slides',
      from: 'Priya',
      at: overdue.toISOString(),
    },
    {id: 'rm2', text: 'Call the bank about the card', at: at(1, 10, 0)},
  ];
}
