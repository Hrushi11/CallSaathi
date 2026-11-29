import {
  channels,
  digestNotification,
  groupedNudge,
  quietOngoing,
  reminderDue,
  sampleNotifications,
  scamAlert,
  urgentNudge,
} from '../src/notifications/content';
import {
  setupNotifications,
  showNotification,
} from '../src/notifications/system';

jest.mock('expo-notifications', () => ({
  AndroidImportance: {MAX: 5, HIGH: 4, DEFAULT: 3, LOW: 2},
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn(() => Promise.resolve(null)),
  setNotificationCategoryAsync: jest.fn(() => Promise.resolve(null)),
  requestPermissionsAsync: jest.fn(() => Promise.resolve({granted: true})),
  scheduleNotificationAsync: jest.fn(() => Promise.resolve('id')),
}));
const N = jest.requireMock('expo-notifications');

beforeEach(() => jest.clearAllMocks());

describe('notification channels (P-59)', () => {
  it('only the scam channel bypasses silent and Do Not Disturb', () => {
    expect(channels.scam.bypassDnd).toBe(true);
    expect(channels.scam.importance).toBe('max');
    for (const id of ['urgent', 'digest', 'status'] as const) {
      expect(channels[id].bypassDnd).toBe(false);
    }
  });
});

describe('notification content', () => {
  it('scam alert to a guardian: the claim and the ask, with words on every action', () => {
    const n = scamAlert({
      id: '1',
      claim: 'from the police',
      ask: 'money',
      protectedName: 'Amma',
    });
    expect(n.channel).toBe('scam');
    expect(n.title).toBe('Scam call stopped');
    expect(n.body).toBe(
      'A caller said they were from the police and asked Amma for money.',
    );
    expect(n.actions.map(a => a.label)).toEqual(['Call Amma', 'Hear it']);
  });

  it('scam alert on the user’s own line has no one to call', () => {
    const n = scamAlert({id: '1', claim: 'from your bank', ask: 'an OTP'});
    expect(n.body).toBe(
      'A caller said they were from your bank and asked for an OTP.',
    );
    expect(n.actions.map(a => a.label)).toEqual(['Hear it']);
  });

  it('urgent message: Connect or Message', () => {
    const n = urgentNudge({
      kind: 'urgent_message',
      id: '1',
      who: 'Vikram',
      reason: 'Your uncle is in hospital.',
    });
    expect(n.channel).toBe('urgent');
    expect(n.title).toBe('Vikram says it’s urgent');
    expect(n.actions.map(a => a.label)).toEqual(['Connect', 'Message']);
  });

  it('covers the other nudge types, each with worded actions', () => {
    const all = [
      urgentNudge({kind: 'missed_priority', id: '1', who: 'Amma'}),
      urgentNudge({kind: 'missed_priority', id: '2', who: 'Amma', again: true}),
      urgentNudge({kind: 'delivery', id: '3', reason: 'Needs a signature'}),
      urgentNudge({
        kind: 'deadline',
        id: '4',
        who: 'Rahul',
        gist: 'Meet at 7 pm?',
      }),
      urgentNudge({
        kind: 'booking',
        id: '5',
        who: 'Anil',
        when: 'Wednesday, 4:00 pm',
        why: 'The Q2 contract',
      }),
    ];
    expect(all.map(n => n.title)).toEqual([
      'You missed Amma',
      'Amma called again',
      'Delivery at your door',
      'Rahul needs an answer soon',
      'Anil wants Wednesday, 4:00 pm',
    ]);
    for (const n of all) {
      expect(n.actions).toHaveLength(2);
      expect(n.actions.every(a => a.label.length > 2)).toBe(true);
    }
  });

  it('grouped nudges collapse into one, expanding to the list', () => {
    const n = groupedNudge(['A', 'B', 'C']);
    expect(n.title).toBe('3 things happened');
    expect(n.expanded).toEqual(['A', 'B', 'C']);
  });

  it('digests share one id, so a new one replaces the last', () => {
    const at = new Date(2026, 2, 10, 13, 0).toISOString();
    const a = digestNotification({
      at,
      lines: [
        'Three calls.',
        'Rahul wants to meet at 7 pm.',
        'Two sales calls declined.',
      ],
    });
    const b = digestNotification({at, lines: ['One call.']});
    expect(a.id).toBe(b.id);
    expect(a.title).toBe('1:00 pm');
    expect(a.body).toBe('Three calls. Rahul wants to meet at 7 pm.');
    expect(a.expanded).toHaveLength(3);
    expect(a.channel).toBe('digest');
  });

  it('Do Not Disturb is ongoing, with "End now"', () => {
    const until = new Date(2026, 2, 10, 17, 0).toISOString();
    const n = quietOngoing({until, priorityNames: ['Amma', 'Priya']});
    expect(n.ongoing).toBe(true);
    expect(n.title).toBe('Quiet until 5:00 pm');
    expect(n.body).toBe('Amma and 2 others can still reach you');
    expect(n.actions.map(a => a.label)).toEqual(['End now']);
  });

  it('a due reminder offers Later and Done', () => {
    const n = reminderDue({
      id: '1',
      text: 'Call Rahul back',
      detail: 'You said after 5. It’s 5:00 pm.',
    });
    expect(n.actions.map(a => a.label)).toEqual(['Later', 'Done']);
  });

  it('no title or body carries an emoji or an exclamation mark', () => {
    for (const n of sampleNotifications()) {
      expect(`${n.title} ${n.body}`).not.toMatch(
        /!|\p{Extended_Pictographic}/u,
      );
    }
  });
});

describe('showing notifications', () => {
  it('asks permission once set up', async () => {
    expect(await setupNotifications()).toBe(true);
    expect(N.requestPermissionsAsync).toHaveBeenCalledTimes(1);
  });

  it('shows one with its actions registered by their words', async () => {
    const n = urgentNudge({
      kind: 'urgent_message',
      id: '9',
      who: 'Vikram',
      reason: 'Urgent.',
    });
    expect(await showNotification(n)).toBe(true);
    expect(N.setNotificationCategoryAsync).toHaveBeenCalledWith(
      'cs-connect-message',
      [
        expect.objectContaining({
          identifier: 'connect',
          buttonTitle: 'Connect',
        }),
        expect.objectContaining({
          identifier: 'message',
          buttonTitle: 'Message',
        }),
      ],
    );
    const request = N.scheduleNotificationAsync.mock.calls[0][0];
    expect(request.identifier).toBe('nudge-9');
    expect(request.content.title).toBe('Vikram says it’s urgent');
  });

  it('reports failure instead of throwing', async () => {
    N.scheduleNotificationAsync.mockRejectedValueOnce(new Error('no'));
    expect(await showNotification(groupedNudge(['A', 'B']))).toBe(false);
  });
});
