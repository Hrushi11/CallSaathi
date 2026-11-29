import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import React from 'react';
import {Linking} from 'react-native';
import {Scenario, createMockClient} from '../src/api/mock';
import {demoTasks} from '../src/api/mockTasks';
import {Task, VoiceSession, VoiceState} from '../src/api/types';
import {TaskCard, smsUrl, taskLine} from '../src/components/TaskCards';
import {VoiceOverlay} from '../src/components/VoiceOverlay';
import {HomeScreen} from '../src/screens/home/HomeScreen';
import {
  RemindersScreen,
  reminderLine,
} from '../src/screens/you/RemindersScreen';
import {TasksScreen} from '../src/screens/you/TasksScreen';
import {ThemeProvider} from '../src/theme/ThemeProvider';
import {palettes} from '../src/theme/tokens';
import {renderScreen} from '../test-utils/render';

const client = (s: Scenario = 'healthy') => createMockClient(s, 0);
const task = (id: string) => demoTasks().find(t => t.id === id) as Task;

describe('taskLine', () => {
  it('says tries and the next attempt in words', () => {
    expect(taskLine(task('t1'))).toMatch(/^3 tries · next at \d+:\d\d [ap]m$/);
  });
  it('says when a quiet-hours pause ends', () => {
    expect(taskLine(task('t2'))).toBe('Paused until 8:00 am');
  });
  it('states each stop reason, never just "Ended"', () => {
    expect(taskLine(task('t6'))).toBe('Stopped after 8 tries');
    expect(
      taskLine({...task('t1'), status: 'stopped', stopReason: 'cancelled'}),
    ).toBe('You stopped this');
    expect(
      taskLine({...task('t1'), status: 'stopped', stopReason: 'they_called'}),
    ).toBe('They called you directly');
  });
});

describe('TasksScreen (P-35, P-37, P-38)', () => {
  const show = async (c = client()) => {
    await renderScreen(<TasksScreen onBack={jest.fn()} />, c);
    return c;
  };

  it('draws each task state in words', async () => {
    await show();
    expect(await screen.findByText('Priya Sharma')).toBeTruthy();
    expect(screen.getByText('Tell her 7 pm works')).toBeTruthy();
    expect(screen.getAllByText('Trying').length).toBe(3);
    expect(screen.getByText('Paused until 8:00 am')).toBeTruthy();
    expect(screen.getByText('Reached')).toBeTruthy();
    expect(screen.getByText('She says 7:30 is better.')).toBeTruthy();
    expect(
      screen.getByText('Someone else answered — I didn’t pass the message on.'),
    ).toBeTruthy();
    expect(
      screen.getByText('Went to voicemail — I left nothing.'),
    ).toBeTruthy();
    expect(screen.getByText('Stopped after 8 tries')).toBeTruthy();
    expect(screen.getByText('Try again tomorrow')).toBeTruthy();
    expect(screen.getByText('Calling now')).toBeTruthy();
    expect(screen.getByText('Working through their menu')).toBeTruthy();
  });

  it.each([
    ['t4', true],
    ['t1', false],
    ['t6', false],
  ])('danger ring only on a failed attempt (%s)', async (id, expected) => {
    await render(
      <ThemeProvider scheme="light">
        <TaskCard
          task={task(id as string)}
          onStop={jest.fn()}
          onTryTomorrow={jest.fn()}
        />
      </ThemeProvider>,
    );
    expect(
      JSON.stringify(screen.toJSON()).includes(palettes.light.danger),
    ).toBe(expected);
  });

  it('says so at the limit of five running tasks', async () => {
    await show();
    expect(
      await screen.findByText(
        'You have 5 tasks running. Stop one to start another.',
      ),
    ).toBeTruthy();
  });

  it('stops a task with Undo', async () => {
    const c = client();
    const stop = jest.spyOn(c, 'stopTask');
    await show(c);
    await fireEvent.press(await screen.findByTestId('task-stop-t1'));
    expect(stop).toHaveBeenCalledWith('t1');
    expect(
      await screen.findByText('I’ve stopped trying Priya Sharma'),
    ).toBeTruthy();
    await waitFor(() =>
      expect(screen.getByText('You stopped this')).toBeTruthy(),
    );
    expect(screen.queryByTestId('tasks-limit')).toBeNull();
    await fireEvent.press(screen.getByText('Undo'));
    await waitFor(() =>
      expect(screen.queryByText('You stopped this')).toBeNull(),
    );
  });

  it('nothing fitted: shows what was offered, books only a picked option', async () => {
    const c = client();
    const pick = jest.spyOn(c, 'pickBookingOption');
    await show(c);
    expect(
      await screen.findByText('Nothing matched what you asked for'),
    ).toBeTruthy();
    expect(screen.getByText('City Dental offered these instead:')).toBeTruthy();
    expect(screen.getByText('I didn’t book anything.')).toBeTruthy();
    expect(
      screen.getByTestId('nofit-book-t8').props.accessibilityState.disabled,
    ).toBe(true);
    await fireEvent.press(screen.getByTestId('offer-Saturday 6:30 pm'));
    await fireEvent.press(screen.getByTestId('nofit-book-t8'));
    expect(pick).toHaveBeenCalledWith('t8', 'Saturday 6:30 pm');
    await waitFor(() =>
      expect(
        screen.queryByText('Nothing matched what you asked for'),
      ).toBeNull(),
    );
  });

  it('nothing fitted: "Leave it" removes the task', async () => {
    const c = client();
    const leave = jest.spyOn(c, 'leaveTask');
    await show(c);
    await screen.findByText('Nothing matched what you asked for');
    await fireEvent.press(screen.getByText('Leave it'));
    expect(leave).toHaveBeenCalledWith('t8');
    await waitFor(() => expect(screen.queryByTestId('nofit-t8')).toBeNull());
  });

  it('bookings: awaiting, moved, approved and expired states', async () => {
    await show();
    expect(await screen.findByText('Waiting for your yes')).toBeTruthy();
    expect(screen.getByText('“Wants to discuss the Q2 contract”')).toBeTruthy();
    expect(screen.getByText('I’ll tell them either way.')).toBeTruthy();
    expect(screen.getByText('They moved this')).toBeTruthy();
    expect(
      screen.getByText('In your calendar · they’ve been texted'),
    ).toBeTruthy();
    expect(
      screen.getByText('This expired — they were told you couldn’t make it'),
    ).toBeTruthy();
    expect(
      JSON.stringify(screen.getByTestId('booking-bk4').props.style),
    ).toContain('"opacity":0.6');
  });

  it('approving a booking moves it to the calendar state', async () => {
    const c = client();
    const answer = jest.spyOn(c, 'answerBooking');
    await show(c);
    await fireEvent.press(await screen.findByTestId('booking-approve-bk1'));
    expect(answer).toHaveBeenCalledWith('bk1', true);
    await waitFor(() =>
      expect(screen.queryByText('Waiting for your yes')).toBeNull(),
    );
  });

  it('empty: one quiet line', async () => {
    await show(client('firstRun'));
    expect(await screen.findByText('Nothing running.')).toBeTruthy();
  });
});

describe('Home: a booking waiting for a yes (APT-4)', () => {
  it('shows it under the digest and takes the answer there', async () => {
    const c = client();
    const answer = jest.spyOn(c, 'answerBooking');
    await renderScreen(<HomeScreen />, c);
    expect(await screen.findByText('Waiting for your yes')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('booking-decline-bk1'));
    expect(answer).toHaveBeenCalledWith('bk1', false);
    await waitFor(() =>
      expect(screen.queryByText('Waiting for your yes')).toBeNull(),
    );
  });
});

describe('voice read-backs (P-36, P-38)', () => {
  function fakeSession() {
    let listener: (s: VoiceState) => void = () => {};
    const session: VoiceSession = {
      subscribe: l => {
        listener = l;
        l({phase: 'listening', transcript: ''});
        return () => {};
      },
      stopListening: jest.fn(),
      confirm: jest.fn(),
      retry: jest.fn(),
      choose: jest.fn(),
      sendText: jest.fn(),
      close: jest.fn(),
    };
    return {session, push: (s: VoiceState) => act(async () => listener(s))};
  }
  const show = async (session: VoiceSession) =>
    render(
      <ThemeProvider scheme="light">
        <VoiceOverlay session={session} onClose={jest.fn()} />
      </ThemeProvider>,
    );

  it('a retry task: every parameter before Start, and a heads-up text', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    const {session, push} = fakeSession();
    await show(session);
    const until = new Date();
    until.setHours(21, 0, 0, 0);
    await push({
      phase: 'confirmingTask',
      draft: {
        who: 'Priya Sharma',
        number: '+919876548832',
        what: 'Tell her 7 pm works',
        mode: 'message',
        until: until.toISOString(),
        maxAttempts: 8,
      },
    });
    expect(screen.getByText('I’ll do this')).toBeTruthy();
    expect(screen.getByText('Priya Sharma · +91 98765 48832')).toBeTruthy();
    expect(screen.getByText('“Tell her 7 pm works”')).toBeTruthy();
    expect(screen.getByText('I’ll pass on the message')).toBeTruthy();
    expect(screen.getByText('9:00 pm today')).toBeTruthy();
    expect(screen.getByText('Up to 8, starting now')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('task-send-text'));
    expect(open).toHaveBeenCalledWith(
      smsUrl('+919876548832', 'My assistant will call you from this number.'),
    );
    expect(session.confirm).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByText('Start'));
    expect(session.confirm).toHaveBeenCalledWith(true);
  });

  it('an outbound booking: five chips, and what the business will be told', async () => {
    const {session, push} = fakeSession();
    await show(session);
    await push({
      phase: 'confirmingBooking',
      chips: [
        'Looks Salon',
        'Haircut',
        'Saturday',
        'After 4 pm',
        'Can shift by an hour',
      ],
    });
    expect(screen.getByText('Before I call')).toBeTruthy();
    expect(screen.getByText('Can shift by an hour')).toBeTruthy();
    expect(
      screen.getByText(
        'I’ll give them your name and this number. Nothing else.',
      ),
    ).toBeTruthy();
    await fireEvent.press(screen.getByText('Saturday'));
    expect(session.confirm).toHaveBeenCalledWith(false);
    await fireEvent.press(screen.getByText('Call them'));
    expect(session.confirm).toHaveBeenCalledWith(true);
  });

  it('a spoken retry creates a task only after Start', async () => {
    const api = client();
    const seen: VoiceState[] = [];
    api.openVoiceSession('home').close();
    const session = api.openVoiceSession('home');
    session.subscribe(s => seen.push(s));
    const last = () => seen[seen.length - 1];
    await waitFor(() => expect(last().phase).toBe('confirmingTask'));
    const before = (await api.getTasks()).tasks.length;
    session.confirm(true);
    await waitFor(() => expect(last().phase).toBe('done'));
    expect((await api.getTasks()).tasks).toHaveLength(before + 1);
  });
});

describe('RemindersScreen (P-39)', () => {
  it('formats the source and time in words', () => {
    const now = new Date(2026, 2, 10, 12, 0);
    const at = new Date(2026, 2, 10, 17, 0).toISOString();
    expect(reminderLine({id: 'x', text: 't', from: 'Rahul', at}, now)).toBe(
      'from Rahul’s call · today 5:00 pm',
    );
    expect(reminderLine({id: 'x', text: 't', at}, now)).toBe('today 5:00 pm');
  });

  it('lists reminders and flags an overdue one', async () => {
    await renderScreen(<RemindersScreen onBack={jest.fn()} />, client());
    expect(await screen.findByText('Send Priya the slides')).toBeTruthy();
    expect(screen.getByText(/^Was due at /)).toBeTruthy();
    expect(screen.getByText('Call the bank about the card')).toBeTruthy();
  });

  it('"Done" closes a reminder, with Undo', async () => {
    const c = client();
    const done = jest.spyOn(c, 'completeReminder');
    await renderScreen(<RemindersScreen onBack={jest.fn()} />, c);
    await fireEvent.press(await screen.findByTestId('reminder-row-rm1'));
    expect(screen.getByText('Later')).toBeTruthy();
    expect(screen.getByText('Change the time')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('reminder-done'));
    expect(done).toHaveBeenCalledWith('rm1');
    await waitFor(() =>
      expect(screen.queryByTestId('reminder-row-rm1')).toBeNull(),
    );
    await fireEvent.press(screen.getByText('Undo'));
    expect(await screen.findByTestId('reminder-row-rm1')).toBeTruthy();
  });

  it('"Later" pushes it back an hour', async () => {
    const c = client();
    const snooze = jest.spyOn(c, 'snoozeReminder');
    await renderScreen(<RemindersScreen onBack={jest.fn()} />, c);
    await fireEvent.press(await screen.findByTestId('reminder-row-rm1'));
    await fireEvent.press(screen.getByTestId('reminder-later'));
    expect(snooze).toHaveBeenCalledWith('rm1');
    expect(await screen.findByText('I’ll remind you in an hour')).toBeTruthy();
    await waitFor(() => expect(screen.queryByText(/^Was due at /)).toBeNull());
  });

  it('a reminder saved from a call suggestion appears here', async () => {
    const c = client();
    await c.answerReminder('sr1', true);
    await renderScreen(<RemindersScreen onBack={jest.fn()} />, c);
    expect(await screen.findByText('Call him back after 5 pm')).toBeTruthy();
  });

  it('empty: one quiet line', async () => {
    await renderScreen(
      <RemindersScreen onBack={jest.fn()} />,
      client('firstRun'),
    );
    expect(await screen.findByText('No reminders.')).toBeTruthy();
  });
});
