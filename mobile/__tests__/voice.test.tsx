import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import React from 'react';
import {createMockClient} from '../src/api/mock';
import {VoiceScript, createScriptedSession} from '../src/api/mockVoice';
import {VoiceSession, VoiceState} from '../src/api/types';
import {VoiceOverlay} from '../src/components/VoiceOverlay';
import {ThemeProvider} from '../src/theme/ThemeProvider';
import {palettes} from '../src/theme/tokens';
import {renderScreen} from '../test-utils/render';

/** A session the test drives by hand. */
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
  const push = (s: VoiceState) => act(async () => listener(s));
  return {session, push};
}

async function show(session: VoiceSession) {
  const onClose = jest.fn();
  await render(
    <ThemeProvider scheme="light">
      <VoiceOverlay session={session} onClose={onClose} />
    </ThemeProvider>,
  );
  return {onClose};
}

describe('VoiceOverlay (P-19)', () => {
  it('renders nothing without a session', async () => {
    await render(
      <ThemeProvider>
        <VoiceOverlay session={null} onClose={jest.fn()} />
      </ThemeProvider>,
    );
    expect(screen.queryByTestId('voice-overlay')).toBeNull();
  });

  it('listening: live transcript in muted ink, tap to stop', async () => {
    const {session, push} = fakeSession();
    await show(session);
    await push({phase: 'listening', transcript: 'Always put Amma'});
    expect(screen.getByText('Always put Amma')).toBeTruthy();
    expect(
      JSON.stringify(screen.getByTestId('voice-transcript').props.style),
    ).toContain(palettes.light.inkMuted);
    expect(screen.getByText('Tap to stop')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('voice-orb'));
    expect(session.stopListening).toHaveBeenCalledTimes(1);
  });

  it('thinking: the transcript freezes to full ink', async () => {
    const {session, push} = fakeSession();
    await show(session);
    await push({phase: 'thinking', transcript: 'Always put Amma through'});
    expect(
      JSON.stringify(screen.getByTestId('voice-transcript').props.style),
    ).toContain(palettes.light.ink);
    expect(screen.queryByText('Tap to stop')).toBeNull();
  });

  it('speaking: the agent’s words and a Stop pill', async () => {
    const {session, push} = fakeSession();
    const {onClose} = await show(session);
    await push({phase: 'speaking', text: 'Three calls.'});
    expect(screen.getByText('Three calls.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Stop'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('confirming: the read-back is on screen with yes and no', async () => {
    const {session, push} = fakeSession();
    await show(session);
    await push({
      phase: 'confirming',
      readBack: ['Amma will always ring your phone.'],
    });
    expect(screen.getByText('Amma will always ring your phone.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Yes, do it'));
    expect(session.confirm).toHaveBeenCalledWith(true);
    await fireEvent.press(screen.getByText('No, change it'));
    expect(session.confirm).toHaveBeenCalledWith(false);
  });

  it('confirming several rules: a numbered list under "I heard"', async () => {
    const {session, push} = fakeSession();
    await show(session);
    await push({
      phase: 'confirming',
      readBack: ['Rule one', 'Rule two', 'Rule three'],
    });
    expect(screen.getByText('I heard')).toBeTruthy();
    for (const n of ['1', '2', '3']) {
      expect(screen.getByText(n)).toBeTruthy();
    }
    expect(screen.getByText('Rule three')).toBeTruthy();
  });

  it('choosing: one question, up to four people, and "Say it again"', async () => {
    const {session, push} = fakeSession();
    await show(session);
    await push({
      phase: 'choosing',
      question: 'Which one is your manager?',
      options: [
        {id: 'a', name: 'Priya Sharma', number: '+919876548832'},
        {id: 'b', name: 'Priya Nair', number: '+919820011223'},
      ],
    });
    expect(screen.getByText('Which one is your manager?')).toBeTruthy();
    expect(screen.getByText('+91 98••• 8832')).toBeTruthy();
    expect(screen.queryByText(/none of these/i)).toBeNull();
    await fireEvent.press(screen.getByTestId('option-b'));
    expect(session.choose).toHaveBeenCalledWith('b');
    await fireEvent.press(screen.getByText('Say it again'));
    expect(session.retry).toHaveBeenCalledTimes(1);
  });

  it('error: one plain line', async () => {
    const {session, push} = fakeSession();
    await show(session);
    await push({phase: 'error'});
    expect(screen.getByText('I didn’t catch that.')).toBeTruthy();
  });

  it('refusal: says what it won’t do and why, in attention not danger', async () => {
    const {session, push} = fakeSession();
    await show(session);
    await push({
      phase: 'refusal',
      text: 'I won’t store a code or password in a message.',
      reason: 'Anyone who calls could hear it.',
    });
    expect(
      screen.getByText('I won’t store a code or password in a message.'),
    ).toBeTruthy();
    expect(screen.getByText('Anyone who calls could hear it.')).toBeTruthy();
    const style = JSON.stringify(
      screen.getByTestId('voice-refusal').props.style,
    );
    expect(style).toContain(palettes.light.attentionWash);
    await fireEvent.press(screen.getByText('Say it again'));
    expect(session.retry).toHaveBeenCalledTimes(1);
  });

  it('closes when the session is done, and from the close button', async () => {
    const {session, push} = fakeSession();
    const {onClose} = await show(session);
    await fireEvent.press(screen.getByTestId('voice-close'));
    await push({phase: 'done'});
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});

describe('scripted voice session', () => {
  const phases = (script: VoiceScript) => {
    const seen: VoiceState[] = [];
    const session = createScriptedSession(script, 0);
    session.subscribe(s => seen.push(s));
    return {session, seen};
  };
  const last = (seen: VoiceState[]) => seen[seen.length - 1];

  it('nothing applies until the read-back is confirmed', async () => {
    const apply = jest.fn();
    const {session, seen} = phases({
      kind: 'action',
      utterance: 'Always put Amma through',
      readBack: ['Amma will always ring your phone.'],
      apply,
      done: 'Done.',
    });
    await waitFor(() => expect(last(seen).phase).toBe('confirming'));
    expect(seen.some(s => s.phase === 'thinking')).toBe(true);
    expect(apply).not.toHaveBeenCalled();
    session.confirm(true);
    await waitFor(() => expect(last(seen).phase).toBe('done'));
    expect(apply).toHaveBeenCalledTimes(1);
  });

  it('"No, change it" goes back to listening and applies nothing', async () => {
    const apply = jest.fn();
    const {session, seen} = phases({
      kind: 'action',
      utterance: 'No loan calls',
      readBack: ['I’ll decline loan calls'],
      apply,
      done: 'Done.',
    });
    await waitFor(() => expect(last(seen).phase).toBe('confirming'));
    const before = seen.length;
    session.confirm(false);
    await waitFor(() => expect(seen.length).toBeGreaterThan(before));
    expect(seen[before].phase).toBe('listening');
    expect(apply).not.toHaveBeenCalled();
    session.close();
  });

  it('a refusal stores nothing', async () => {
    const {seen} = phases({
      kind: 'refusal',
      utterance: 'Tell Sneha the code is 4471',
      text: 'I won’t store a code or password in a message.',
      reason: 'Anyone who calls could hear it.',
    });
    await waitFor(() => expect(last(seen).phase).toBe('refusal'));
  });

  it('closing stops all further updates', async () => {
    const {session, seen} = phases({
      kind: 'question',
      utterance: 'What did I miss?',
      answer: 'Three calls.',
    });
    session.close();
    const count = seen.length;
    await new Promise(r => setTimeout(r, 20));
    expect(seen.length).toBe(count);
  });

  it('a spoken rule from the Rules tab lands in the rules store', async () => {
    const api = createMockClient('firstRun', 0);
    expect(await api.getRules()).toHaveLength(0);
    const seen: VoiceState[] = [];
    const session = api.openVoiceSession('rules');
    session.subscribe(s => seen.push(s));
    await waitFor(() => expect(last(seen).phase).toBe('confirming'));
    expect((last(seen) as {readBack: string[]}).readBack).toHaveLength(3);
    session.confirm(true);
    await waitFor(() => expect(last(seen).phase).toBe('done'));
    expect(await api.getRules()).toHaveLength(3);
  });
});

describe('VoiceOverlay: Type instead', () => {
  it('sends the typed sentence through the same session', async () => {
    const sendText = jest.fn();
    const session: VoiceSession = {
      subscribe(listener) {
        listener({phase: 'listening', transcript: ''});
        return () => {};
      },
      stopListening: jest.fn(),
      confirm: jest.fn(),
      retry: jest.fn(),
      choose: jest.fn(),
      sendText,
      close: jest.fn(),
    };
    await renderScreen(
      <VoiceOverlay session={session} onClose={jest.fn()} />,
      createMockClient('healthy', 0),
    );
    expect(screen.queryByTestId('voice-type-input')).toBeNull();
    await fireEvent.press(screen.getByTestId('voice-type'));
    const input = screen.getByTestId('voice-type-input');
    await fireEvent.changeText(input, 'No loan calls');
    await fireEvent(input, 'submitEditing');
    expect(sendText).toHaveBeenCalledWith('No loan calls');
  });
});
